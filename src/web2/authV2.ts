/**
 * @module web2/auth/v2
 * @description Web2 v2 auth. Returns the custody key to the caller.
 * Does not store that key and does not open a session.
 */

import type {
  CustodyKeyResult,
  V2DeleteAccountParams,
  V2ForgotPasswordParams,
  V2LoginParams,
  V2RegisterParams,
  V2ResendOtpParams,
  V2ResetPasswordParams,
  V2VerifyEmailParams,
} from '../types/web2.js';
import { WEB2_CHAIN_ID } from '../types/common.js';
import { signDataString } from '../internal/auth/signer.js';
import { withApplicationKey } from '../internal/applicationKey.js';
import { DecryptionError, Web2AuthError } from '../internal/errors/index.js';
import { decryptPayload } from '../local/decrypt.js';
import { generateKeyPair } from '../local/keys.js';

const HEX_64 = /^[0-9a-f]{64}$/;

function normalizeUrl(blackboxUrl: string): string {
  return blackboxUrl.replace(/\/$/, '');
}

async function handleErrorResponse(response: Response, endpoint: string): Promise<never> {
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  const message =
    (typeof body.error === 'string' && body.error) ||
    (typeof body.message === 'string' && body.message) ||
    `Request to ${endpoint} failed with status ${response.status}`;
  throw new Web2AuthError(message);
}

function readCustodyKey(body: unknown): CustodyKeyResult {
  if (!body || typeof body !== 'object') {
    throw new Web2AuthError('Custody key response is invalid');
  }
  const record = body as Record<string, unknown>;
  const { principalId, publicKey, privateKey, nodeRegistrationStatus } = record;
  const statusOk =
    nodeRegistrationStatus === 'complete' ||
    nodeRegistrationStatus === 'partial' ||
    nodeRegistrationStatus === 'failed' ||
    nodeRegistrationStatus === 'pending';
  if (
    typeof principalId !== 'string' ||
    principalId.length === 0 ||
    typeof publicKey !== 'string' ||
    !HEX_64.test(publicKey) ||
    typeof privateKey !== 'string' ||
    !HEX_64.test(privateKey) ||
    !statusOk
  ) {
    throw new Web2AuthError('Custody key response is invalid');
  }
  return { principalId, publicKey, privateKey, nodeRegistrationStatus };
}

function isWrap(value: unknown): value is { cifer: string; encryptedMessage: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.cifer === 'string' && typeof record.encryptedMessage === 'string';
}

async function openCustodyResponse(body: unknown, mlkemPrivateKey: string): Promise<CustodyKeyResult> {
  if (!body || typeof body !== 'object') {
    throw new Web2AuthError('Custody key response is invalid');
  }
  const record = body as Record<string, unknown>;
  const { principalId, publicKey, privateKey, nodeRegistrationStatus } = record;
  const statusOk =
    nodeRegistrationStatus === 'complete' ||
    nodeRegistrationStatus === 'partial' ||
    nodeRegistrationStatus === 'failed' ||
    nodeRegistrationStatus === 'pending';
  if (
    typeof principalId !== 'string' ||
    principalId.length === 0 ||
    typeof publicKey !== 'string' ||
    !HEX_64.test(publicKey) ||
    !isWrap(privateKey) ||
    !statusOk
  ) {
    throw new Web2AuthError('Custody key response is invalid');
  }
  let plaintext: string;
  try {
    const opened = await decryptPayload({
      privateKey: mlkemPrivateKey,
      cifer: privateKey.cifer,
      encryptedMessage: privateKey.encryptedMessage,
      inputFormat: 'base64',
    });
    plaintext = opened.plaintext;
  } catch (err) {
    if (err instanceof DecryptionError) {
      throw new Web2AuthError('Custody key response is invalid');
    }
    throw err;
  }
  if (!HEX_64.test(plaintext)) {
    throw new Web2AuthError('Custody key response is invalid');
  }
  return {
    principalId,
    publicKey,
    privateKey: plaintext,
    nodeRegistrationStatus: nodeRegistrationStatus as CustodyKeyResult['nodeRegistrationStatus'],
  };
}

