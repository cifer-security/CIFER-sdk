import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { login } from '../src/web2/authV2.js';
import { Web2AuthError } from '../src/internal/errors/index.js';

const publicKey = 'ab'.repeat(32);
const privateKey = 'cd'.repeat(32);

describe('web2.auth.v2.login password', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the custody key for an existing email and password', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey,
          privateKey,
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 }
      )
    );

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
        body: JSON.stringify({
          method: 'password',
          email: 'person@example.com',
          password: 'existing-password',
        }),
      })
    );
  });

  it('returns the key when node registration failed', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey,
          privateKey,
          nodeRegistrationStatus: 'failed',
        }),
        { status: 200 }
      )
    );

    const result = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.nodeRegistrationStatus).toBe('failed');
    expect(result.privateKey).toBe(privateKey);
  });

  it('throws Web2AuthError when the password is rejected', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Invalid email or password' }), { status: 401 })
    );

    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: 'wrong-password',
        blackboxUrl: 'http://localhost:3010',
      })
    ).rejects.toEqual(expect.objectContaining({
      name: 'Web2AuthError',
      message: 'Invalid email or password',
    }));
  });

  it('throws before fetch when the custody key is not 64 lowercase hex chars', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey: 'AB'.repeat(32),
          privateKey,
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 }
      )
    );

    const error = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Web2AuthError);
    expect((error as Web2AuthError).message).toBe('Custody key response is invalid');
    expect((error as Web2AuthError).message).not.toContain('AB');
  });

  it('does not call fetch for a missing password', async () => {
    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: '',
        blackboxUrl: 'http://localhost:3010',
      })
    ).rejects.toEqual(expect.objectContaining({ message: 'password is required' }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not persist the key from this module', () => {
    const source = readFileSync(new URL('../src/web2/authV2.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/localStorage|indexedDB|writeFile|createWriteStream/);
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
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-social',
          publicKey: 'ab'.repeat(32),
          privateKey: 'cd'.repeat(32),
          nodeRegistrationStatus: 'partial',
        }),
        { status: 200 }
      )
    );

    const result = await login({
      method: 'social',
      provider: 'google',
      token: 'provider-token',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.principalId).toBe('p-social');
    expect(result.nodeRegistrationStatus).toBe('partial');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/login',
      expect.objectContaining({
        body: JSON.stringify({
          method: 'social',
          provider: 'google',
          token: 'provider-token',
        }),
      })
    );
  });

  it('includes email when the caller passed it', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-social',
          publicKey: 'ab'.repeat(32),
          privateKey: 'cd'.repeat(32),
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 }
      )
    );

    await login({
      method: 'social',
      provider: 'apple',
      token: 'apple-token',
      email: 'person@example.com',
      blackboxUrl: 'http://localhost:3010',
    });

    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string) as {
      email?: string;
    };
    expect(body.email).toBe('person@example.com');
  });

  it('rejects an unknown provider before fetch', async () => {
    await expect(
      login({
        method: 'social',
        provider: 'github' as 'google',
        token: 't',
        blackboxUrl: 'http://localhost:3010',
      })
    ).rejects.toEqual(expect.objectContaining({
      message: 'provider must be google, facebook, or apple',
    }));
    expect(fetch).not.toHaveBeenCalled();
  });
});
