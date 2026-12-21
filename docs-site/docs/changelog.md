---
sidebar_position: 6
title: Changelog
description: Version history and release notes for the CIFER SDK.
---

# Changelog

All notable changes to the CIFER SDK will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [Unreleased]

---

## [0.6.6] - 2026-12-21

### Added

- **`CustodyKeyResult.email`** — optional account email. Social login returns it when Blackbox includes it. `web2.auth.v2.login({ method: 'social', provider, token, blackboxUrl })` copies `email` onto the result. The field is omitted when the response has no email. Apple may omit email on a later login, so the app can store this value when the device does not already have it.
- **`web2.auth.v2.verifySocial()`** — Check a stored social provider token without signing in. `POST /web2/v2/auth/verify-social` with `{ provider, token }`. Success returns `{ valid: true, principalId }`. The call does not create a session and does not return a custody key. Invalid input or a rejected token throws `Web2AuthError`. Apps store `provider` and `token`, reuse the token while it is unexpired, and obtain a new provider token only after expiry. Blackbox only checks the token the app sends. Usual lifetimes: Google ID token about 1 hour, Apple identity token about 10 minutes, Facebook mobile access token often about 60 days. Password unlock stays on `web2.auth.verifyCredentials`. That check remains after the March 2027 v1 removal: `web2.auth.v2.register` still creates email and password accounts, and a social account can later set a password with `web2.auth.v2.forgotPassword` and `web2.auth.v2.resetPassword`.

### Notes

- **`web2.auth.verifyCredentials()`** stays after March 2027. Other `web2.auth` v1 functions are still scheduled for that removal.

---

## [0.6.5] - 2026-12-17

### Added

- **`local.generateKeyPair()`**, **`local.encryptPayload()`**, **`local.decryptPayload()`** — on-device ML-KEM-768 helpers. Import `{ local }` from `cifer-sdk`. The caller supplies the public or private key. These functions do not take `blackboxUrl`, `secretId`, `chainId`, or a session. `generateKeyPair` returns base64 keys (public key decodes to 1184 bytes, private key decodes to 2400 bytes). `encryptPayload` defaults to hex (`0x` plus lowercase hex). Pass `outputFormat: 'base64'` when the plaintext is the base64 form of a 32-byte data key. Guide: [Local Encryption](/docs/guides/local-encryption).
- **`web2.auth.v2`** — custody-key auth. `login`, `verifyEmail`, and `resetPassword` return `CustodyKeyResult`. `privateKey` is the lowercase 64-character Ed25519 seed. The caller stores that seed and passes an `Ed25519Signer` to `web2.session.createManagedSession`. The SDK does not store the seed and does not open the session.
  - `web2.auth.v2.login({ method: 'password', email, password, blackboxUrl })` — `POST /web2/v2/auth/login`.
  - `web2.auth.v2.login({ method: 'social', provider, token, email?, blackboxUrl })` — same route. `provider` is `'google'`, `'facebook'`, or `'apple'`. `email` is sent only when the caller provides it.
  - `web2.auth.v2.register({ email, password, blackboxUrl })` — `POST /web2/v2/auth/register`. Returns `{ principalId, message }`.
  - `web2.auth.v2.resendOtp({ email, blackboxUrl })` — `POST /web2/v2/auth/resend-otp`. Returns `{ message }`.
  - `web2.auth.v2.verifyEmail({ email, otp, blackboxUrl })` — `POST /web2/v2/auth/verify-email`. Returns `CustodyKeyResult`.
  - `web2.auth.v2.forgotPassword({ email, blackboxUrl })` — `POST /web2/v2/auth/forgot-password`. Returns `{ message }`.
  - `web2.auth.v2.resetPassword({ email, otp, newPassword, blackboxUrl })` — `POST /web2/v2/auth/reset-password`. Returns `CustodyKeyResult` for the replacement seed. Replace the stored signer with that seed.
  - `web2.auth.v2.deleteAccount({ session, blackboxUrl })` — `POST /web2/v2/auth/delete-account`. The live session signs the request. Returns `{ success: true, message }`.
- **`CustodyKeyResult`** — `{ principalId, publicKey, privateKey, nodeRegistrationStatus }`. `publicKey` and `privateKey` match `^[0-9a-f]{64}$`. `nodeRegistrationStatus` is `complete`, `partial`, `failed`, or `pending`.

