# Secret Transmissions — SDK Design

> **Date:** 2026-11-27
> **Status:** Draft for implementation planning
> **Scope:** `CIFER-sdk` library code that calls the implemented Web2 transmission routes on CIFER-blackbox.
> **Source of truth:** The running Blackbox user routes in `CIFER-blackbox/app/src/web2/controller.ts` and `transmissionLifecycleService.ts`. The protocol those routes implement is [2026-11-23-secret-transmissions-design.md](../../../../CIFER-blackbox/docs/superpowers/specs/2026-11-23-secret-transmissions-design.md). Where this client contract and that design disagree, the implemented Blackbox handler wins.

## 1. What this adds

A Web2 owner can schedule one automatic ownership transfer of a secret. A consentee can approve or withdraw that consent. The SDK gives the current session a way to sign those calls and to read the transmissions Blackbox already stores.

Blackbox coordinates five nodes. The SDK talks only to Blackbox. It does not confirm, release, execute, poll, or email.

The call the user makes returns success or failure on that call: "user.call.returns.success.or.fail.on.the.api.call". A quorum miss is still HTTP 200 with `success: false`. The SDK returns that body. It does not throw it away, and it does not retry the call.

## 2. Approach

Three shapes were available.

1. **Recommended. A `web2.transmission` namespace beside `web2.permit`.** Stateless functions sign the eight-part transmission string, post the compact payload, and return Blackbox's JSON. `web2.createClient()` fills in the stored session, Blackbox URL, and fetch. This matches how transfer permits already work, and it leaves execution to the nodes.
2. A higher-level flow that waits until the transmission executes. That invents polling the protocol does not have. A consent transmission can sit pending with no expiry.
3. New actions on `web2.permit.requestPermit`. Transmissions are not email permits, they use a different path and a different marker (`transmission`, not `permit`), and a failed quorum is a returned result rather than an HTTP error.

This design uses option 1. Private helpers stay inside `src/web2/transmission.ts`. This pass does not extract a shared canonical-JSON module out of `permit.ts`.

## 3. Public surface

### 3.1 Namespace

`src/web2/index.ts` exports `transmission` next to `permit`. The package root already re-exports `web2`, so callers write:

```typescript
await web2.transmission.setupTransmission({ ... });
```

`src/index.ts` does not gain a second top-level namespace.

### 3.2 Changes

All four changes take a live `Web2Session`, a positive `secretId`, `blackboxUrl`, an optional lowercase UUIDv4 `requestId`, and an optional `fetch`.

| Function | Route | Payload keys, in this order |
|---|---|---|
| `setupTransmission` | `POST /web2/transmission/setup` | See protocols below |
| `cancelTransmission` | `POST /web2/transmission/cancel` | `transmissionId` |
| `approveTransmission` | `POST /web2/transmission/approve` | `transmissionId` |
| `withdrawTransmission` | `POST /web2/transmission/withdraw` | `transmissionId` |

`setupTransmission` is a discriminated union on `protocol`:

| `protocol` | Fields the SDK sends |
|---|---|
| `at_block` | `blockNumber`, `protocol`, `recipientPrincipalId` |
| `on_consent` | `consentees`, `protocol`, `recipientPrincipalId`, `threshold` |
| `on_consent_at_block` | `blockNumber`, `consentees`, `protocol`, `recipientPrincipalId`, `threshold` |

Key order is part of the signature. The SDK builds that object, takes `JSON.stringify` of it, and signs the SHA-256 hex of that exact string. The request body sends `payload` as that string, not as a nested object. Blackbox parses the string and hashes `JSON.stringify` of the parsed object. For these values the round-trip equals the string the SDK signed.

There is no update call. Changing a pending transmission is cancel, then setup again.

### 3.3 Reads

Reads use the same four-part session string as `web2.secret.listSecrets`:

`-1_<principalId>_<sessionAddress>_<timestamp>`

`data` and `signature` go on the query string. Blackbox accepts them there. The SDK uses `URLSearchParams` in this order: `data`, `signature`, then `includeHistory` when requested, then `secretId` when requested.

| Function | Route | Result |
|---|---|---|
| `listTransmissions` | `GET /web2/transmission` | `{ transmissions }` — every pending transmission the caller initiated. No pagination. An empty array means none. |
| `getTransmission` | `GET /web2/transmission?secretId=` | `{ transmission }` — that secret's pending transmission, or `null`. |
| `listTransmissionHistory` | `GET /web2/transmission?includeHistory=true` | `{ transmissions }` — the caller's pending, executed, and cancelled transmissions. Optional `secretId` narrows the same query. |
| `listConsentTransmissions` | `GET /web2/transmissions/consent` | `{ transmissions }`. Each item includes `callerApproved`. |
| `listIncomingTransmissions` | `GET /web2/transmissions/incoming` | `{ transmissions }` — pending or executed transmissions that name the caller as recipient. |
| `getTransmissionUsage` | `GET /web2/transmission/usage` | The usage object below. |

