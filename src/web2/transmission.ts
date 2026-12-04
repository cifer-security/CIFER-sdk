/**
 * @module web2/transmission
 * @description Web2 secret transmissions. The session signs. Blackbox coordinates the nodes.
 * `blockNumberAt` estimates a future Base block from a unix time for setup.
 */

import { sha256 } from '@noble/hashes/sha256';
import { WEB2_CHAIN_ID } from '../types/common.js';
import type {
  SetupTransmissionParams,
  TransmissionChangeResult,
  TransmissionFollowUpParams,
  TransmissionHistoryParams,
  TransmissionListResult,
  TransmissionLookupResult,
  TransmissionReadParams,
  TransmissionSecretReadParams,
  TransmissionUsage,
  Web2Session,
} from '../types/web2.js';
import { withApplicationKey } from '../internal/applicationKey.js';
import { signDataString } from '../internal/auth/signer.js';
import { BlackboxError, Web2AuthError } from '../internal/errors/index.js';

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const PRINCIPAL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;

type TransmissionAction = 'setup' | 'cancel' | 'approve' | 'withdraw';

function normalizeUrl(blackboxUrl: string): string {
  return blackboxUrl.replace(/\/$/, '');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sha256Hex(value: string): string {
  return bytesToHex(sha256(new TextEncoder().encode(value)));
}

function generateRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytesToHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function resolveRequestId(requestId: string | undefined): string {
  if (requestId !== undefined) {
    if (!UUID_V4_PATTERN.test(requestId)) {
      throw new Web2AuthError('requestId must be a lowercase UUIDv4');
    }
    return requestId;
  }
  return generateRequestId();
}

function canonicalSecretId(secretId: number | bigint): string {
  if (typeof secretId === 'bigint') {
    if (secretId < 1n || secretId > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Web2AuthError('secretId must be a positive safe integer');
    }
    return secretId.toString();
  }
  if (!Number.isSafeInteger(secretId) || secretId < 1) {
    throw new Web2AuthError('secretId must be a positive safe integer');
  }
  return String(secretId);
}

function assertPrincipalId(value: string, label: string): void {
  if (!PRINCIPAL_ID_PATTERN.test(value)) {
    throw new Web2AuthError(`${label} must be a principal id`);
  }
}

function assertSetup(params: SetupTransmissionParams): void {
  assertPrincipalId(params.recipientPrincipalId, 'recipientPrincipalId');
  if (params.recipientPrincipalId === params.session.principalId) {
    throw new Web2AuthError('recipientPrincipalId must be a principal other than the owner');
  }
  if (params.protocol === 'at_block') {
    if (!Number.isSafeInteger(params.blockNumber) || params.blockNumber < 0) {
      throw new Web2AuthError('blockNumber must be a non-negative safe integer');
    }
    return;
  }
  const { consentees, threshold } = params;
  if (consentees.length < 1 || consentees.length > 15) {
    throw new Web2AuthError('consentees must be 1 to 15 principals');
  }
  if (new Set(consentees).size !== consentees.length) {
    throw new Web2AuthError('consentees must be distinct');
  }
  for (const consentee of consentees) {
    assertPrincipalId(consentee, 'consentee');
    if (consentee === params.session.principalId) {
      throw new Web2AuthError('The owner cannot be a consentee');
    }
  }
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > consentees.length) {
    throw new Web2AuthError('threshold must be an integer from 1 through the consentee count');
  }
  if (params.protocol === 'on_consent_at_block') {
    if (!Number.isSafeInteger(params.blockNumber) || params.blockNumber < 0) {
      throw new Web2AuthError('blockNumber must be a non-negative safe integer');
    }
  }
}

function setupPayload(params: SetupTransmissionParams): Record<string, unknown> {
  if (params.protocol === 'at_block') {
    return {
      blockNumber: params.blockNumber,
      protocol: params.protocol,
      recipientPrincipalId: params.recipientPrincipalId,
    };
  }
  if (params.protocol === 'on_consent') {
    return {
      consentees: params.consentees,
      protocol: params.protocol,
      recipientPrincipalId: params.recipientPrincipalId,
      threshold: params.threshold,
    };
  }
  return {
    blockNumber: params.blockNumber,
    consentees: params.consentees,
    protocol: params.protocol,
    recipientPrincipalId: params.recipientPrincipalId,
    threshold: params.threshold,
  };
}

async function postChange(args: {
  action: TransmissionAction;
  session: Web2Session;
  secretId: number | bigint;
  payload: Record<string, unknown>;
  requestId: string | undefined;
  blackboxUrl: string;
  fetch: typeof fetch | undefined;
}): Promise<TransmissionChangeResult> {
  const requestId = resolveRequestId(args.requestId);
  const secretIdPart = canonicalSecretId(args.secretId);
  await args.session.ensureValid();
  const sessionAddress = await args.session.signer.getAddress();
  const timestamp = Date.now();
  const payloadStr = JSON.stringify(args.payload);
  const payloadDigest = sha256Hex(payloadStr);
  const dataString = `${WEB2_CHAIN_ID}_${secretIdPart}_${sessionAddress}_${timestamp}_transmission_${requestId}_${args.action}_${payloadDigest}`;
  const signed = await signDataString(dataString, args.session.signer);
  const endpoint = `/web2/transmission/${args.action}`;
  const fetchFn = withApplicationKey(args.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(args.blackboxUrl)}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestId,
      data: signed.data,
      signature: signed.signature,
      payload: payloadStr,
    }),
  });
  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const msg =
      (typeof errorBody.error === 'string' && errorBody.error) ||
      (typeof errorBody.message === 'string' && errorBody.message) ||
      `Transmission ${args.action} failed with status ${response.status}`;
    throw new BlackboxError(msg, { statusCode: response.status, endpoint });
  }
  return (await response.json()) as TransmissionChangeResult;
}

