# Secret Transmissions Docs and 0.6.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Document the implemented Web2 secret-transmission client in the docs site and `skill.md`, and ship that surface as cifer-sdk **0.6.0**.

**Architecture:** The public API already lives in `src/web2/transmission.ts`, `src/web2/client.ts`, and `src/types/web2.ts`. This pass does not change that code. Hand-written guides and the agent skill describe the same functions, signing string, and HTTP 200 `success: false` rule. TypeDoc and `scripts/generate-llm-txt.js` regenerate the API reference and `llm.txt` from the package version plus the new prose. `CHANGELOG.md` stays the source of truth; `scripts/sync-changelog.js` copies it into the docs site.

**Tech Stack:** Markdown, Docusaurus sidebar, TypeDoc (`typedoc-plugin-markdown`), Node changelog/llm scripts, npm version.

## Global Constraints

- Package version becomes `0.6.0`. Today’s changelog date is `2026-11-28`.
- The bump is `0.5.6` → `0.6.0`. Existing public calls stay. The changelog records **Added**, not a breaking change.
- Document only the implemented user client: `web2.transmission.*` and the matching `web2.createClient()` methods.
- A change result with HTTP 200 and `success: false` is returned. Callers must read `success`. It is not thrown and not retried.
- Signed change string: `-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_<action>_<payloadDigest>`.
- Setup payload key order is part of the signature: `at_block` is `blockNumber`, `protocol`, `recipientPrincipalId`; `on_consent` is `consentees`, `protocol`, `recipientPrincipalId`, `threshold`; `on_consent_at_block` is `blockNumber`, `consentees`, `protocol`, `recipientPrincipalId`, `threshold`.
- `payload` is the compact JSON string, not a nested object. `requestId` is a lowercase UUIDv4, generated when omitted.
- Reads sign the four-part string `-1_<principalId>_<sessionAddress>_<timestamp>`. Query order is `data`, `signature`, then `includeHistory` only when true, then `secretId` when present.
- Do not document node routes, polling, email confirmation, admin limits, Web3 transmissions, or example-app changes.
- Do not edit `src/`, `tests/`, or `examples/`.
- Do not commit. The user did not ask for a commit.
- Work on the existing `secret-transmissions` branch. Do not switch branches.

## File structure

- Modify: `package.json`, `package-lock.json` — version `0.6.0` only.
- Modify: `CHANGELOG.md` — new `0.6.0` section. `docs-site/docs/changelog.md` is produced by the sync script.
- Create: `docs-site/docs/guides/web2/transmissions.md` — the task guide.
- Modify: `docs-site/sidebars.js` — list the guide after permits.
- Modify: `docs-site/docs/intro.md`, `docs-site/docs/getting-started/quick-start-web2.md`, `docs-site/docs/getting-started/concepts.md`, `docs-site/docs/guides/web2/secret-management.md`, `docs-site/docs/guides/web2/permits.md` — one link or one short section each.
- Modify: `skill.md` — version, capability, `web2.transmission` section, client method list, types.
- Modify: `scripts/generate-llm-txt.js` — the same facts in the plaintext generator.
- Regenerated, not hand-edited: `docs-site/static/llm.txt`, `docs-site/docs/api/**`.

---

### Task 1: Set the package version to 0.6.0

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`

**Interfaces:**
- Consumes: current version `0.5.6`
- Produces: `package.json` `"version": "0.6.0"` and the same value in `package-lock.json` for the root package. Later tasks read this version.

- [x] **Step 1: Bump the version without a git tag or commit**

Run from `CIFER-sdk`:

```bash
npm version 0.6.0 --no-git-tag-version
```

Expected: `v0.6.0` printed, and no new commit.

- [x] **Step 2: Confirm both files**

```bash
node -p "require('./package.json').version"
node -p "require('./package-lock.json').version"
```

Expected: both print `0.6.0`.

---

### Task 2: Write the 0.6.0 changelog and sync it

**Files:**
- Modify: `CHANGELOG.md`
- Modify (generated): `docs-site/docs/changelog.md`
- Test: `node scripts/sync-changelog.js`

**Interfaces:**
- Consumes: version `0.6.0` from Task 1
- Produces: a Keep a Changelog `## [0.6.0] - 2026-11-28` section above `## [0.5.6]`

- [x] **Step 1: Insert this section immediately after the Unreleased heading**