`includeHistory` is sent only as `true`. The SDK never sends `includeHistory=false`.

### 3.4 `createClient`

`Web2Client` grows one method per function above. Each method uses the stored session, `blackboxUrl`, and `fetch` unless the call overrides them. `requestId` is forwarded. A missing session throws the existing `Web2SessionError`. Rotate-style email calls do not exist for transmissions.

## 4. Types

Add these to `src/types/web2.ts` and mark them `@public`.

```typescript
export type TransmissionProtocol = 'at_block' | 'on_consent' | 'on_consent_at_block';

export interface TransmissionChangeResult {
  success: boolean;
  transmissionId: string;
  changeId: string;
  secretId: number;
  /** Present when success is true. `cancelled` for cancel, otherwise `pending`. */
  outcome?: 'pending' | 'cancelled';
  /** Present when success is false. */
  error?: string;
}

export interface TransmissionView {
  transmissionId: string;
  secretId: number;
  ownerPrincipalId: string;
  recipientPrincipalId: string;
  protocol: TransmissionProtocol;
  blockNumber: number | null;
  consentees: string[];
  threshold: number | null;
  action: string;
  state: string;
  outcome: 'pending' | 'executed' | 'cancelled' | null;
  acceptedAt: number | null;
  createdAt: number;
  callerApproved?: boolean;
}

export interface TransmissionListResult {
  transmissions: TransmissionView[];
}

export interface TransmissionLookupResult {
  transmission: TransmissionView | null;
}

export interface TransmissionUsage {
  enabled: Record<TransmissionProtocol, boolean>;
  limits: Record<TransmissionProtocol, number>;
  used: Record<TransmissionProtocol, number>;
  period_start: number | null;
  period_end: number | null;
}
```

`period_start` and `period_end` keep Blackbox's wire names.

Setup params share `session`, `secretId`, `requestId?`, `blackboxUrl`, and `fetch?`, and add the protocol fields from the table in section 3.2. `recipientPrincipalId` is required on every setup.

Cancel, approve, and withdraw share one params type: the common fields plus `transmissionId`.

Read params are `session`, `blackboxUrl`, and `fetch?`. `getTransmission` also requires `secretId`. `listTransmissionHistory` takes an optional `secretId`.

## 5. Signing and request body

The signed string for a change is:

`-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_<action>_<payloadDigest>`

- `secretId` is the canonical decimal form of a positive safe integer. Blackbox accepts only `/^[1-9]\d*$/` that also survives `Number()`. `0`, negatives, leading zeros, and values above `Number.MAX_SAFE_INTEGER` are rejected in the SDK before any request.
- `sessionAddress` is `await session.signer.getAddress()`, after `session.ensureValid()`.
- `timestamp` is `Date.now()`.
- `requestId` is a lowercase UUIDv4. The SDK generates one when the caller omits it. The same value is the body's `requestId` and part 6 of the signed string. An invalid `requestId` throws `Web2AuthError` and does not call fetch.
- `action` is `setup`, `cancel`, `approve`, or `withdraw`, matching the path.
- `payloadDigest` is lowercase hex SHA-256 of the compact payload string.

The POST body is:

```json
{
  "requestId": "<uuid>",
  "data": "<signed string>",
  "signature": "<hex signature>",
  "payload": "<compact JSON string>"
}
```

The body has no `action` field. The path carries the action.

A repeated `requestId` is how the caller reads the stored result of that same body. The same id with a different action, secret, or payload is Blackbox's `409` `Transmission request conflict`. The SDK does not rewrite a stored failure into a success.

## 6. Local checks

These run before `ensureValid` and before fetch. They throw `Web2AuthError`.

Setup:

- `recipientPrincipalId` matches `/^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/`.
- `recipientPrincipalId` is not `session.principalId`.
- `at_block` and `on_consent_at_block`: `blockNumber` is a non-negative safe integer. The SDK does not know the confirmed Base height, so a block that is not in the future still goes to Blackbox.
- `on_consent` and `on_consent_at_block`: `consentees` has 1 to 15 distinct principal ids, none equal to `session.principalId`, and `threshold` is an integer from 1 through that count.
- Consentee order is the caller's order. The SDK does not sort it.
- The payload contains only the keys in section 3.2.

Follow-up:

- `transmissionId` is a non-empty string. Blackbox generates it with `randomUUID()`. The SDK does not re-check that format, because the payload rule is "only `transmissionId`".

Reads do not add party checks. `getTransmission` and a history call that passes `secretId` use the same positive-secret rule as a change.

The SDK does not look up whether a principal exists. Blackbox does that.

## 7. HTTP results

`session.ensureValid()` runs after the local checks and before signing.

