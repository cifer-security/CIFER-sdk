import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { forgotPassword, resetPassword } from '../src/web2/authV2.js';
import { Web2AuthError } from '../src/internal/errors/index.js';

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
  });

  it('resetPassword returns the replacement key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey: 'ab'.repeat(32),
          privateKey: 'ef'.repeat(32),
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 }
      )
    );

    const result = await resetPassword({
      email: 'person@example.com',
      otp: '123456',
      newPassword: 'new-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.privateKey).toBe('ef'.repeat(32));
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/reset-password',
      expect.objectContaining({
        body: JSON.stringify({
          email: 'person@example.com',
          otp: '123456',
          newPassword: 'new-password',
        }),
      })
    );
  });

  it('resetPassword throws on 503 and returns no key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: 'Password reset could not be completed. Try again.' }),
        { status: 503 }
      )
    );

    await expect(
      resetPassword({
        email: 'person@example.com',
        otp: '123456',
        newPassword: 'new-password',
        blackboxUrl: 'http://localhost:3010',
      })
    ).rejects.toEqual(expect.any(Web2AuthError));
  });
});