### Deprecated

- **`web2.auth` v1** — `register`, `verifyEmail`, `registerKey`, `resendOtp`, `forgotPassword`, `resetPassword`, `verifyCredentials`, `requestAccountDeletion`, `confirmAccountDeletion`, `retryNodeRegistration`, and `nodeRegistrationStatus` stay callable. web2.auth v1 will be removed in March 2027. Use `web2.auth.v2`. v2 has no `registerKey`, `verifyCredentials`, `retryNodeRegistration`, or `nodeRegistrationStatus`. Account deletion is `web2.auth.v2.deleteAccount({ session, blackboxUrl })`.

### Notes

- `web2.session`, secrets, permits, transmissions, and the blackbox wrappers are unchanged.
- Callers of `web2.auth.v2` pass the fields listed above.

---

## [0.6.4] - 2026-12-07

### Added

- **`SecretOwnershipLimitError`** — `web2.secret.createSecret()` throws this when blackbox returns 403 because the principal already owns 30 secrets. Catch it with `isSecretOwnershipLimitError()`. Transfers and transmissions are not limited by this error.

---

## [0.6.2] - 2026-12-07

### Changed

- Package homepage is [https://cifer.network/](https://cifer.network/).

---

## [0.6.1] - 2026-12-04

### Added

- **`applicationKey` on `createCiferSdk` and `createCiferSdkSync`** — required. Pass your organization's public application key when you create the SDK instance. Later Blackbox calls send it as `x-application-key`. Omitting it, or passing a blank value, throws `ConfigError` with `applicationKey is required` before any Blackbox call. Guide: [Organizations](/docs/getting-started/organizations).
- **`web2.transmission.blockNumberAt()`** — turn a unix time in seconds into a future Base block for `at_block` and `on_consent_at_block`. Reads `serverTime` and chain 8453 `lastKnownBlockNumber` from Blackbox `GET /healthz`. Calls Base only when `isWsLive` is false, using the Base `rpcUrl` from `configurations.chains` unless the caller passes one. A caller RPC URL must report chain id 8453.

---

## [0.6.0] - 2026-11-28

### Added

- **`web2.transmission`** — session-signed Web2 secret transmissions. A live owner session can schedule one automatic ownership transfer. A consentee can approve or withdraw. The SDK signs and returns Blackbox’s JSON. It does not confirm, release, execute, poll, or send email.
  - `setupTransmission()` — `POST /web2/transmission/setup`. Protocols: `at_block`, `on_consent`, `on_consent_at_block`.
  - `cancelTransmission()` — `POST /web2/transmission/cancel`.
  - `approveTransmission()` — `POST /web2/transmission/approve`.
  - `withdrawTransmission()` — `POST /web2/transmission/withdraw`.
  - `listTransmissions()`, `getTransmission()`, `listTransmissionHistory()`, `listConsentTransmissions()`, `listIncomingTransmissions()`, `getTransmissionUsage()`.
- **`web2.createClient()`** — the same ten methods, using the stored session and Blackbox URL.
- **Transmission types** — `TransmissionProtocol`, `TransmissionChangeResult`, `TransmissionView`, `TransmissionUsage`, and the setup, follow-up, and read param types.

### Notes

- Existing Web2 and Web3 calls are unchanged. This is the first release that includes secret transmissions.
- Change calls sign `-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_<action>_<payloadDigest>`. `payload` is the compact JSON string that was hashed. Omit `requestId` to generate a lowercase UUIDv4; reuse it only to read the stored result of that same body.
- HTTP 200 with `success: false` is returned, not thrown. Read `success` before treating `outcome` as pending. Non-OK responses throw `BlackboxError`. Invalid local input throws `Web2AuthError` and does not call Blackbox.
- `outcome: "pending"` means Blackbox accepted the change. Execution stays pending until a later read shows `executed` or `cancelled`.
- While a transmission is pending, a normal transfer permit for that secret fails on Blackbox. Delegate changes stay allowed.
- Guide: [Web2 Secret Transmissions](/docs/guides/web2/transmissions).

---

## [0.5.6] - 2026-10-06

### Added

- **`web2.session.getSessionStatus()`** / **`web2.createClient().getSessionStatus()`** — `POST /web2/session/status`. Checks whether the session wallet is still active and returns `expiresAt` without listing secrets. An inactive session throws `BlackboxError`.

---

## [0.5.5] - 2026-08-12

### Added

- **`blackbox.publicKey.fetchSecretPublicKey()`** / **`web2.blackbox.publicKey.fetchSecretPublicKey()`** — unsigned `GET /secret-public-key/:chainId/:secretId` (no signer/session).

### Deprecated

- **`blackbox.publicKey.getSecretPublicKey()`** / **`web2.blackbox.publicKey.getSecretPublicKey()`** — prefer `fetchSecretPublicKey`. Signed POST remains available for compatibility.

---

## [0.5.4] - 2026-08-02 

### ⚠️ Breaking Changes

- **`web2.permit.requestPermit()` now always uses the V2 Blackbox permit create contract.**
  - Sends a lowercase UUIDv4 `requestId` on every call (auto-generated when omitted; optional `requestId` param for exact replay).
  - Transfer/delegate session `data` is now the **8-part** string:
    `-1_<secretId>_<sessionAddress>_<timestamp>_permit_<requestId>_<action>_<payloadDigest>`
    instead of the old 4-part `-1_<secretId>_<sessionAddress>_<timestamp>`.
  - `payload` is sent as the exact compact JSON string used to compute `payloadDigest = sha256(UTF-8(payload))` (lowercase hex).
  - Apps that manually built the old 4-part signed string or called `/web2/permit` without `requestId` must upgrade. Prefer `web2.permit.requestPermit()` rather than hand-rolling the Blackbox body.
  - Requires a Blackbox that understands V2 permit create (dual-accept Blackbox still works; legacy-only clients against V2-only Blackbox do not apply to this SDK release).

### Changed

- **`RequestRotatePermitParams` / `RequestTransferOrDelegatePermitParams`** — optional `requestId?: string` for client-owned idempotent retries.

### Documentation

- Added [Web2 Permits](/docs/guides/web2/permits) guide and updated API reference for the V2 payload.
- See Blackbox follow-up todo for later hard rejection of legacy 4-part clients: `CIFER-blackbox/docs/superpowers/todos/2026-08-02-deprecate-legacy-permit-auth.md`.
- **`DataConsumption.periodStart` / `periodEnd`** — Docs corrected: these are Unix timestamps in milliseconds (not ISO-8601). The TypeScript type remains `string`.

---

## [0.5.3] - 2026-07-24

### Added

- **`web2.auth.requestAccountDeletion()` / `web2.auth.confirmAccountDeletion()`** — OTP-gated account deletion flow.

---

## [0.5.2] - 2026-07-02

### Added

- **`web2.auth.verifyCredentials()`** — Verify a Web2 user's email and password against the Blackbox principal store. A successful request returns `{ valid: true, principalId }`; invalid credentials throw `Web2AuthError`.
- **Credential-verification types** — Added `VerifyCredentialsParams` and `VerifyCredentialsResult` to the public Web2 API.
- **Documentation and example** — Added credential-verification guidance and an interactive Web2 example covering successful and failed verification.

### Fixed

- **Mobile documentation menu** — Fixed the Docusaurus mobile navigation sidebar appearing behind page content by correcting its stacking order and limiting navbar backdrop blur to desktop layouts.

### Notes

- Credential verification is Web2-only (`chainId = -1`). It validates credentials without creating a session or returning session tokens; create a managed session separately when one is required.

---

## [0.5.1] - 2026-07-02

### Added

- **`DiscoveryResult.serverTime`** — The blackbox `GET /healthz` response now includes `serverTime` (Unix epoch ms), the blackbox server's own clock at the moment it handled the request. The SDK surfaces it as the optional `DiscoveryResult.serverTime` field. Clients can compare `Date.now()` against `serverTime` to detect a misconfigured or manipulated device clock before trusting device-side time-based logic (e.g. a time-lock countdown).

### Notes

- `serverTime` is **additive and non-breaking** — it is optional and absent on older blackbox deployments that predate the field. Existing consumers require no changes.

## [0.5.0] - 2026-06-16

This release removed IPFS from the CIFER ML-KEM public-key lifecycle. Blackbox is now the source of truth for public keys, while the existing contract ABI and Blackbox-to-node wire format remain compatible.

### Added

- **`blackbox.publicKey.getSecretPublicKey()`** — Fetch ML-KEM public keys from the blackbox `POST /secret-public-key` endpoint (Web3 and session-authenticated Web2 via `web2.blackbox.publicKey.getSecretPublicKey()`).
- **`ON_CHAIN_PUBLIC_KEY_PLACEHOLDER`** — Documents the on-chain `publicKeyCid` sentinel (`'cifer'`) used when blackbox stores keys locally instead of IPFS.

### Changed

- **Blackbox public-key storage** — Blackbox now persists generated ML-KEM public keys in its own storage and resolves them locally for encryption, decryption, and verification instead of uploading to or fetching from IPFS.
- **Blackbox-to-node synchronization** — Blackbox sends the base64 ML-KEM public key to CIFER nodes during shard save and secret synchronization. For backward compatibility, the payload and node storage field is still named `publicKeyCid`, but it now empty.
- **On-chain synchronization** — Contracts were not upgraded. New Web3 secrets store the fixed non-empty sentinel `'cifer'` in the on-chain `publicKeyCid` field, so existing readiness checks such as `isSecretReady()` continue to work.
- **Node storage and replication** — CIFER nodes store and replicate the base64 public key as opaque text in the legacy `publicKeyCid` field. Nodes do not contact IPFS and private-key shard handling is unchanged.
- **Discovery defaults** — Examples and discovery docs now reference `https://blackbox.cifersecurity.com:3010` and include Base (`8453`) among supported chains.
- **Documentation** — Regenerated API reference, guides, and `llm.txt` for the new public-key flow.

### Removed

- **Blackbox IPFS dependency** — Removed IPFS upload/fetch operations, IPFS retry stages, and the requirement for IPFS API configuration at Blackbox startup. Blackbox health discovery no longer advertises an IPFS gateway.

### Deprecated

- **`ipfsGatewayUrl`** in discovery configuration — Blackbox no longer exposes IPFS; use `blackbox.publicKey.getSecretPublicKey()` instead.

### Migration notes

- SDK-managed encryption and decryption flows continue to use Blackbox and require no application changes.
- Applications that treated `publicKeyCid` as a retrievable IPFS CID must switch to `blackbox.publicKey.getSecretPublicKey()` or `web2.blackbox.publicKey.getSecretPublicKey()`.
- The `publicKeyCid` name remains in contract types, events, node payloads, and stored records for compatibility. For new secrets, its value is context-dependent: `'cifer'` on-chain and the base64 ML-KEM public key between Blackbox and nodes.

## [0.4.0] - 2026-03-09

### ⚠️ Breaking Changes

- **`DataConsumption` type redesigned** — The `wallet` field has been removed. It is replaced by `userId`, `userType`, `planId`, `cycleType`, `periodStart`, and `periodEnd` to align with the updated blackbox `/jobs/dataConsumption` response which now supports both Web3 and Web2 users. The `encryption` and `decryption` objects now also include `requestLimit` and `rateLimit` fields (via the new `UsageStats` interface).

  **Migration:** Replace `usage.wallet` with `usage.userId`. For Web3 users `userId` contains the wallet address; for Web2 users it contains the principal ID. Check `usage.userType` (`'web3'` or `'web2'`) if you need to distinguish.

- **Runtime dependencies added** — The package previously had **zero** runtime dependencies. It now depends on `@noble/secp256k1` (^2.1.0) and `@noble/hashes` (^1.4.0) for the new `PrivateKeySignerAdapter`. Both are audited, tree-shakeable, and add ~8 KB minified+gzipped combined. Existing Web3-only consumers who use `Eip1193SignerAdapter` will still work without changes but will see these packages in their dependency tree.

### Added

#### New `web2` Namespace

Full Web2 (email + password) support for CIFER encryption, accessible via the new `web2` namespace and `cifer-sdk/web2` subpath export.

- **`web2.auth`** — Two-phase registration flow:
  - `register()` — Email + password registration (sends OTP)
  - `verifyEmail()` — Verify email with OTP code
  - `registerKey()` — Register Ed25519 public key and propagate to cluster nodes
  - `resendOtp()` — Resend verification OTP (60s cooldown)
  - `forgotPassword()` / `resetPassword()` — Password reset flow
  - `retryNodeRegistration()` — Retry failed node registrations
  - `nodeRegistrationStatus()` — Check node propagation status

- **`web2.session`** — Session management with two modes:
  - `createManagedSession()` — SDK manages session lifecycle: generates ephemeral EOA keypair, creates session via Ed25519 signature, auto-renews on expiry (with 60s skew)
  - `useExistingSessionKey()` — Wraps a pre-existing session private key (e.g. from a TEE web front); cannot renew

- **`web2.secret`** — Web2 secret operations:
  - `createSecret()` — Create a new secret (data string: `-1_0_<sessionAddress>_<timestamp>`)
  - `listSecrets()` — List all secrets for the principal (data string: `-1_<principalId>_<sessionAddress>_<timestamp>`)

- **`web2.delegate`** — Delegate management:
  - `setDelegate()` — Set or remove a delegate on a secret

- **`web2.permit`** — Permit requests:
  - `requestPermit()` — Request key rotation (email+password auth), ownership transfer, or delegation permits (session auth)

- **`web2.principal`** — Principal lookup:
  - `getByEmail()` — Look up a principal UUID by email address

- **`web2.blackbox`** — Session-first wrappers around existing `blackbox.*` functions:
  - `web2.blackbox.payload.encryptPayload()` / `decryptPayload()`
  - `web2.blackbox.files.encryptFile()` / `decryptFile()` / `decryptExistingFile()`
  - `web2.blackbox.jobs.download()` / `deleteJob()` / `list()` / `dataConsumption()`
  - Also re-exports `getStatus()` and `pollUntilComplete()` (no session required)

  All wrappers automatically set `chainId = -1`, use the session signer, and call `session.ensureValid()` before each request.

#### New `PrivateKeySignerAdapter`

- Implements `SignerAdapter` using a raw secp256k1 private key
- EIP-191 `personal_sign` compatible (same format the blackbox expects)
- `PrivateKeySignerAdapter.generate()` creates a fresh random keypair
- Exported from the main entry point: `import { PrivateKeySignerAdapter } from 'cifer-sdk'`

#### New `WEB2_CHAIN_ID` Constant

- `WEB2_CHAIN_ID = -1` — Sentinel value for Web2 mode
- `RpcReadClient.getBlockNumber(-1)` now returns `Date.now()` (millisecond timestamp) instead of making an RPC call — all existing `blackbox.*` functions work with `chainId = -1` without modification

#### New Error Types

- `Web2Error` (extends `CiferError`, code: `WEB2_ERROR`) — Base class for Web2 errors
- `Web2SessionError` (extends `Web2Error`) — Session expired, missing, or cannot be renewed
- `Web2AuthError` (extends `Web2Error`) — Registration, OTP, or password errors
- `isWeb2Error()` / `isWeb2SessionError()` — Type guard functions

#### New Web2 Types

All types exported from `cifer-sdk` and `cifer-sdk/web2`:

- `Ed25519Signer` — Callback interface for Ed25519 signing (bring-your-own library)
- `Web2Session` — Session object with `signer`, `principalId`, `renew()`, `ensureValid()`
- `RegisterParams` / `RegisterResult`, `VerifyEmailParams` / `VerifyEmailResult`, `RegisterKeyParams` / `RegisterKeyResult`
- `CreateManagedSessionParams`, `CreateSessionResult`, `UseExistingSessionKeyParams`
- `CreateWeb2SecretParams` / `CreateWeb2SecretResult`, `ListWeb2SecretsParams` / `ListWeb2SecretsResult`, `Web2SecretInfo`
- `SetWeb2DelegateParams` / `SetWeb2DelegateResult`
- `RequestPermitParams` / `RequestPermitResult`, `PermitAction`
- `PrincipalByEmailResult`
- `ResendOtpParams`, `ForgotPasswordParams`, `ResetPasswordParams`
- `RetryNodeRegistrationParams` / `RetryNodeRegistrationResult`, `NodeRegistrationStatusResult`

#### New Subpath Export

- `cifer-sdk/web2` — Direct import of the Web2 namespace for tree-shaking

### Unchanged

- All existing Web3 functionality (`keyManagement`, `blackbox`, `commitments`, `flows`) is completely unaffected
- `Eip1193SignerAdapter`, `RpcReadClient`, and all other existing adapters work exactly as before
- All existing tests continue to pass

---

## [0.3.1] — Previous release

_Baseline before Web2 support work began._
