import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { register, resendOtp, verifyEmail } from '../src/web2/authV2.js';
import { base64ToBytes } from '../src/local/encoding.js';
import { wrappedCustodyResponse } from './helpers/wrappedCustodyResponse.js';

const publicKey = 'ab'.repeat(32);
const privateKey = 'cd'.repeat(32);

describe('web2.auth.v2 register and verify', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('register posts email and password and returns no key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ principalId: 'p-new', message: 'OTP sent to email' }),
        { status: 201 }
      )
    );

    const result = await register({
      email: 'person@example.com',
      password: 'at-least-8',
      blackboxUrl: 'http://localhost:3010/',
    });

    expect(result).toEqual({ principalId: 'p-new', message: 'OTP sent to email' });
    expect(result).not.toHaveProperty('privateKey');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/register',
      expect.objectContaining({
        body: JSON.stringify({ email: 'person@example.com', password: 'at-least-8' }),
      })
    );
    const registerBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(registerBody).not.toHaveProperty('mlkemPublicKey');
  });

  it('resendOtp posts the email', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: 'If an account with this email exists and is not yet verified, a new OTP has been sent.',
        }),
        { status: 200 }
      )
    );

    const result = await resendOtp({
      email: 'person@example.com',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.message).toContain('not yet verified');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/resend-otp',
      expect.objectContaining({
        body: JSON.stringify({ email: 'person@example.com' }),
      })
    );
    const resendBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(resendBody).not.toHaveProperty('mlkemPublicKey');
  });

  it('verifyEmail returns the custody key', async () => {
    vi.mocked(fetch).mockImplementation(async (_url, init) =>
      wrappedCustodyResponse(init, {
        principalId: 'p-new',
        publicKey,
        seed: privateKey,
        nodeRegistrationStatus: 'partial',
      }),
    );

    const result = await verifyEmail({
      email: 'person@example.com',
      otp: '123456',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.privateKey).toBe(privateKey);
    expect(result.nodeRegistrationStatus).toBe('partial');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/verify-email',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, string>;
    expect(body).toMatchObject({ email: 'person@example.com', otp: '123456' });
    expect(base64ToBytes(body.mlkemPublicKey)).toHaveLength(1184);
  });
});