```markdown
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
```

Leave `## [Unreleased]` empty above it. Leave `## [0.5.6]` and every older section unchanged.

- [x] **Step 2: Sync the docs-site copy**

```bash
node scripts/sync-changelog.js
```

Expected: `Synced changelog → .../docs-site/docs/changelog.md`

- [x] **Step 3: Check the synced page**

```bash
rg -n "^## \[0.6.0\]" CHANGELOG.md docs-site/docs/changelog.md
```

Expected: one match in each file. The docs-site file still starts with the existing frontmatter (`sidebar_position: 6`).

---

### Task 3: Add the transmissions guide and link it

**Files:**
- Create: `docs-site/docs/guides/web2/transmissions.md`
- Modify: `docs-site/sidebars.js` (Web2 Guides `items`, after `guides/web2/permits`)
- Modify: `docs-site/docs/intro.md` (features table and Web2 next-step line)
- Modify: `docs-site/docs/getting-started/quick-start-web2.md` (Next Steps)
- Modify: `docs-site/docs/getting-started/concepts.md` (Web2 Mode, one paragraph, and Next Steps)
- Modify: `docs-site/docs/guides/web2/secret-management.md` (section after Permits)
- Modify: `docs-site/docs/guides/web2/permits.md` (Next steps link)

**Interfaces:**
- Consumes: the function names and payload key order in Global Constraints
- Produces: sidebar id `guides/web2/transmissions` and doc URL `/docs/guides/web2/transmissions`

- [x] **Step 1: Create `docs-site/docs/guides/web2/transmissions.md` with this file**

```markdown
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

`consentees` is 1 to 15 distinct principal ids, in the order you pass them. `threshold` is an integer from 1 through that count. The owner cannot be the recipient or a consentee. The SDK does not know the confirmed Base height, so a block that is not in the future is still sent. Blackbox rejects it.

There is no update call. To change a pending transmission, cancel it and set it up again.

## Set one up

```typescript
import { web2 } from 'cifer-sdk';

