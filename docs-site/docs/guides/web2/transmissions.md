---
sidebar_position: 4
title: Secret Transmissions
description: Schedule a Web2 secret ownership transfer at a block, on consent, or both.
---

# Web2 Secret Transmissions

A secret owner can schedule **one** automatic ownership transfer. A consentee can approve or withdraw that consent. `cifer-sdk` **0.6.0** signs those calls with the current Web2 session and reads the transmissions Blackbox already stores.

The SDK talks only to Blackbox. It does not confirm the change across nodes, release a failed attempt, execute the transfer, poll until execution, or send email.

There is no email confirmation. A live owner session is enough to set a transmission up. Cancel needs another live owner session. Approve and withdraw need that consentee’s live session.

## Prerequisites

- `cifer-sdk` 0.6.0 or later.
- A Blackbox that serves the Web2 transmission routes.
- An active [Web2 session](/docs/guides/web2/authentication).
- The recipient, and any consentee, must already be a principal. Look one up with `web2.principal.getByEmail()`.

## Protocols

| `protocol` | Runs when | Fields you pass |
| --- | --- | --- |
| `at_block` | The confirmed Base height reaches `blockNumber` | `recipientPrincipalId`, `blockNumber` |
| `on_consent` | At least `threshold` consentees have a confirmed approval | `recipientPrincipalId`, `consentees`, `threshold` |
| `on_consent_at_block` | Both of the above | `recipientPrincipalId`, `blockNumber`, `consentees`, `threshold` |

`consentees` is 1 to 15 distinct principal ids, in the order you pass them. `threshold` is an integer from 1 through that count. The owner cannot be the recipient or a consentee. `setupTransmission` sends the `blockNumber` you pass. Blackbox rejects a block that is not ahead of the confirmed Base height. Use `blockNumberAt` to derive that number from a unix time.

There is no update call. To change a pending transmission, cancel it and set it up again. `blockNumber` in the setup calls below is the value returned by `blockNumberAt`.

## Choose a block

`at_block` and `on_consent_at_block` take a future Base block. `web2.transmission.blockNumberAt()` turns a unix time in seconds into that block.

It calls Blackbox `GET /healthz` on every estimate. While chain 8453 reports `isWsLive`, the head is `chainStatus["8453"].lastKnownBlockNumber` and the clock is `serverTime` (milliseconds). The helper floors that clock to seconds, steps forward at 2 seconds per block, and rounds up, so the transmission is not due early.

```typescript
const blockNumber = await web2.transmission.blockNumberAt({
  unixTimestamp: Math.floor(Date.now() / 1000) + 3600,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```

Pass seconds, not `Date.now()`. Pass `blackboxUrl`. When `isWsLive` is false, the helper reads the head with `eth_blockNumber` and keeps `serverTime` as the clock. The default RPC URL is the Base `rpcUrl` in `configurations.chains`. Pass `rpcUrl` only to override that fallback. The helper uses the URL after `eth_chainId` returns 8453.

A time that is not after the Blackbox clock throws `Web2AuthError`. A failed `/healthz` throws `DiscoveryError`. A failed Base RPC throws `ConfigError`.

## Set one up

```typescript
import { web2 } from 'cifer-sdk';

const atBlock = await web2.transmission.setupTransmission({
  session,
  secretId: 42,
  protocol: 'at_block',
  recipientPrincipalId: 'recipient-uuid',
  blockNumber,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const onConsent = await web2.transmission.setupTransmission({
  session,
  secretId: 42,
  protocol: 'on_consent',
  recipientPrincipalId: 'recipient-uuid',
  consentees: ['consentee-a', 'consentee-b'],
  threshold: 1,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

if (!atBlock.success) {
  console.error(atBlock.error);
} else {
  console.log(atBlock.transmissionId, atBlock.outcome); // 'pending'
}
```

`web2.createClient()` stores the session and Blackbox URL:

```typescript
const client = web2.createClient({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  readClient: sdk.readClient,
});

const result = await client.setupTransmission({
  secretId: 42,
  protocol: 'on_consent_at_block',
  recipientPrincipalId: 'recipient-uuid',
  blockNumber,
  consentees: ['consentee-a'],
  threshold: 1,
});
```

Check `success` on every change. HTTP 200 with `success: false` is a finished failure. The SDK returns that body. It does not throw, and it does not retry. A `false` result is not pending, and the read routes will not list it.

`outcome: "pending"` means Blackbox accepted the change. It does not mean the nodes have finished confirming, and it does not mean the secret has moved. A later read shows `executed` or `cancelled`.

## Cancel, approve, withdraw

```typescript
await web2.transmission.cancelTransmission({
  session: ownerSession,
  secretId: 42,
  transmissionId: result.transmissionId,
  blackboxUrl,
});

await web2.transmission.approveTransmission({
  session: consenteeSession,
  secretId: 42,
  transmissionId: result.transmissionId,
  blackboxUrl,
});

await web2.transmission.withdrawTransmission({
  session: consenteeSession,
  secretId: 42,
  transmissionId: result.transmissionId,
  blackboxUrl,
});
```

Cancel returns `outcome: "cancelled"` when `success` is true. Approve and withdraw return `outcome: "pending"`.

