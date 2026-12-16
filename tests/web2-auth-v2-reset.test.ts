import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { forgotPassword, resetPassword } from '../src/web2/authV2.js';
import { base64ToBytes } from '../src/local/encoding.js';
import { wrappedCustodyResponse } from './helpers/wrappedCustodyResponse.js';

describe('web2.auth.v2 password reset', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('forgotPassword returns the message and no key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: 'If an account with this email exists, a password reset code has been sent.',
        }),
        { status: 200 }
      )
    );

    const result = await forgotPassword({
      email: 'person@example.com',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result).toEqual({
      message: 'If an account with this email exists, a password reset code has been sent.',
    });
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/forgot-password',
      expect.objectContaining({
        body: JSON.stringify({ email: 'person@example.com' }),
      })
    );
    const forgotBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(forgotBody).not.toHaveProperty('mlkemPublicKey');
  });

  it('resetPassword returns the replacement key', async () => {
    const seed = 'ef'.repeat(32);
    vi.mocked(fetch).mockImplementation(async (_url, init) =>
      wrappedCustodyResponse(init, {
        principalId: 'p-old',
        publicKey: 'ab'.repeat(32),
        seed,
        nodeRegistrationStatus: 'complete',
      }),
    );

    const result = await resetPassword({
      email: 'person@example.com',
      otp: '123456',
      newPassword: 'new-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.privateKey).toBe(seed);
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, string>;
    expect(body).toMatchObject({
      email: 'person@example.com',
      otp: '123456',
      newPassword: 'new-password',
    });
    expect(base64ToBytes(body.mlkemPublicKey)).toHaveLength(1184);
  });

  it('resetPassword throws on 503 and returns no key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: 'Password reset could not be completed. Try again.' }),
        { status: 503 },
      ),
    );

    await expect(
      resetPassword({
        email: 'person@example.com',
        otp: '123456',
        newPassword: 'new-password',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      name: 'Web2AuthError',
      message: 'Password reset could not be completed. Try again.',
    }));
    const requestBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(base64ToBytes(requestBody.mlkemPublicKey as string)).toHaveLength(1184);
    expect(requestBody).not.toHaveProperty('privateKey');
  });
});
