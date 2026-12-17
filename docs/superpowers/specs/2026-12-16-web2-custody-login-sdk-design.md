# Web2 custody login — SDK design

> **Date:** 2026-12-16
> **Status:** Approved for implementation planning
> **Scope:** `CIFER-sdk` client calls for the blackbox routes under `/web2/v2/auth/`.
> **Source of truth:** The handlers in `CIFER-blackbox/app/src/web2/v2AuthController.ts` and `CIFER-blackbox/app/src/web2/controller.ts`. The route contract is the summary agreed for this SDK update. Where that summary and the handler disagree, the handler wins.

## 1. What this adds

An existing verified password account can call v2 login with the same email and password. The blackbox creates a custody Ed25519 key if that account does not have one, registers it when the account is allowed to, and returns the private key. The SDK returns that key to the app. The app stores it. The app builds the `Ed25519Signer` it already passes to `web2.session.createManagedSession`.

New accounts, social sign-in, v2 email verification, v2 password reset, and session-signed account deletion use the same new namespace. Those calls are additive.

## 2. What stays

These functions keep their current URLs, request bodies, and return types:

- `web2.auth.register`, `verifyEmail`, `resendOtp`, `registerKey`, `forgotPassword`, `resetPassword`, `verifyCredentials`, `requestAccountDeletion`, `confirmAccountDeletion`, `retryNodeRegistration`, `getNodeRegistrationStatus`
- `web2.session.createManagedSession`, `useExistingSessionKey`, `getSessionStatus`
- Secret, delegate, permit, transmission, payload, file, and job calls

`createManagedSession` still receives an `Ed25519Signer` and still signs `POST /web2/session` with `cifer_session:<principalId>:<timestamp>:<sessionAddress>` and an optional `:<ttl>`. Encryption, decryption, and jobs still use the session wallet after that call. This change does not edit those files.

The SDK does not bundle an Ed25519 library. It does not grow a helper that turns the hex seed into a signer. The app wraps the returned seed in `Ed25519Signer`, as the type docs already show.

## 3. Old password account

`POST /web2/v2/auth/login` with `{ method: "password", email, password }` accepts an account that already verified its email and has a password. The handler in `login` does this:

1. Unknown email, wrong password, dormant account, or `hasPassword === 0`: `401` with `Invalid email or password`.
2. Unverified email: `403` with `Email not verified`.
3. Custody key already active: no node call. The response is the stored key. `nodeRegistrationStatus` is the retry row's status, or `complete` when that row is gone.
4. A custody key exists and the device public key column is null, or the device public key is set and device registration is `pending` or `failed`: return the key and do not register it. `nodeRegistrationStatus` is the device status, which may be `pending` or `failed`.
5. Otherwise, including a normal old account whose device registration is `complete` or `partial` and which has no custody row yet: create the key if needed, register that public key on the nodes beside the device key, and return the key. `nodeRegistrationStatus` is `complete` at 5 nodes, `partial` at 3 or 4, and `failed` at 0, 1, or 2. The private key is present in all three.

A second password login returns the same private key until a v2 reset replaces it.

A normal old app user who can already open sessions is case 5. The first v2 login registers the custody public key beside the device key. The node still accepts a session signature from either key. `createManagedSession` signed with the returned seed succeeds when the returned status is `complete` or `partial`.

When the returned status is `failed` or `pending`, the SDK still returns the private key. The app keeps it and calls login again later. It keeps using its existing device signer for sessions until a later login reports `complete` or `partial`. A session signed with a key the nodes do not have fails even when the device registration would have allowed a session.

The SDK does not call `POST /web2/auth/register-key` after this login. After case 5 the blackbox key is active, and `register-key` answers `409`.

## 4. Approach

One new namespace, `web2.auth.v2`, implemented in `src/web2/authV2.ts` and re-exported from `src/web2/auth.ts`. Old named exports in `auth.ts` stay. `web2.createClient()` stays session-scoped and does not gain these methods.

Three shapes were available.

1. **Recommended. A `v2` object on `web2.auth`.** Old functions stay on `/web2/auth/...`. New functions post to `/web2/v2/auth/...`. The app opts in by calling `web2.auth.v2.login`.
2. A mode flag on the SDK that retargets `register`, `verifyEmail`, and `resetPassword`. An upgrade would change those return values. v2 reset also returns `503` for a verified password account that has no custody row, which is every account that has never completed v2 verify or v2 login.
3. Overloading the old functions so they sometimes return a private key. Existing callers read `{ message }` or `{ emailVerified }` and would see a different result.

This design uses option 1.

## 5. Public surface

`publicKey` and `privateKey` are lowercase 64-character hex. The public key is the raw 32-byte point. The private key is the raw 32-byte seed. The SDK returns both to the caller. It does not write them to disk, `localStorage`, `indexedDB`, or a module variable. It does not log them. A malformed key throws `Web2AuthError` with the message `Custody key response is invalid` and the message does not contain the key material.

