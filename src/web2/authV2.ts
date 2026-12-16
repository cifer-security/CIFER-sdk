/**
 * @module web2/auth/v2
 * @description Web2 v2 auth. Returns the custody key to the caller.
 * Does not store that key and does not open a session.
 */

import type { CustodyKeyResult, V2LoginParams } from '../types/web2.js';
import { withApplicationKey } from '../internal/applicationKey.js';
import { Web2AuthError } from '../internal/errors/index.js';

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

/**
 * Log in with a password or a social token.
 *
 * Password login of an existing verified account returns the custody private key.
 * The caller stores that key and builds an {@link Ed25519Signer} for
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

  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/login');
  }
  return readCustodyKey(await response.json());
}