const atBlock = await web2.transmission.setupTransmission({
  session,
  secretId: 42,
  protocol: 'at_block',
  recipientPrincipalId: 'recipient-uuid',
  blockNumber: 40_000_000,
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
  blockNumber: 40_000_000,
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
```

- [x] **Step 2: Sidebar**

In `docs-site/sidebars.js`, inside the Web2 Guides `items` array, insert `'guides/web2/transmissions'` immediately after `'guides/web2/permits'`.

- [x] **Step 3: Cross-links**

`docs-site/docs/intro.md` features table, add this row after the Web2 Support row:

`| **Secret transmissions** | Schedule one Web2 ownership transfer at a block, on consent, or both |`

Change the Web2 Guides next-step line to:

`- [Web2 Guides](/docs/guides/web2) - Authentication, secrets, permits, transmissions, and encryption`

`docs-site/docs/getting-started/quick-start-web2.md` Next Steps, add after the secret-management line:

`- [Secret Transmissions (Web2)](/docs/guides/web2/transmissions) - Schedule one automatic ownership transfer`

`docs-site/docs/getting-started/concepts.md`, at the end of the Web2 Mode section (after the block-freshness paragraph that ends with the `Date.now()` comment), add:

```markdown
A Web2 owner can also schedule one automatic ownership transfer with [`web2.transmission`](/docs/guides/web2/transmissions). That call uses the live session. It does not send a confirmation email. Execution remains pending until a later read shows `executed` or `cancelled`.
```

And add the same Next Steps link used in the quick start.

`docs-site/docs/guides/web2/secret-management.md`, after the Permits section and before Error Handling, add:

```markdown
## Secret transmissions

Schedule one automatic ownership transfer for a secret: at a Base block, when enough consentees approve, or both. This uses the live session and does not send email. See [Secret Transmissions](/docs/guides/web2/transmissions).

While a transmission is pending, a transfer permit for that secret fails on Blackbox. Delegate changes stay allowed.
```

`docs-site/docs/guides/web2/permits.md` Next steps, add:

`- [Secret Transmissions](/docs/guides/web2/transmissions) — session-signed automatic ownership transfer`

- [x] **Step 4: Confirm the page is linked**

```bash
rg -n "guides/web2/transmissions" docs-site/sidebars.js docs-site/docs/intro.md docs-site/docs/getting-started/quick-start-web2.md docs-site/docs/getting-started/concepts.md docs-site/docs/guides/web2/secret-management.md docs-site/docs/guides/web2/permits.md
```

Expected: one match in each file.

---

### Task 4: Update skill.md

**Files:**
- Modify: `skill.md`

**Interfaces:**
- Consumes: the same function names and the 0.6.0 version
- Produces: a `### web2.transmission Namespace` section between `web2.permit` and `web2.principal`, plus client methods and types later tasks’ llm generator must match

- [x] **Step 1: Version and capability**

Replace the header version `v0.5.6` with `v0.6.0`.

Under Key Capabilities, after the Web2 Mode bullet, add:

`- **Secret transmissions**: Schedule one Web2 ownership transfer at a block, on consent, or both. The session signs; Blackbox coordinates the nodes.`

- [x] **Step 2: Insert this section after the `web2.permit` section and before `web2.principal`**

````markdown
### web2.transmission Namespace

Schedule one automatic ownership transfer of a Web2 secret. SDK 0.6.0+.

The session signs. Blackbox coordinates five nodes. The SDK does not confirm, release, execute, poll, or email. HTTP 200 with `success: false` is returned. Read `success`. Do not treat a false result as pending.

Signed change string:

`-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_<action>_<payloadDigest>`

`requestId` is a lowercase UUIDv4, generated when omitted. Reuse it only to read the stored result of that same body. `payload` is the compact JSON string that was hashed. Setup key order:

- `at_block`: `blockNumber`, `protocol`, `recipientPrincipalId`
- `on_consent`: `consentees`, `protocol`, `recipientPrincipalId`, `threshold`
- `on_consent_at_block`: `blockNumber`, `consentees`, `protocol`, `recipientPrincipalId`, `threshold`

```typescript
const result = await web2.transmission.setupTransmission({
  session,
  secretId: 42,
  protocol: 'at_block',
  recipientPrincipalId: 'recipient-uuid',
  blockNumber: 40_000_000,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

if (!result.success) {
  throw new Error(result.error ?? 'transmission setup failed');
}

await web2.transmission.cancelTransmission({
  session,
  secretId: 42,
  transmissionId: result.transmissionId,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

await web2.transmission.approveTransmission({
  session: consenteeSession,
  secretId: 42,
  transmissionId: result.transmissionId,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

await web2.transmission.withdrawTransmission({
  session: consenteeSession,
  secretId: 42,
  transmissionId: result.transmissionId,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const pending = await web2.transmission.listTransmissions({ session, blackboxUrl });
const one = await web2.transmission.getTransmission({ session, secretId: 42, blackboxUrl });
const history = await web2.transmission.listTransmissionHistory({ session, blackboxUrl });
const consent = await web2.transmission.listConsentTransmissions({ session, blackboxUrl });
const incoming = await web2.transmission.listIncomingTransmissions({ session, blackboxUrl });
const usage = await web2.transmission.getTransmissionUsage({ session, blackboxUrl });
```

`listTransmissions` is pending setups by this caller. `getTransmission` is `{ transmission: TransmissionView | null }`. History includes executed and cancelled and accepts an optional `secretId`. Consent rows include `callerApproved`. Incoming rows name this caller as recipient. Usage returns `period_start` and `period_end` unchanged.

`outcome: "pending"` means Blackbox accepted the change. A later read shows `executed` or `cancelled`. While a transmission is pending, a transfer permit for that secret fails on Blackbox. Delegate changes stay allowed.

Invalid `secretId`, recipient, consentees, threshold, `requestId`, or empty `transmissionId` throws `Web2AuthError` and does not call fetch. Non-OK HTTP throws `BlackboxError`.
````

- [x] **Step 3: Client method list**

In `### web2.createClient Factory`, extend the sentence that lists `Web2Client` methods. After `requestPermit()`, add:

`setupTransmission()`, `cancelTransmission()`, `approveTransmission()`, `withdrawTransmission()`, `listTransmissions()`, `getTransmission()`, `listTransmissionHistory()`, `listConsentTransmissions()`, `listIncomingTransmissions()`, `getTransmissionUsage()`,

- [x] **Step 4: Types**

In the Type Definitions code block, after `interface RequestPermitParams` and before `interface Web2Client`, add:

```typescript
type TransmissionProtocol = 'at_block' | 'on_consent' | 'on_consent_at_block';

interface TransmissionChangeResult {
  success: boolean;
  transmissionId: string;
  changeId: string;
  secretId: number;
  outcome?: 'pending' | 'cancelled'; // present when success is true
  error?: string;                    // present when success is false
}

interface TransmissionView {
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

interface TransmissionUsage {
  enabled: Record<TransmissionProtocol, boolean>;
  limits: Record<TransmissionProtocol, number>;
  used: Record<TransmissionProtocol, number>;
  period_start: number | null;
  period_end: number | null;
}
```

On `interface Web2Client`, after `requestPermit`, add:

```typescript
  setupTransmission(params): Promise<TransmissionChangeResult>;
  cancelTransmission(params): Promise<TransmissionChangeResult>;
  approveTransmission(params): Promise<TransmissionChangeResult>;
  withdrawTransmission(params): Promise<TransmissionChangeResult>;
  listTransmissions(params?): Promise<{ transmissions: TransmissionView[] }>;
  getTransmission(params): Promise<{ transmission: TransmissionView | null }>;
  listTransmissionHistory(params?): Promise<{ transmissions: TransmissionView[] }>;
  listConsentTransmissions(params?): Promise<{ transmissions: TransmissionView[] }>;
  listIncomingTransmissions(params?): Promise<{ transmissions: TransmissionView[] }>;
  getTransmissionUsage(params?): Promise<TransmissionUsage>;
```

- [x] **Step 5: Search**

```bash
rg -n "web2.transmission|v0.6.0|setupTransmission" skill.md
```

Expected: the header, the new section, and the client method list all match. No remaining `v0.5.6`.

---

### Task 5: Teach the llm.txt generator and regenerate published docs

**Files:**
- Modify: `scripts/generate-llm-txt.js`
- Regenerated: `docs-site/static/llm.txt`
- Regenerated: `docs-site/docs/api/**`

**Interfaces:**
- Consumes: Task 4’s names and Task 1’s version
- Produces: `llm.txt` Version `0.6.0` and a TypeDoc page for `web2/transmission`

- [x] **Step 1: Update the generator TOC**

In `generateHeader()`, under `7. WEB2 NAMESPACE REFERENCE`, insert `- web2.transmission` after `- web2.permit`. Renumber is not required in that bullet list.

- [x] **Step 2: Insert section `7.6 web2.transmission` in `generateWeb2Reference()`**

Place it after the `7.5 web2.permit` block and before `7.6 web2.principal`. Renumber the following headings in that function:

- `7.6 web2.principal` → `7.7 web2.principal`
- `7.7 web2.blackbox` → `7.8 web2.blackbox`
- `7.8 web2.createClient` → `7.9 web2.createClient`

Section text:

```text
7.6 web2.transmission

SDK 0.6.0+. Schedule one automatic Web2 ownership transfer.
The session signs. Blackbox coordinates the nodes. The SDK does not
confirm, release, execute, poll, or email.
HTTP 200 with success: false is returned. Read success. Do not throw it
away and do not retry it.

Signed change string:
  -1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_<action>_<payloadDigest>
requestId is a lowercase UUIDv4, generated when omitted.
Reuse it only to read the stored result of the same body.
payload is the compact JSON string that was hashed.

setupTransmission(params): Promise<TransmissionChangeResult>
  POST /web2/transmission/setup
  Shared: session, secretId, blackboxUrl, requestId?, fetch?
  at_block: recipientPrincipalId, blockNumber
    payload key order: blockNumber, protocol, recipientPrincipalId
  on_consent: recipientPrincipalId, consentees, threshold
    payload key order: consentees, protocol, recipientPrincipalId, threshold
  on_consent_at_block: recipientPrincipalId, blockNumber, consentees, threshold
    payload key order: blockNumber, consentees, protocol, recipientPrincipalId, threshold
  Returns success, transmissionId, changeId, secretId, outcome?, error?
  outcome "pending" means accepted, not executed.

cancelTransmission(params): Promise<TransmissionChangeResult>
  POST /web2/transmission/cancel
  Owner session. Payload key: transmissionId

approveTransmission(params): Promise<TransmissionChangeResult>
  POST /web2/transmission/approve
  Consentee session. Payload key: transmissionId

withdrawTransmission(params): Promise<TransmissionChangeResult>
  POST /web2/transmission/withdraw
  Consentee session. Payload key: transmissionId

listTransmissions(params): Promise<{ transmissions }>
  GET /web2/transmission
  Pending transmissions this caller set up.

getTransmission(params): Promise<{ transmission: TransmissionView | null }>
  GET /web2/transmission?secretId=
  Requires secretId.

listTransmissionHistory(params): Promise<{ transmissions }>
  GET /web2/transmission?includeHistory=true
  Optional secretId. includeHistory is sent only as true.

listConsentTransmissions(params): Promise<{ transmissions }>
  GET /web2/transmissions/consent
  Items include callerApproved.

listIncomingTransmissions(params): Promise<{ transmissions }>
  GET /web2/transmissions/incoming

getTransmissionUsage(params): Promise<TransmissionUsage>
  GET /web2/transmission/usage
  Returns enabled, limits, used, period_start, period_end.

Reads sign -1_<principalId>_<sessionAddress>_<timestamp>.
Query order: data, signature, includeHistory, secretId.
Invalid local input throws Web2AuthError and does not call fetch.
Non-OK HTTP throws BlackboxError.
While a transmission is pending, a transfer permit for that secret fails.
Delegate changes stay allowed.
createClient exposes the same ten methods and fills session, blackboxUrl, and fetch.
```

In the `Web2Client methods` list inside `7.9`, after `requestPermit()`, add the ten transmission methods.

- [x] **Step 3: Types in `generateTypeDefinitions()`**

After `type RequestPermitParams = ...` and before the closing template, add `TransmissionProtocol`, `TransmissionChangeResult`, `TransmissionView`, and `TransmissionUsage` with the same fields as Task 4.

- [x] **Step 4: Regenerate llm.txt and the API reference**

```bash
npm run docs:llm
npm run docs:typedoc
```

Expected: `docs:llm` writes `docs-site/static/llm.txt`. `docs:typedoc` exits 0 and writes `docs-site/docs/api/cifer-sdk-API-Reference/namespaces/web2/namespaces/web2/transmission.md`.

Do not hand-edit files under `docs-site/docs/api/`.

- [x] **Step 5: Confirm generated output**

```bash
rg -n "^Version: 0.6.0" docs-site/static/llm.txt
rg -n "7.6 web2.transmission" docs-site/static/llm.txt
rg -n "setupTransmission" docs-site/docs/api/cifer-sdk-API-Reference/namespaces/web2/namespaces/web2/transmission.md
rg -n "v0.6.0" docs-site/docs/api/index.md
```

Expected: each command matches. `rg -n "API Reference v0.5.6" docs-site/docs/api/index.md` matches nothing.

---

### Task 6: Review the published pages

**Files:**
- Read-only check of the files above

**Interfaces:**
- Consumes: Tasks 1–5
- Produces: a pass/fail note. No source changes unless a check fails.

- [x] **Step 1: Search for stale current-version banners**

```bash
rg -n "v0\\.5\\.6" skill.md docs-site/static/llm.txt docs-site/docs/api/index.md package.json
```

Expected: no matches. Historical changelog lines that mention `0.5.6` as a past release stay.

- [x] **Step 2: Search for the contract the guide must state**

```bash
rg -n "success: false" docs-site/docs/guides/web2/transmissions.md skill.md docs-site/static/llm.txt
rg -n "_transmission_" docs-site/docs/guides/web2/transmissions.md skill.md
```

Expected: the guide, skill, and llm.txt all say a false success is returned. The guide and skill both show the `_transmission_` signed string.

- [x] **Step 3: Do not run the SDK test suite**

Library behavior did not change. Do not commit.

## Self-review

- Spec coverage: setup, cancel, approve, withdraw, five reads, usage, createClient, signing string, payload key order, HTTP 200 `success: false`, local `Web2AuthError`, `BlackboxError` messages, pending-vs-executed, permit interaction, and the 0.6.0 changelog are each in a task.
- Out of scope stays out: examples, `src/`, node routes, polling, email, admin, Web3.
- Placeholder scan: every new prose block is written above. Generated API markdown is produced by TypeDoc, not left as TBD.
- Names match `src/web2/transmission.ts` exports: `setupTransmission`, `cancelTransmission`, `approveTransmission`, `withdrawTransmission`, `listTransmissions`, `getTransmission`, `listTransmissionHistory`, `listConsentTransmissions`, `listIncomingTransmissions`, `getTransmissionUsage`.