## Request ids

Omit `requestId` and the SDK generates a lowercase UUIDv4. That same value is the body `requestId` and part of the signed string. Pass your own only when you need to read the stored result of that same body after a crash. The same id with a different action, secret, or payload is Blackbox’s `409` `Transmission request conflict`. The SDK does not turn a stored failure into a success.

## What the SDK signs

The change string is:

`-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_<action>_<payloadDigest>`

`action` is `setup`, `cancel`, `approve`, or `withdraw`. `payloadDigest` is lowercase hex SHA-256 of the compact payload string. The POST body is:

```json
{
  "requestId": "550e8400-e29b-41d4-a716-446655440000",
  "data": "-1_42_<sessionAddress>_<timestamp>_transmission_<requestId>_setup_<payloadDigest>",
  "signature": "<session-signature>",
  "payload": "{\"blockNumber\":40000000,\"protocol\":\"at_block\",\"recipientPrincipalId\":\"recipient-uuid\"}"
}
```

Key order is part of the signature. The SDK builds the object in this order and sends `payload` as that string:

| Protocol | Object key order |
| --- | --- |
| `at_block` | `blockNumber`, `protocol`, `recipientPrincipalId` |
| `on_consent` | `consentees`, `protocol`, `recipientPrincipalId`, `threshold` |
| `on_consent_at_block` | `blockNumber`, `consentees`, `protocol`, `recipientPrincipalId`, `threshold` |

Cancel, approve, and withdraw send a payload whose only key is `transmissionId`. The body has no `action` field. The path carries the action.

Reads use the same four-part session string as `web2.secret.listSecrets`:

`-1_<principalId>_<sessionAddress>_<timestamp>`

`data` and `signature` go on the query string, in that order.

## Reads

```typescript
const pending = await web2.transmission.listTransmissions({ session, blackboxUrl });
const one = await web2.transmission.getTransmission({ session, secretId: 42, blackboxUrl });
const history = await web2.transmission.listTransmissionHistory({
  session,
  secretId: 42,
  blackboxUrl,
});
const waitingOnMe = await web2.transmission.listConsentTransmissions({ session, blackboxUrl });
const namedAsRecipient = await web2.transmission.listIncomingTransmissions({ session, blackboxUrl });
const usage = await web2.transmission.getTransmissionUsage({ session, blackboxUrl });
```

| Function | Route | Result |
| --- | --- | --- |
| `listTransmissions` | `GET /web2/transmission` | `{ transmissions }` — pending transmissions this caller set up |
| `getTransmission` | `GET /web2/transmission?secretId=` | `{ transmission }` — that secret’s pending transmission, or `null` |
| `listTransmissionHistory` | `GET /web2/transmission?includeHistory=true` | Pending, executed, and cancelled. Optional `secretId` narrows it |
| `listConsentTransmissions` | `GET /web2/transmissions/consent` | Consent rows that name this caller. Each item includes `callerApproved` |
| `listIncomingTransmissions` | `GET /web2/transmissions/incoming` | Pending or executed rows that name this caller as recipient |
| `getTransmissionUsage` | `GET /web2/transmission/usage` | `enabled`, `limits`, `used`, `period_start`, `period_end` |

`includeHistory` is sent only as `true`. An empty `transmissions` array means none. `period_start` and `period_end` keep Blackbox’s names and are Unix milliseconds, or `null`.

Usage limits and protocol enablement are admin settings. The SDK only reads them. It does not cache them. A disabled protocol, or a used count already at the limit, refuses a new setup. A setup that is already pending still runs. Zero means new setups of that protocol are refused.

## While one is pending

A normal [transfer permit](/docs/guides/web2/permits) for that secret fails on Blackbox. `web2.permit.requestPermit()` is unchanged and surfaces that failure as `BlackboxError`. Delegate changes stay allowed.

## Errors

Local checks throw `Web2AuthError` before any request:

- `secretId` must be a positive safe integer. `0`, negatives, leading zeros, and values above `Number.MAX_SAFE_INTEGER` are rejected.
- `recipientPrincipalId` must match `/^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/` and must not be the owner.
- `blockNumber` must be a non-negative safe integer.
- `blockNumberAt` requires `unixTimestamp` as a unix time in seconds. Milliseconds and non-integers throw `Web2AuthError`. A time that is not after the Blackbox clock throws `Web2AuthError`.
- `consentees` must be 1 to 15 distinct principal ids, none equal to the owner.
- `threshold` must be an integer from 1 through the consentee count.
- `requestId`, when passed, must be a lowercase UUIDv4.
- `transmissionId` must be a non-empty string.

A response that is not OK throws `BlackboxError`. The message is the server `error`, otherwise `message`, otherwise `Transmission <action> failed with status <code>` or `Transmission read failed with status <code>`. These server messages stay as `BlackboxError.message`:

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

No password, session key, signature material, or plaintext is written to a log.

## Next steps

- [Permits](/docs/guides/web2/permits) — email-confirmed rotate, transfer, and delegate
- [Secret Management (Web2)](/docs/guides/web2/secret-management) — create secrets and set delegates
- [API: web2/transmission](/docs/api/cifer-sdk-API-Reference/namespaces/web2/namespaces/web2/transmission)
