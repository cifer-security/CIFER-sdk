import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as auth from '../src/web2/auth.js';

describe('existing web2.auth routes', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('register, verifyEmail, and resetPassword stay on /web2/auth', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ principalId: 'p-1', message: 'OTP sent to email' }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ principalId: 'p-1', emailVerified: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Password has been reset successfully' }), { status: 200 }));

    await auth.register({
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });
    await auth.verifyEmail({
      email: 'person@example.com',
      otp: '123456',
      blackboxUrl: 'http://localhost:3010',
    });
    const reset = await auth.resetPassword({
      email: 'person@example.com',
      otp: '123456',
      newPassword: 'new-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(reset).toEqual({ message: 'Password has been reset successfully' });
    expect(vi.mocked(fetch).mock.calls.map(call => call[0])).toEqual([
      'http://localhost:3010/web2/auth/register',
      'http://localhost:3010/web2/auth/verify-email',
      'http://localhost:3010/web2/auth/reset-password',
    ]);
    expect(auth.v2.login).toEqual(expect.any(Function));
    expect(auth.v2.verifySocial).toEqual(expect.any(Function));
    expect(auth.v2.resetPassword).toEqual(expect.any(Function));
  });
});
