# Web2 Transmissions Example Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add a `/transmissions` demo page so the signed-in Web2 session can call every `web2.transmission` function.

**Architecture:** One client page with Setup, Act, Reads, and Usage tabs. It calls the stateless `web2.transmission` functions with `sessionRef.current` and `blackboxUrl` from `useWeb2()`. HTTP 200 `success: false` stays in the result panel. Thrown errors use the red line. A returned `transmissionId` is copied into the Act fields.

**Tech Stack:** Next.js 15, React 19, the local `cifer-sdk` package, existing Permit page styles.

## Global Constraints

- Scope is `examples/web2-integration` only. Do not change the SDK, docs site, or `skill.md`.
- Do not add a React test harness.
- Do not call `web2.createClient()`, poll, send email, or store a second session.
- Do not replicate the SDK's principal, threshold, or UUID checks. Send the typed values and show the thrown message.
- Consentees are split on commas, trimmed, empty entries dropped, and left in typed order.
- A blank request id is omitted. History omits `secretId` when that field is blank.
- Copy `transmissionId` into Act for both `success: true` and `success: false` when the string is non-empty.
- Do not log the session, signature, password, or private key.
- Do not commit unless the user asks.

## File structure

- Create: `app/transmissions/page.tsx` — the demo.
- Modify: `app/page.tsx` — home card after Permit.
- Modify: `app/layout.tsx` — metadata description.

---

### Task 1: Home card and layout description

**Files:**
- Modify: `examples/web2-integration/app/page.tsx`
- Modify: `examples/web2-integration/app/layout.tsx`

**Interfaces:**
- Consumes: nothing
- Produces: a home link to `/transmissions` with tag `web2.transmission`

- [x] **Step 1: Add the card after Permit**

Import `Send` from `lucide-react`. Insert this object after the Permit entry:

```typescript
{
  name: "Transmissions",
  description:
    "Schedule one automatic ownership transfer with the current session. Cancel, approve, withdraw, and read transmissions and usage.",
  href: "/transmissions",
  icon: Send,
  tag: "web2.transmission",
  functions: [
    "setupTransmission",
    "cancelTransmission",
    "approveTransmission",
    "withdrawTransmission",
    "listTransmissions",
    "getTransmission",
    "listTransmissionHistory",
    "listConsentTransmissions",
    "listIncomingTransmissions",
    "getTransmissionUsage",
  ],
},
```

- [x] **Step 2: Update the layout description**

Change the metadata description to:

```typescript
"Example Next.js app demonstrating how to use the CIFER SDK Web2 functions: email registration, session management, secrets, delegates, permits, transmissions, and encryption/decryption.",
```

---

### Task 2: Transmissions page

**Files:**
- Create: `examples/web2-integration/app/transmissions/page.tsx`

**Interfaces:**
- Consumes: `useWeb2()` (`session`, `sessionRef`, `blackboxUrl`, `logs`, `log`) and `web2.transmission`
- Produces: the four-tab page described in `docs/superpowers/specs/2026-11-28-web2-transmissions-example-design.md`

- [x] **Step 1: Create the page**

Match Permit chrome: `page-bg`, back link, eyebrow, two-column grid, `ConsoleLog` on the right, yellow “Session required” line, zinc inputs, accent buttons.

Helpers in the same file:

```typescript
function parseConsentees(value: string): string[] {
  return value.split(",").map((part) => part.trim()).filter((part) => part.length > 0)
}

function thrownMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
```

Setup calls `setupTransmission` with a discriminated `protocol`. Pass `Number(...)` for secret id, block number, and threshold. Spread `{ requestId }` only when the trimmed field is non-empty. On a returned object with a non-empty `transmissionId`, set the Act transmission id and copy the Setup secret id string.

Act calls `cancelTransmission`, `approveTransmission`, or `withdrawTransmission`. Track the active action so only that button shows `Loader2`.

Reads call the five read functions. `getTransmission` requires a secret id. `listTransmissionHistory` adds `secretId` only when the field is non-empty.

Usage calls `getTransmissionUsage`.

Returned JSON, including `success: false`, goes to the result `<pre>` and `log(\`result: ${JSON.stringify(result)}\`)`. Thrown errors set the red line and `log(\`ERROR: ${message}\`)`.

- [x] **Step 2: Typecheck and lint**

Run from `examples/web2-integration`:

```bash
pnpm exec tsc --noEmit
pnpm exec eslint app/transmissions/page.tsx app/page.tsx app/layout.tsx
```

Expected: both exit 0.

- [x] **Step 3: Browser check**

Open the example. The home card links to `/transmissions`. With no session, action buttons are disabled and the yellow session line is visible. Changing protocol shows and hides block number, consentees, and threshold.

Live Blackbox success is not required.