async function postForCustodyKey(
  endpoint: string,
  blackboxUrl: string,
  jsonBody: Record<string, string>,
  fetchImpl: typeof fetch | undefined,
): Promise<CustodyKeyResult> {
  const kem = await generateKeyPair();
  const fetchFn = withApplicationKey(fetchImpl ?? fetch);
  const response = await fetchFn(`${normalizeUrl(blackboxUrl)}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...jsonBody, mlkemPublicKey: kem.publicKey }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, endpoint);
  }
  return openCustodyResponse(await response.json(), kem.privateKey);
}

/**
 * Log in with a password or a social token.
 *
 * The SDK generates an ephemeral ML-KEM-768 key, sends `mlkemPublicKey`, and
 * decrypts the custody seed. The returned `privateKey` is lowercase hex.
 * The caller stores that seed and builds an {@link Ed25519Signer} for
 * `web2.session.createManagedSession`.
 *
 * @param params - Login parameters
 * @returns The custody key
 */
export async function login(params: V2LoginParams): Promise<CustodyKeyResult> {
  let body: Record<string, string>;
  if (params.method === 'password') {
    if (typeof params.email !== 'string' || !params.email.includes('@')) {
      throw new Web2AuthError('Valid email is required');
    }
    if (typeof params.password !== 'string' || params.password.length === 0) {
      throw new Web2AuthError('password is required');
    }
    body = { method: 'password', email: params.email, password: params.password };
  } else if (params.method === 'social') {
    if (params.provider !== 'google' && params.provider !== 'facebook' && params.provider !== 'apple') {
      throw new Web2AuthError('provider must be google, facebook, or apple');
    }
    if (typeof params.token !== 'string' || params.token.length === 0) {
      throw new Web2AuthError('token is required');
    }
    body = { method: 'social', provider: params.provider, token: params.token };
    if (params.email !== undefined) {
      body.email = params.email;
    }
  } else {
    throw new Web2AuthError('method must be password or social');
  }

  return postForCustodyKey('/web2/v2/auth/login', params.blackboxUrl, body, params.fetch);
}

export async function register(
  params: V2RegisterParams
): Promise<{ principalId: string; message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email, password: params.password }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/register');
  }
  const body = (await response.json()) as { principalId: string; message: string };
  return { principalId: body.principalId, message: body.message };
}

export async function resendOtp(params: V2ResendOtpParams): Promise<{ message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/resend-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/resend-otp');
  }
  const body = (await response.json()) as { message: string };
  return { message: body.message };
}

export async function verifyEmail(params: V2VerifyEmailParams): Promise<CustodyKeyResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/verify-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email, otp: params.otp }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/verify-email');
  }
  return readCustodyKey(await response.json());
}

export async function forgotPassword(
  params: V2ForgotPasswordParams
): Promise<{ message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/forgot-password');
  }
  const body = (await response.json()) as { message: string };
  return { message: body.message };
}

export async function resetPassword(params: V2ResetPasswordParams): Promise<CustodyKeyResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email,
      otp: params.otp,
      newPassword: params.newPassword,
    }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/reset-password');
  }
  return readCustodyKey(await response.json());
}

export async function deleteAccount(
  params: V2DeleteAccountParams
): Promise<{ success: true; message: string }> {
  await params.session.ensureValid();
  const sessionAddress = await params.session.signer.getAddress();
  const data = `${WEB2_CHAIN_ID}_${params.session.principalId}_${sessionAddress}_${Date.now()}`;
  const signed = await signDataString(data, params.session.signer);
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/delete-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: signed.data, signature: signed.signature }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/delete-account');
  }
  const body = (await response.json()) as { success: true; message: string };
  return { success: body.success, message: body.message };
}
