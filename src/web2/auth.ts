/**
 * @module web2/auth
 * @description Web2 authentication.
 *
 * web2.auth v1 will be removed in March 2027. Use `web2.auth.v2`.
 *
 * These v1 functions stay callable until that removal: `register`,
 * `verifyEmail`, `registerKey`, `resendOtp`, `forgotPassword`,
 * `resetPassword`, `requestAccountDeletion`,
 * `confirmAccountDeletion`, `retryNodeRegistration`, and
 * `nodeRegistrationStatus`.
 *
 * `verifyCredentials` stays after that removal. Password accounts from
 * `web2.auth.v2.register` still use it, and a social account can later
 * set a password with forgot-password.
 */

import type {
  RegisterParams,
  RegisterResult,
  VerifyEmailParams,
  VerifyEmailResult,
  RegisterKeyParams,
  RegisterKeyResult,
  ResendOtpParams,
  ForgotPasswordParams,
  ResetPasswordParams,
  VerifyCredentialsParams,
  VerifyCredentialsResult,
  RequestAccountDeletionParams,
  ConfirmAccountDeletionParams,
  ConfirmAccountDeletionResult,
  RetryNodeRegistrationParams,
  RetryNodeRegistrationResult,
  NodeRegistrationStatusResult,
} from '../types/web2.js';
import { withApplicationKey } from '../internal/applicationKey.js';
import { Web2AuthError } from '../internal/errors/index.js';

// ============================================================================
// Internal helper
// ============================================================================

function normalizeUrl(blackboxUrl: string): string {
  return blackboxUrl.replace(/\/$/, '');
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

async function handleErrorResponse(
  response: Response,
  endpoint: string
): Promise<never> {
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  const message =
    (body.error as string) ||
    (body.message as string) ||
    `Request to ${endpoint} failed with status ${response.status}`;
  throw new Web2AuthError(message);
}

// ============================================================================
// Registration
// ============================================================================

/**
 * @deprecated web2.auth v1 will be removed in March 2027. Use web2.auth.v2.register.
 * Register a new Web2 principal with email and password.
 *
 * Sends an OTP to the provided email address for verification.
 *
 * @param params - Registration parameters
 * @returns The assigned principalId and server message
 *
 * @example
 * ```typescript
 * const result = await web2.auth.register({
 *   email: 'user@example.com',
 *   password: 'securePassword123',
 *   blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
 * });
 * console.log('Principal ID:', result.principalId);
 * // Now check email for OTP and call verifyEmail()
 * ```
 */
export async function register(
  params: RegisterParams
): Promise<RegisterResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/register`;

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
    }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/register');
  }

  const result = (await response.json()) as {
    principalId: string;
    message: string;
  };

  return {
    principalId: result.principalId,
    message: result.message,
  };
}

/**
 * @deprecated web2.auth v1 will be removed in March 2027. Use web2.auth.v2.verifyEmail. v2 returns the custody seed.
 * Verify the email OTP sent during registration.
 *
 * @param params - Verification parameters
 * @returns The principalId and verification status
 *
 * @example
 * ```typescript
 * const result = await web2.auth.verifyEmail({
 *   email: 'user@example.com',
 *   otp: '123456',
 *   blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
 * });
 * console.log('Verified:', result.emailVerified);
 * ```
 */
export async function verifyEmail(
  params: VerifyEmailParams
): Promise<VerifyEmailResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/verify-email`;

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email,
      otp: params.otp,
    }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/verify-email');
  }

  const result = (await response.json()) as {
    principalId: string;
    emailVerified: boolean;
  };

  return {
    principalId: result.principalId,
    emailVerified: result.emailVerified,
  };
}

/**
 * @deprecated web2.auth v1 will be removed in March 2027. web2.auth.v2 has no registerKey. verifyEmail and login return the custody seed.
 * Register an Ed25519 public key and propagate the principal to cluster nodes.
 *
 * This is Phase 2 of the registration flow. Requires a verified email
 * and valid password.
 *
 * @param params - Key registration parameters
 * @returns Registration result including node propagation status
 *
 * @example
 * ```typescript
 * const result = await web2.auth.registerKey({
 *   principalId: '550e8400-...',
 *   password: 'securePassword123',
 *   ed25519Signer: myEd25519Signer,
 *   blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
 * });
 *
 * if (result.nodeRegistrationStatus !== 'complete') {
 *   // Retry failed nodes
 *   await web2.auth.retryNodeRegistration({
 *     principalId: result.principalId,
 *     blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
 *   });
 * }
 * ```
 */
