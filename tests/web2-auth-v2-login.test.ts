import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { login } from '../src/web2/authV2.js';
import { Web2AuthError } from '../src/internal/errors/index.js';
import { base64ToBytes } from '../src/local/encoding.js';
import { wrappedCustodyResponse } from './helpers/wrappedCustodyResponse.js';

const publicKey = 'ab'.repeat(32);
const privateKey = 'cd'.repeat(32);

function mockCustody(
  nodeRegistrationStatus: 'complete' | 'partial' | 'failed' | 'pending',
  principalId = 'p-old',
  seed = privateKey,
) {
  vi.mocked(fetch).mockImplementation(async (_url, init) =>
    wrappedCustodyResponse(init, {
      principalId,
      publicKey,
      seed,
      nodeRegistrationStatus,
    }),
  );
}

function sentBody(): Record<string, string> {
  return JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, string>;
}

describe('web2.auth.v2.login password', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the custody key for an existing email and password', async () => {
    mockCustody('complete');

    const result = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010/',
    });

    expect(result).toEqual({
      principalId: 'p-old',
      publicKey,
      privateKey,
      nodeRegistrationStatus: 'complete',
    });
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/login',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const body = sentBody();
    expect(body).toMatchObject({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
    });
    expect(base64ToBytes(body.mlkemPublicKey)).toHaveLength(1184);
  });

  it('returns the key when node registration failed', async () => {
    mockCustody('failed');

    const result = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.nodeRegistrationStatus).toBe('failed');
    expect(result.privateKey).toBe(privateKey);
  });

  it('returns the key when node registration is pending', async () => {
    mockCustody('pending');

    const result = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.nodeRegistrationStatus).toBe('pending');
    expect(result.privateKey).toBe(privateKey);
  });

  it('sends a new mlkemPublicKey on each login', async () => {
    mockCustody('complete');

    await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });
    await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });

    const first = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as { mlkemPublicKey: string };
    const second = JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body)) as { mlkemPublicKey: string };
    expect(first.mlkemPublicKey).not.toBe(second.mlkemPublicKey);
  });

  it('throws Web2AuthError when the password is rejected', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Invalid email or password' }), { status: 401 }),
    );

    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: 'wrong-password',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      name: 'Web2AuthError',
      message: 'Invalid email or password',
    }));
    expect(base64ToBytes(sentBody().mlkemPublicKey)).toHaveLength(1184);
  });

  it('rejects a wrap that does not decrypt', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey,
          privateKey: { cifer: 'aaaa', encryptedMessage: 'bbbb' },
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 },
      ),
    );

    const error = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Web2AuthError);
    expect((error as Web2AuthError).message).toBe('Custody key response is invalid');
    expect((error as Web2AuthError).message).not.toContain('aaaa');
  });

  it('rejects a string privateKey', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey,
          privateKey,
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 },
      ),
    );

    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: 'existing-password',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      message: 'Custody key response is invalid',
    }));
  });

  it('rejects a decrypted value that is not 64 lowercase hex', async () => {
    mockCustody('complete', 'p-old', 'not-a-seed');

    const error = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Web2AuthError);
    expect((error as Web2AuthError).message).toBe('Custody key response is invalid');
    expect((error as Web2AuthError).message).not.toContain('not-a-seed');
  });

  it('does not call fetch for a missing password', async () => {
    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: '',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({ message: 'password is required' }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not persist or log the key from this module', () => {
    const source = readFileSync(new URL('../src/web2/authV2.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/localStorage|indexedDB|writeFile|createWriteStream/);
    expect(source).not.toMatch(/console\.(log|debug|info|warn|error)/);
  });
});

describe('web2.auth.v2.login social', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the provider token and omits email when it was not passed', async () => {
    vi.mocked(fetch).mockImplementation(async (_url, init) =>
      wrappedCustodyResponse(init, {
        principalId: 'p-social',
        publicKey,
        seed: privateKey,
        nodeRegistrationStatus: 'partial',
        email: 'person@example.com',
      }),
    );

    const result = await login({
      method: 'social',
      provider: 'google',
      token: 'provider-token',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.principalId).toBe('p-social');
    expect(result.privateKey).toBe(privateKey);
    expect(result.nodeRegistrationStatus).toBe('partial');
    expect(result.email).toBe('person@example.com');
    const body = sentBody();
    expect(body).toMatchObject({
      method: 'social',
      provider: 'google',
      token: 'provider-token',
    });
    expect(body).not.toHaveProperty('email');
    expect(base64ToBytes(body.mlkemPublicKey)).toHaveLength(1184);
  });

  it('includes email when the caller passed it', async () => {
    mockCustody('complete', 'p-social');

    await login({
      method: 'social',
      provider: 'apple',
      token: 'apple-token',
      email: 'person@example.com',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(sentBody().email).toBe('person@example.com');
  });

  it('rejects an unknown provider before fetch', async () => {
    await expect(
      login({
        method: 'social',
        provider: 'github' as 'google',
        token: 't',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      message: 'provider must be google, facebook, or apple',
    }));
    expect(fetch).not.toHaveBeenCalled();
  });
});