/**
 * Set up one transmission on a Web2 secret.
 *
 * The signed string is
 * `-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_setup_<payloadDigest>`.
 * There is no email step. A live owner session is enough.
 *
 * @param params - Protocol, recipient, and the condition fields for that protocol.
 * @returns The Blackbox decision. Check `success`. A false result is not pending.
 */
export async function setupTransmission(
  params: SetupTransmissionParams,
): Promise<TransmissionChangeResult> {
  resolveRequestId(params.requestId);
  canonicalSecretId(params.secretId);
  assertSetup(params);
  return postChange({
    action: 'setup',
    session: params.session,
    secretId: params.secretId,
    payload: setupPayload(params),
    requestId: params.requestId,
    blackboxUrl: params.blackboxUrl,
    fetch: params.fetch,
  });
}

function assertTransmissionId(transmissionId: string): void {
  if (transmissionId.length === 0) {
    throw new Web2AuthError('transmissionId is required');
  }
}

async function followUp(
  action: 'cancel' | 'approve' | 'withdraw',
  params: TransmissionFollowUpParams,
): Promise<TransmissionChangeResult> {
  resolveRequestId(params.requestId);
  canonicalSecretId(params.secretId);
  assertTransmissionId(params.transmissionId);
  return postChange({
    action,
    session: params.session,
    secretId: params.secretId,
    payload: { transmissionId: params.transmissionId },
    requestId: params.requestId,
    blackboxUrl: params.blackboxUrl,
    fetch: params.fetch,
  });
}

/** Cancel a pending transmission. Requires the owner's live session. */
export function cancelTransmission(params: TransmissionFollowUpParams): Promise<TransmissionChangeResult> {
  return followUp('cancel', params);
}

/** Record this consentee's approval. Requires that consentee's live session. */
export function approveTransmission(params: TransmissionFollowUpParams): Promise<TransmissionChangeResult> {
  return followUp('approve', params);
}

/** Remove this consentee's confirmed approval. Requires that consentee's live session. */
export function withdrawTransmission(params: TransmissionFollowUpParams): Promise<TransmissionChangeResult> {
  return followUp('withdraw', params);
}

async function signedRead(params: TransmissionReadParams): Promise<{
  base: string;
  fetchFn: typeof fetch;
  data: string;
  signature: string;
}> {
  await params.session.ensureValid();
  const sessionAddress = await params.session.signer.getAddress();
  const timestamp = Date.now();
  const dataString = `${WEB2_CHAIN_ID}_${params.session.principalId}_${sessionAddress}_${timestamp}`;
  const signed = await signDataString(dataString, params.session.signer);
  return {
    base: normalizeUrl(params.blackboxUrl),
    fetchFn: withApplicationKey(params.fetch ?? fetch),
    data: signed.data,
    signature: signed.signature,
  };
}

function readUrl(
  base: string,
  path: string,
  data: string,
  signature: string,
  extra?: { includeHistory?: boolean; secretId?: string },
): string {
  const query = new URLSearchParams();
  query.set('data', data);
  query.set('signature', signature);
  if (extra?.includeHistory) query.set('includeHistory', 'true');
  if (extra?.secretId !== undefined) query.set('secretId', extra.secretId);
  return `${base}${path}?${query.toString()}`;
}

async function getJson<T>(fetchFn: typeof fetch, url: string, endpoint: string): Promise<T> {
  const response = await fetchFn(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const msg =
      (typeof errorBody.error === 'string' && errorBody.error) ||
      (typeof errorBody.message === 'string' && errorBody.message) ||
      `Transmission read failed with status ${response.status}`;
    throw new BlackboxError(msg, { statusCode: response.status, endpoint });
  }
  return (await response.json()) as T;
}

/** Every pending transmission the caller set up. */
export async function listTransmissions(params: TransmissionReadParams): Promise<TransmissionListResult> {
  const read = await signedRead(params);
  return getJson(read.fetchFn, readUrl(read.base, '/web2/transmission', read.data, read.signature), '/web2/transmission');
}

/** The caller's pending transmission for one secret, or null. */
export async function getTransmission(params: TransmissionSecretReadParams): Promise<TransmissionLookupResult> {
  const secretId = canonicalSecretId(params.secretId);
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmission', read.data, read.signature, { secretId }),
    '/web2/transmission',
  );
}

/** Pending, executed, and cancelled transmissions the caller set up. */
export async function listTransmissionHistory(params: TransmissionHistoryParams): Promise<TransmissionListResult> {
  const secretId = params.secretId === undefined ? undefined : canonicalSecretId(params.secretId);
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmission', read.data, read.signature, { includeHistory: true, secretId }),
    '/web2/transmission',
  );
}

/** Pending consent transmissions that name the caller, with `callerApproved`. */
export async function listConsentTransmissions(params: TransmissionReadParams): Promise<TransmissionListResult> {
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmissions/consent', read.data, read.signature),
    '/web2/transmissions/consent',
  );
}

/** Pending or executed transmissions that name the caller as recipient. */
export async function listIncomingTransmissions(params: TransmissionReadParams): Promise<TransmissionListResult> {
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmissions/incoming', read.data, read.signature),
    '/web2/transmissions/incoming',
  );
}

/** Enabled protocols, limits, used counts, and the current cycle bounds. */
export async function getTransmissionUsage(params: TransmissionReadParams): Promise<TransmissionUsage> {
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmission/usage', read.data, read.signature),
    '/web2/transmission/usage',
  );
}

export {
  BASE_BLOCK_TIME_SECONDS,
  blockNumberAt,
  type BlockNumberAtParams,
} from './base-block.js';