export async function registerKey(
  params: RegisterKeyParams
): Promise<RegisterKeyResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/register-key`;

  // Get public key hex
  const publicKeyBytes = params.ed25519Signer.getPublicKey();
  const publicKeyHex = bytesToHex(publicKeyBytes);

  // Sign "cifer_register:<publicKey>"
  const message = `cifer_register:${publicKeyHex}`;
  const messageBytes = new TextEncoder().encode(message);
  const signatureBytes = await params.ed25519Signer.sign(messageBytes);
  const signatureHex = bytesToHex(signatureBytes);

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      principalId: params.principalId,
      password: params.password,
      publicKey: publicKeyHex,
      signature: signatureHex,
    }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/register-key');
  }

  const result = (await response.json()) as {
    principalId: string;
    emailHex: string;
    nodeRegistrationStatus: string;
    failedNodes: string[];
    nodeErrors: string[];
  };

  return {
    principalId: result.principalId,
    emailHex: result.emailHex,
    nodeRegistrationStatus: result.nodeRegistrationStatus as RegisterKeyResult['nodeRegistrationStatus'],
    failedNodes: result.failedNodes ?? [],
    nodeErrors: result.nodeErrors ?? [],
  };
}

/**
 * @deprecated web2.auth v1 will be removed in March 2027. Use web2.auth.v2.resendOtp.
 * Resend the email verification OTP.
 *
 * Has a 60-second cooldown between requests.
 *
 * @param params - Resend parameters
 * @returns Server message
 */
export async function resendOtp(
  params: ResendOtpParams
): Promise<{ message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/resend-otp`;

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/resend-otp');
  }

  const result = (await response.json()) as { message: string };
  return { message: result.message };
}

/**
 * @deprecated web2.auth v1 will be removed in March 2027. Use web2.auth.v2.forgotPassword.
 * Send a password-reset OTP to a verified email.
 *
 * Has a 60-second cooldown between requests.
 *
 * @param params - Forgot password parameters
 * @returns Server message
 */
export async function forgotPassword(
  params: ForgotPasswordParams
): Promise<{ message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/forgot-password`;

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/forgot-password');
  }

  const result = (await response.json()) as { message: string };
  return { message: result.message };
}

/**
 * @deprecated web2.auth v1 will be removed in March 2027. Use web2.auth.v2.resetPassword. v2 returns the replacement seed.
 * Reset a password using the OTP from forgotPassword.
 *
 * @param params - Reset password parameters
 * @returns Server message
 */
export async function resetPassword(
  params: ResetPasswordParams
): Promise<{ message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/reset-password`;

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email,
      otp: params.otp,
      newPassword: params.newPassword,
    }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/reset-password');
  }

  const result = (await response.json()) as { message: string };
  return { message: result.message };
}

/**
 * Verify Web2 email + password credentials against the Blackbox principal store.
 *
 * This check stays after the March 2027 v1 removal. `web2.auth.v2.register`
 * still creates email and password accounts, and a social account can later
 * set a password with `web2.auth.v2.forgotPassword` and
 * `web2.auth.v2.resetPassword`. Social unlock uses `web2.auth.v2.verifySocial`.
 *
 * **Web2 only** (`chainId = -1`). This function is not available for Web3
 * wallet users. It validates credentials only — it does **not** create a
 * session or return session tokens.
 *
 * Use this when another system needs to confirm that a user entered the
 * correct email and password before proceeding (e.g. app unlock, key rotation).
 *
 * @param params - Verification parameters
 * @returns `{ valid: true, principalId }` on success
 * @throws {@link Web2AuthError} on invalid credentials (401/403/404)
 *
 * @example
 * ```typescript
 * // Web2 only — not for Web3 wallet users
 * const result = await web2.auth.verifyCredentials({
 *   email: 'user@example.com',
 *   password: 'securePassword123',
 *   blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
 * });
 * console.log('Principal ID:', result.principalId);
 * ```
 */