A response with `response.ok` is returned as the JSON body. That includes HTTP 200 `{ success: false, transmissionId, changeId, secretId, error }`. Callers must read `success`. A `false` result is not a pending transmission, and the read routes will not list it.

A response that is not ok throws `BlackboxError`. The message is the string `error`, otherwise `message`, otherwise `Transmission <action> failed with status <code>` or `Transmission read failed with status <code>`. `statusCode` and `endpoint` are set. The endpoint is the path without the query.

The SDK does not map these server messages onto new error classes. They arrive as `BlackboxError.message`:

- `previous attempt is still clearing`
- `a transmission change is already open`
- `a transmission is already pending`
- `executed`
- `This transmission protocol is disabled`
- `transmission limit reached`
- `Transmission was not stored by all five nodes`
- `Transmission cluster is not ready`
- `A transmission needs five nodes`
- `The recipient must be an existing principal other than the owner`
- `block number must be greater than the confirmed Base height`
- `consentees must be 1 to 15 principals`
- `consentees must be distinct`
- `The owner cannot be a consentee`
- `Every consentee must be an existing principal`
- `threshold must be an integer from 1 through the consentee count`
- `Only the secret owner can change a transmission`
- `Only the owner can cancel a transmission`
- `Only a consentee can approve or withdraw`
- `This transmission does not take consent`
- `approval is already confirmed`
- `no confirmed approval to withdraw`
- `Transmission not found`
- `Transmission request conflict`
- `Transmission request is already in progress`
- `recovery in progress`

No signature, payload, session token, or private key is written to a log.

## 8. What the caller is trusting

A live owner session is enough to set a transmission up. There is no email confirmation. Cancel needs another live owner session. Approve and withdraw need that consentee's live session. A dormant principal can be the recipient and cannot sign.

The SDK does not tell the caller that the nodes have finished confirming. `outcome: "pending"` means Blackbox accepted the change. Execution remains `pending` until a later read shows `executed` or `cancelled`.

While a transmission is pending, a normal transfer of that secret fails on Blackbox. `web2.permit.requestPermit` stays as it is and surfaces that failure through its existing `BlackboxError`. Delegate changes stay allowed. This pass does not change permit code.

Usage limits and protocol enablement are admin settings. The SDK only reads them from `getTransmissionUsage`. It does not call admin routes. A disabled protocol refuses a new setup. A setup that is already pending still runs. Zero means new setups of that protocol are refused. The SDK does not cache usage.

## 9. Files

| File | Change |
|---|---|
| `src/types/web2.ts` | Public transmission types |
| `src/web2/transmission.ts` | New module |
| `src/web2/index.ts` | Export the module |
| `src/web2/client.ts` | `Web2Client` methods |
| `tests/web2-transmission.test.ts` | Mocked-fetch tests |
| `etc/cifer-sdk.api.md` | Regenerated by API Extractor after the public types exist |

## 10. Tests

Vitest, with a mocked `fetch` and a mocked session signer. No live Blackbox and no network.

The tests cover:

- setup signs `-1_<secretId>_<address>_<timestamp>_transmission_<requestId>_setup_<digest>` and posts the compact payload string whose key order matches section 3.2
- `at_block` omits consentees and threshold; `on_consent` omits `blockNumber`
- omitted `requestId` is a lowercase UUIDv4 and is the same value in the body and the signature
- an invalid `requestId`, a zero `secretId`, a bad recipient, a duplicate consentee, 16 consentees, and a threshold of 0 throw `Web2AuthError` and do not call fetch
- HTTP 200 `success: false` is returned, not thrown
- HTTP 409 throws `BlackboxError` with that status and the server `error` string
- cancel signs action `cancel` and a payload whose only key is `transmissionId`; an empty `transmissionId` does not call fetch
- approve and withdraw use their own paths and the same payload shape
- `listTransmissions` GETs `/web2/transmission` with the four-part principal data string
- `getTransmission` returns `{ transmission: null }` and sends `secretId`
- history sends `includeHistory=true` and, when given, `secretId`
- consent and incoming hit their plural paths
- usage returns `period_start` and `period_end` unchanged
- `createClient` uses the stored session, strips a trailing slash on the Blackbox URL, and forwards `requestId`
- `ensureValid` runs before signing on a change and on a read

## 11. Out of scope

- `examples/`, including `examples/web2-integration`
- `docs-site/`
- `skill.md`, `operational-guide.md`, and the changelog
- admin protocol flags and admin limit routes
- node routes (`/web2/transmission/change`, `confirm`, `release`, `pending`)
- polling until execution, email, and a Web2 events client
- the public audit log
- Web3 secrets and `keyManagement`
- refactoring `permit.ts`, including its `createClient` path that currently drops `requestId`
- a package version bump

Those docs and the example app can follow in a later pass once this client is in the package.
