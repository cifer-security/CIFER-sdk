/**
 * @module web2
 * @description Web2 namespace for the CIFER SDK
 *
 * Provides email-based registration, session management, secret/delegate/permit
 * operations, transmission setup and reads, and session-first blackbox wrappers.
 *
 * web2.auth v1 will be removed in March 2027. Use `web2.auth.v2`.
 *
 * @example
 * ```typescript
 * import { web2 } from 'cifer-sdk';
 *
 * const reg = await web2.auth.v2.register({
 *   email: 'user@example.com',
 *   password: 'securePassword123',
 *   blackboxUrl,
 * });
 *
 * const verified = await web2.auth.v2.verifyEmail({
 *   email: 'user@example.com',
 *   otp: '123456',
 *   blackboxUrl,
 * });
 *
 * const session = await web2.session.createManagedSession({
 *   principalId: verified.principalId,
 *   ed25519Signer: signerFromSeed(verified.privateKey),
 *   blackboxUrl,
 * });
 *
 * const secret = await web2.secret.createSecret({ session, blackboxUrl });
 *
 * const encrypted = await web2.blackbox.payload.encryptPayload({
 *   session,
 *   secretId: secret.secretId,
 *   plaintext: 'Hello Web2!',
 *   blackboxUrl,
 *   readClient,
 * });
 * ```
 *
 * @packageDocumentation
 */

export * as auth from './auth.js';
export * as session from './session.js';
export * as secret from './secret.js';
export * as delegate from './delegate.js';
export * as permit from './permit.js';
export * as transmission from './transmission.js';
export * as principal from './principal.js';
export * as blackbox from './blackbox/index.js';
export { createClient, type Web2Client, type Web2ClientConfig } from './client.js';