```typescript
interface CustodyKeyResult {
  principalId: string;
  publicKey: string;
  privateKey: string;
  nodeRegistrationStatus: 'complete' | 'partial' | 'failed' | 'pending';
}
```

Every call takes `blackboxUrl` and an optional `fetch`, and sends `Content-Type: application/json`. `withApplicationKey` wraps fetch, same as the current auth calls. A non-2xx response throws `Web2AuthError` whose message is the blackbox `error` string.

| Function | Route | Success | Returns |
|---|---|---|---|
| `v2.login` | `POST /web2/v2/auth/login` | `200` | `CustodyKeyResult` |
| `v2.register` | `POST /web2/v2/auth/register` | `201` or `200` | `{ principalId, message }` |
| `v2.resendOtp` | `POST /web2/v2/auth/resend-otp` | `200` | `{ message }` |
| `v2.verifyEmail` | `POST /web2/v2/auth/verify-email` | `200` | `CustodyKeyResult` |
| `v2.forgotPassword` | `POST /web2/v2/auth/forgot-password` | `200` | `{ message }` |
| `v2.resetPassword` | `POST /web2/v2/auth/reset-password` | `200` | `CustodyKeyResult` |
| `v2.deleteAccount` | `POST /web2/v2/auth/delete-account` | `200` | `{ success: true, message }` |

### 5.1 `v2.login`

Password body: `{ method: "password", email, password }`.

Social body: `{ method: "social", provider, token }` and `email` only when the caller passed it. `provider` is `google`, `facebook`, or `apple`.

The SDK checks `method` locally. A missing or other method throws `Web2AuthError` with `method must be password or social` and does not call the network. Password without a string email that contains `@` throws `Valid email is required`. Password that is not a non-empty string throws `password is required`. Social without one of the three providers throws `provider must be google, facebook, or apple`. Social without a non-empty string token throws `token is required`.

On `200`, the SDK returns the custody key for `complete`, `partial`, `failed`, and `pending`. It does not open a session and it does not call `register-key`.

### 5.2 Register, resend, and verify

`v2.register` sends `{ email, password }` and returns `{ principalId, message }`. It does not return a key. `201` and `200` are both success.

`v2.resendOtp` sends `{ email }` and returns `{ message }`.

`v2.verifyEmail` sends `{ email, otp }` and returns `CustodyKeyResult` on `200`, including when `nodeRegistrationStatus` is `failed`.

### 5.3 Forgot and reset

`v2.forgotPassword` sends `{ email }` and returns `{ message }`. It does not return a key.

`v2.resetPassword` sends `{ email, otp, newPassword }` and returns `CustodyKeyResult` on `200`. That `privateKey` is the replacement. The SDK does not remember the previous key. The app replaces the seed it stored. A `503` throws `Web2AuthError` and returns no key, so the app keeps the seed it already has. `web2.auth.resetPassword` stays on `POST /web2/auth/reset-password` and still returns `{ message }` only.

### 5.4 Delete

`v2.deleteAccount` takes a `Web2Session`. It calls `session.ensureValid()`, reads the address from `session.signer.getAddress()`, then signs this string with `session.signer` through the existing EIP-191 helper:

`-1_<principalId>_<sessionAddress>_<timestamp>`

That is the same data string `getSessionStatus` already signs. The body is `{ data, signature }`. The signature is the session wallet. The custody key is not a signer for this call. On `200` the SDK returns `{ success: true, message }`. It cannot erase the seed the app stored.

## 6. Errors

Local validation throws `Web2AuthError` before fetch. Blackbox `400`, `401`, `403`, `404`, `409`, `429`, and `503` bodies throw `Web2AuthError` with `error` as the message. The SDK does not add new error classes. `retryAfterSeconds` stays on the blackbox body and is not copied onto the error.

## 7. Testing

Unit tests mock `fetch`. They assert the URL, the JSON body, and the returned fields. They assert the thrown message for a non-2xx response and for a custody body whose key is not 64 lowercase hex characters. A source check asserts `authV2.ts` does not mention `localStorage`, `indexedDB`, `writeFile`, or `createWriteStream`.

One regression test calls the existing `register`, `verifyEmail`, and `resetPassword` and asserts they still post to `/web2/auth/register`, `/web2/auth/verify-email`, and `/web2/auth/reset-password`.

No test logs a private key. Fixtures use the hex string `ab` repeated to 64 characters and `cd` repeated to 64 characters.

## 8. Out of scope

No change to session creation, renewal, encryption, decryption, jobs, permits, or transmissions. No persistence adapter. No Ed25519 implementation inside the package. No docs-site rebuild and no package version bump. The changelog gains an Unreleased entry.
