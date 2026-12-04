# Web2 Transmissions Example — Design

> **Date:** 2026-11-28
> **Status:** Approved 2026-11-30. Implementation plan: `../plans/2026-11-30-web2-transmissions-example.md`.
> **Scope:** `CIFER-sdk/examples/web2-integration` only.
> **SDK:** `cifer-sdk` 0.6.0, already linked as `file:../../`. The page calls the public `web2.transmission` functions. It does not change the SDK.

## 1. What this adds

A home-catalog card and one demo page so a signed-in Web2 session can exercise every user transmission call: setup, cancel, approve, withdraw, the five reads, and usage.

The page follows `/permit`: one route, tabs on the left, `ConsoleLog` on the right, `session` and `blackboxUrl` from `useWeb2()`. Approve and withdraw use whoever is signed in. To act as a consentee, sign in as that consentee. The page does not keep a second session.

## 2. Decisions already made

1. The current session can call every function.
2. One page with four tabs: Setup, Act, Reads, Usage.

## 3. Files

| File | Change |
| --- | --- |
| `app/transmissions/page.tsx` | New client page |
| `app/page.tsx` | Home card immediately after Permit |
| `app/layout.tsx` | Mention transmissions in the metadata description |

No change to `lib/web2-context.tsx`, other pages, the SDK, the docs site, or `skill.md`.

## 4. Home card

Insert after the Permit entry in the `pages` array:

- **name:** Transmissions
- **href:** `/transmissions`
- **tag:** `web2.transmission`
- **icon:** `Send` from `lucide-react`
- **description:** Schedule one automatic ownership transfer with the current session. Cancel, approve, withdraw, and read transmissions and usage.
- **functions:** `setupTransmission`, `cancelTransmission`, `approveTransmission`, `withdrawTransmission`, `listTransmissions`, `getTransmission`, `listTransmissionHistory`, `listConsentTransmissions`, `listIncomingTransmissions`, `getTransmissionUsage`

The layout description adds “transmissions” to the existing list of demonstrated functions.

## 5. Page chrome

- `"use client"`.
- Back link to `/`, the same classes as Permit.
- Eyebrow `web2.transmission`. Title “Secret Transmissions”.
- Short lead: the signed-in session schedules one transfer, or approves and withdraws when that principal is a consentee. Blackbox coordinates the nodes. The page does not poll or send email.
- `grid lg:grid-cols-2`. Left: tab bar and the active card. Right: `<ConsoleLog logs={logs} />`.
- Tab bar matches Permit’s pill buttons: Setup, Act, Reads, Usage.
- Each card starts with a one-line explanation and a monospace snippet of the call it makes.
- Every button reads `sessionRef.current`. A missing session shows the yellow `AlertCircle` line “Session required” and disables the buttons.
- Inputs use the same zinc field classes as Permit. Secret id, block number, and threshold are `type="number"`. Principal ids are `font-mono` text.

## 6. Setup tab

State:

- `protocol`: `'at_block' | 'on_consent' | 'on_consent_at_block'`, default `'at_block'`
- `secretId`, `recipientPrincipalId`, `blockNumber`, `consentees`, `threshold`, `requestId`
- `result`, `error`, `loading`

Visible fields:

| Protocol | Fields |
| --- | --- |
| `at_block` | secret id, recipient principal id, block number, optional request id |
| `on_consent` | secret id, recipient principal id, consentees, threshold, optional request id |
| `on_consent_at_block` | secret id, recipient principal id, block number, consentees, threshold, optional request id |

`consentees` is one text field. The page splits on commas, trims each entry, drops empty entries, and keeps the caller’s order. It does not sort.

The button stays disabled until a session exists, secret id and recipient are non-empty, and every protocol-specific required field is usable: block number non-empty when that protocol shows it, threshold non-empty when that protocol shows it, and the parsed consentee list non-empty when that protocol shows it. A comma field that parses to an empty list keeps the button disabled. `requestId` is optional. A blank request id is omitted from the call so the SDK generates one.

The call is `web2.transmission.setupTransmission`. `secretId`, `blockNumber`, and `threshold` are passed with `Number(...)`. `consentees` is the parsed string array.

## 7. Act tab

State: `secretId`, `transmissionId`, `result`, `error`, `loading`, and which of the three buttons is loading.

Three buttons share those two inputs:

- Cancel → `web2.transmission.cancelTransmission`
- Approve → `web2.transmission.approveTransmission`
- Withdraw → `web2.transmission.withdrawTransmission`

Each passes `session`, `secretId: Number(secretId)`, `transmissionId`, and `blackboxUrl`. Buttons stay disabled until a session, a secret id, and a transmission id are present.

When Setup returns a body whose `transmissionId` is a non-empty string, the page copies that id into the Act transmission id and copies the Setup secret id into the Act secret id. This happens for both `success: true` and `success: false`, because a failure body still carries the id.

## 8. Reads tab

One result panel and one error line for the whole tab. The latest read replaces them.

| Button | Call | Extra input |
| --- | --- | --- |
| List pending | `listTransmissions` | none |
| Get one | `getTransmission` | secret id required |
| History | `listTransmissionHistory` | secret id optional; omit the property when the field is blank |
| Consent | `listConsentTransmissions` | none |
| Incoming | `listIncomingTransmissions` | none |

Get one stays disabled until a secret id is present. The other four need only a session.

## 9. Usage tab

One button calls `web2.transmission.getTransmissionUsage({ session, blackboxUrl })`. The result panel shows the JSON, including `enabled`, `limits`, `used`, `period_start`, and `period_end`.

## 10. Results and errors

A returned body is a result, including HTTP 200 `{ success: false, ... }`. The page stores it with `JSON.stringify(result, null, 2)` in the tab’s result panel and logs `result: <json>`. It does not put that body in the red error line, and it does not retry.

A thrown error uses `err instanceof Error ? err.message : String(err)`. That string is the red error line and a log line prefixed `ERROR: `. `Web2AuthError` and `BlackboxError` both arrive this way. The page does not branch on error class.

Logs also record the action name and the ids the user typed. They do not record the session object, signature, password, or private key.

Each handler clears that tab’s error and result at the start, sets `loading`, and clears `loading` in `finally`. Act tracks the active button so only that button shows the spinner.

## 11. What this page does not do

- No `web2.createClient()` demo.
- No second stored session.
- No polling until `executed`.
- No email confirmation step.
- No admin or node routes.
- No client-side replica of the SDK’s principal, threshold, or UUID checks. Invalid input is sent, and the SDK’s thrown message is shown.
- No change to the Permit page. A pending transmission still makes a transfer permit fail on Blackbox; that failure stays on `/permit`.

## 12. Verification

The example has no React page test harness. Do not add one for this demo.

After implementation:

1. `pnpm exec tsc --noEmit` in `examples/web2-integration`.
2. `pnpm exec eslint app/transmissions/page.tsx app/page.tsx app/layout.tsx`.
3. Open the running example. Confirm the home card links to `/transmissions`. With no session, every action button is disabled and the yellow session line is visible. With a session, confirm Setup shows and hides block number, consentees, and threshold as the protocol changes, and that a returned `transmissionId` fills the Act fields.

Live Blackbox success is not required for the typecheck and the empty-session render.
