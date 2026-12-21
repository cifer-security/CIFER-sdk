import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { verifySocial } from '../src/web2/authV2.js';
import { Web2AuthError } from '../src/internal/errors/index.js';

function sentBody(): Record<string, string> {
  return JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, string>;
}

describe('web2.auth.v2.verifySocial', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts provider and token and returns valid plus principalId', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ valid: true, principalId: 'p-social' }), { status: 200 }),
    );

    const result = await verifySocial({
      provider: 'google',
      token: 'provider-token',
      blackboxUrl: 'http://localhost:3010/',
    });

    expect(result).toEqual({ valid: true, principalId: 'p-social' });
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('http://localhost:3010/web2/v2/auth/verify-social');
    expect(sentBody()).toEqual({ provider: 'google', token: 'provider-token' });
    expect(sentBody()).not.toHaveProperty('email');
    expect(sentBody()).not.toHaveProperty('mlkemPublicKey');
  });

  it('rejects an unknown provider before fetch', async () => {
    await expect(
      verifySocial({
        provider: 'github' as 'google',
        token: 't',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      message: 'provider must be google, facebook, or apple',
    }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects an empty token before fetch', async () => {
    await expect(
      verifySocial({
        provider: 'apple',
        token: '',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      message: 'token is required',
    }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('throws Web2AuthError when Blackbox rejects the token', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ error: 'Invalid sign-in token.' }), { status: 401 }),
    );

    await expect(
      verifySocial({
        provider: 'facebook',
        token: 'expired',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toBeInstanceOf(Web2AuthError);
  });
});
