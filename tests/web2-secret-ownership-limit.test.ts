/**
 * @file tests/web2-secret-ownership-limit.test.ts
 * @description createSecret reports the owned-secret cap as a typed error.
 */

import { describe, it, expect, vi } from 'vitest';
import { createSecret } from '../src/web2/secret.js';
import { createClient } from '../src/web2/client.js';
import { useExistingSessionKey } from '../src/web2/session.js';
import { isSecretOwnershipLimitError, SecretOwnershipLimitError } from '../src/internal/errors/index.js';

const testPrivateKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const principalId = 'test-principal-uuid';
const limitMessage = 'Principal already owns the maximum of 30 secrets';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('createSecret ownership limit', () => {
  it('throws SecretOwnershipLimitError when blackbox rejects creation at the cap', async () => {
    const session = useExistingSessionKey({ sessionPrivateKey: testPrivateKey, principalId });
    const fetchFn = vi.fn(async () => jsonResponse(403, { error: limitMessage }));

    const error = await createSecret({
      session,
      blackboxUrl: 'https://blackbox.example',
      fetch: fetchFn as typeof fetch,
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(SecretOwnershipLimitError);
    expect(isSecretOwnershipLimitError(error)).toBe(true);
    expect(error).toMatchObject({
      name: 'SecretOwnershipLimitError',
      message: limitMessage,
      statusCode: 403,
      endpoint: '/web2/secret',
      maxOwnedSecrets: 30,
    });
  });

  it('reads the cap message from the errors array', async () => {
    const session = useExistingSessionKey({ sessionPrivateKey: testPrivateKey, principalId });
    const fetchFn = vi.fn(async () => jsonResponse(403, { errors: [{ message: limitMessage }] }));

    await expect(createSecret({
      session,
      blackboxUrl: 'https://blackbox.example',
      fetch: fetchFn as typeof fetch,
    })).rejects.toBeInstanceOf(SecretOwnershipLimitError);
  });

  it('keeps other creation failures as BlackboxError', async () => {
    const session = useExistingSessionKey({ sessionPrivateKey: testPrivateKey, principalId });
    const fetchFn = vi.fn(async () => jsonResponse(503, { error: 'cluster unavailable' }));

    await expect(createSecret({
      session,
      blackboxUrl: 'https://blackbox.example',
      fetch: fetchFn as typeof fetch,
    })).rejects.toMatchObject({
      name: 'BlackboxError',
      message: 'cluster unavailable',
      statusCode: 503,
    });
  });

  it('surfaces the same error from Web2Client.createSecret', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(403, { error: limitMessage }));
    const client = createClient({
      blackboxUrl: 'https://blackbox.example',
      fetch: fetchFn as typeof fetch,
    });
    client.useExistingSessionKey({ sessionPrivateKey: testPrivateKey, principalId });

    await expect(client.createSecret()).rejects.toBeInstanceOf(SecretOwnershipLimitError);
  });
});