export async function verifyCredentials(
  params: VerifyCredentialsParams
): Promise<VerifyCredentialsResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/verify-credentials`;

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
    }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/verify-credentials');
  }

  const result = (await response.json()) as {
    valid: true;
    principalId: string;
  };

  return {
    valid: result.valid,
    principalId: result.principalId,
  };
}

// ============================================================================
// Account deletion (two-step, OTP-gated soft-delete)
// ============================================================================

/**
 * @deprecated web2.auth v1 will be removed in March 2027. Use web2.auth.v2.deleteAccount with a live session.
 * Step 1 of account deletion: request a deletion-confirmation OTP.
 *
 * Requires the account email, password, and the principalId issued at
 * registration. For anti-enumeration the Black Box always responds with a
 * generic success message; an OTP is only emailed when all details match a
 * verified, active account. Does not throw on "no such account".
 */
export async function requestAccountDeletion(
  params: RequestAccountDeletionParams
): Promise<{ message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/request-deletion`;

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      principalId: params.principalId,
    }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/request-deletion');
  }

  const result = (await response.json()) as { message: string };
  return { message: result.message };
}

/**
 * @deprecated web2.auth v1 will be removed in March 2027. Use web2.auth.v2.deleteAccount with a live session.
 * Step 2 of account deletion: confirm with the emailed OTP. On success the
 * account is soft-deleted (dormant): hidden from all APIs but retained for
 * legal disclosure. Re-registering later with the same email reactivates the
 * same principalId (old secrets return).
 */
export async function confirmAccountDeletion(
  params: ConfirmAccountDeletionParams
): Promise<ConfirmAccountDeletionResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/confirm-deletion`;

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email,
      otp: params.otp,
    }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/confirm-deletion');
  }

  const result = (await response.json()) as { success: true; message: string };
  return { success: result.success, message: result.message };
}

/**
 * @deprecated web2.auth v1 will be removed in March 2027. web2.auth.v2 has no retry. login, verifyEmail, and resetPassword return nodeRegistrationStatus.
 * Retry node registration for a principal whose initial registration
 * was partial or pending.
 *
 * @param params - Retry parameters
 * @returns Updated registration status
 */
export async function retryNodeRegistration(
  params: RetryNodeRegistrationParams
): Promise<RetryNodeRegistrationResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const url = `${normalizeUrl(params.blackboxUrl)}/web2/auth/retry-node-registration`;

  const response = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ principalId: params.principalId }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/retry-node-registration');
  }

  const result = (await response.json()) as {
    principalId: string;
    nodeRegistrationStatus: string;
    failedNodes: string[];
    message?: string;
  };

  return {
    principalId: result.principalId,
    nodeRegistrationStatus: result.nodeRegistrationStatus as RetryNodeRegistrationResult['nodeRegistrationStatus'],
    failedNodes: result.failedNodes ?? [],
    message: result.message,
  };
}

/**
 * @deprecated web2.auth v1 will be removed in March 2027. web2.auth.v2 has no status call. login, verifyEmail, and resetPassword return nodeRegistrationStatus.
 * Check node registration status for a principal.
 *
 * @param principalId - The principal UUID
 * @param blackboxUrl - Blackbox URL
 * @param options - Optional configuration
 * @returns Node registration status
 */
export async function nodeRegistrationStatus(
  principalId: string,
  blackboxUrl: string,
  options?: { fetch?: typeof fetch }
): Promise<NodeRegistrationStatusResult> {
  const fetchFn = withApplicationKey(options?.fetch ?? fetch);
  const url = `${normalizeUrl(blackboxUrl)}/web2/auth/node-registration-status?principalId=${encodeURIComponent(principalId)}`;

  const response = await fetchFn(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/auth/node-registration-status');
  }

  const result = (await response.json()) as {
    principalId: string;
    nodeRegistrationStatus: string;
    successNodes: string[];
    failedNodes: string[];
  };

  return {
    principalId: result.principalId,
    nodeRegistrationStatus: result.nodeRegistrationStatus as NodeRegistrationStatusResult['nodeRegistrationStatus'],
    successNodes: result.successNodes ?? [],
    failedNodes: result.failedNodes ?? [],
  };
}

export * as v2 from './authV2.js';
