# Web2 custody key ML-KEM unwrap — SDK design

> **Date:** 2026-12-16
> **Status:** Approved
> **Scope:** `CIFER-sdk` `web2.auth.v2.login`, `web2.auth.v2.verifyEmail`, and `web2.auth.v2.resetPassword`.
> **Source of truth for the wire:** `CIFER-blackbox/docs/superpowers/specs/2026-12-16-web2-custody-key-mlkem-design.md`. The unwrap uses `local.generateKeyPair` and `local.decryptPayload` from `CIFER-sdk/docs/superpowers/plans/2026-12-16-local-payload-helpers.md`.

## 1. Result the caller sees

`CustodyKeyResult` stays as it is. `privateKey` is the lowercase 64-character Ed25519 seed. `publicKey` is the lowercase 64-character Ed25519 point. `principalId` and `nodeRegistrationStatus` stay beside them.

`login`, `verifyEmail`, and `resetPassword` keep their parameter types. Callers do not pass an ML-KEM key and do not call `local.decryptPayload`. The SDK does not return an `Ed25519Signer`. The app stores the hex seed and builds that signer itself.

The SDK does not write the seed, the ML-KEM private key, or the wrap to disk, `localStorage`, `indexedDB`, or a module variable.

## 2. Request

After the checks these functions already make, and only when a request is about to be sent, the function calls `local.generateKeyPair()`. It adds `mlkemPublicKey` to the JSON body. That value is the base64 public key from the keypair (1184 raw bytes).

This applies to every network call of these three functions, including a call that later fails with `401` or `503`:

- `POST /web2/v2/auth/login` for `method: "password"` and `method: "social"`
- `POST /web2/v2/auth/verify-email`
- `POST /web2/v2/auth/reset-password`

A call that throws before `fetch` does not generate a keypair. Password login with an empty password, and social login with an unknown provider, stay in that group.

Each call generates a new keypair. The ML-KEM private key is used only to decrypt that response, then dropped.

`register`, `resendOtp`, `forgotPassword`, and `deleteAccount` do not send `mlkemPublicKey`.

## 3. Response

On `200`, `privateKey` in the JSON is an object with string fields `cifer` and `encryptedMessage`. Both are base64, the form `postQuantumEncrypt` returns. The function opens them with `local.decryptPayload`:

- `privateKey` is the base64 ML-KEM-768 private key from section 2
- `cifer` and `encryptedMessage` are the two response strings
- `inputFormat` is `'base64'`

The plaintext must match `^[0-9a-f]{64}$`. That string is `CustodyKeyResult.privateKey`.

The seed is returned for `nodeRegistrationStatus` of `complete`, `partial`, `failed`, and `pending`. These functions still do not open a session and still do not call `register-key`.

A `200` body whose `privateKey` is a string is invalid. The SDK does not return that string.

## 4. Errors

A non-2xx response throws `Web2AuthError` with the blackbox `error` string and does not decrypt. A reset `503` therefore returns no seed, and the app keeps the seed it already stored.

These `200` bodies throw `Web2AuthError` with the message `Custody key response is invalid`:

- `privateKey` is missing, not an object, or a string
- `cifer` or `encryptedMessage` is missing or not a string
- `local.decryptPayload` throws `DecryptionError`
- the decrypted plaintext is not 64 lowercase hex characters
- `principalId` is not a non-empty string, `publicKey` is not 64 lowercase hex characters, or `nodeRegistrationStatus` is not `complete`, `partial`, `failed`, or `pending`

That message does not contain the seed, the ML-KEM key, `cifer`, or `encryptedMessage`. The thrown message is that sentence alone.

Passwords, OTPs, provider tokens, the seed, the ML-KEM private key, and `mlkemPublicKey` are not logged.

## 5. Tests

Success tests mock `fetch`, read `mlkemPublicKey` from the request, wrap a known seed with `local.encryptPayload` and `outputFormat: 'base64'`, and return that object as `privateKey`. The assertion is that the function returns the known seed. Two logins in one test send different `mlkemPublicKey` values.

One test returns `{ cifer: 'aaaa', encryptedMessage: 'bbbb' }` and expects `Custody key response is invalid`. One test returns a string `privateKey`. One test wraps a plaintext that is not 64 lowercase hex. A `401` and a reset `503` include `mlkemPublicKey` on the request and throw `Web2AuthError` without a seed. Register, resend, forgot-password, and delete-account requests have no `mlkemPublicKey` property.

No test logs a private key.

## 6. Docs

`CustodyKeyResult`'s comment states that Blackbox wraps the seed and these three functions decrypt it before returning the hex seed. The Unreleased changelog says the same. The public field types do not change.

## 7. Out of scope

No change to `local.generateKeyPair`, `local.encryptPayload`, or `local.decryptPayload`. No change to `web2.auth` v1, sessions, encryption, jobs, permits, or transmissions. No Ed25519 dependency. No persistence adapter. No blackbox edit. No package version bump.
