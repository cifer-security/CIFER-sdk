# Live Web2 Transmission Tests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Node script that registers five local Web2 accounts through `cifer-sdk` and runs the seven approved transmission cases against `http://localhost:3010`, including cluster execution.

**Architecture:** A pure OTP parser is unit-tested with no network. `scripts/live-transmissions.ts` imports the built `cifer-sdk` package, reads OTPs from `pm2 logs cifer-dev-blackbox`, and calls `web2.auth`, `web2.session`, `web2.secret`, and `web2.transmission`. The script stops on the first failure.

**Tech Stack:** `cifer-sdk` 0.6.0 (local `file:../../` build), TypeScript, `tsx`, Node test runner, PM2 process `cifer-dev-blackbox`.

## Global Constraints

- Spec: `CIFER-sdk/examples/web2-integration/docs/superpowers/specs/2026-11-30-live-transmission-tests-design.md`. Follow it when this plan and a live response disagree.
- Blackbox URL is `http://localhost:3010`. PM2 process name is `cifer-dev-blackbox`.
- `CIFER_TEST_ED25519_SEED` is a 64-character hex string supplied by the operator. Do not write that seed, the generated password, or any OTP into source, stdout, stderr, or the report.
- Do not change the SDK, Blackbox, `lib/web2-context.tsx`, or the transmissions page.
- Do not create a git commit.

---

### Task 1: OTP parser

**Files:**
- Create: `CIFER-sdk/examples/web2-integration/scripts/transmission-live-lib.ts`
- Create: `CIFER-sdk/examples/web2-integration/scripts/transmission-live-lib.test.ts`
- Modify: `CIFER-sdk/examples/web2-integration/package.json`
- Modify: `CIFER-sdk/examples/web2-integration/.gitignore`

**Interfaces:**
- Consumes: PM2 log text from `logInfo('Skipping email send in staging environment', { to, otp })`.
- Produces: `parseStagingOtp(log: string, email: string): string | null`. Returns the last 6-digit OTP whose `to` equals `email`, or `null`.

- [ ] **Step 1: Add the runner scripts, `tsx`, and the report ignore**

In `package.json`, add these two scripts beside `lint`:

```json
"live:transmissions": "tsx scripts/live-transmissions.ts",
"test:live-lib": "tsx --test scripts/transmission-live-lib.test.ts"
```

Add this dev dependency beside `typescript`:

```json
"tsx": "^4.20.6"
```

Append this line to `.gitignore`:

```text
scripts/live-transmissions-report.json
```

Install from `CIFER-sdk/examples/web2-integration`:

```bash
pnpm install
```

Expected: `tsx` is present in `devDependencies` and the install exits 0.

- [ ] **Step 2: Write the failing parser test**

Create `scripts/transmission-live-lib.test.ts`:

```typescript
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseStagingOtp } from './transmission-live-lib.ts'

const EMAIL = 'tx-owner-1@cifer.test'

describe('parseStagingOtp', () => {
  it('reads the Node inspect form and keeps the later code for that email', () => {
    const log = [
      "[INFO] [2026-11-30T12:00:00.000Z] Skipping email send in staging environment { to: 'tx-owner-1@cifer.test', otp: '111111' }",
      "[INFO] [2026-11-30T12:00:01.000Z] Skipping email send in staging environment { to: 'tx-recipient-1@cifer.test', otp: '222222' }",
      "[INFO] [2026-11-30T12:00:02.000Z] Skipping email send in staging environment { to: 'tx-owner-1@cifer.test', otp: '333333' }",
    ].join('\n')

    assert.equal(parseStagingOtp(log, EMAIL), '333333')
    assert.equal(parseStagingOtp(log, 'tx-recipient-1@cifer.test'), '222222')
  })

  it('reads a JSON staging line', () => {
    const log = '[INFO] Skipping email send in staging environment {"to":"tx-owner-1@cifer.test","otp":"444444"}'
    assert.equal(parseStagingOtp(log, EMAIL), '444444')
  })

  it('ignores a password-reset line and a missing email', () => {
    const log = "[INFO] Skipping password-reset email send in staging environment { to: 'tx-owner-1@cifer.test', otp: '555555' }"
    assert.equal(parseStagingOtp(log, EMAIL), null)
    assert.equal(parseStagingOtp('', EMAIL), null)
  })
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run from `CIFER-sdk/examples/web2-integration`:

```bash
pnpm test:live-lib
```

Expected: FAIL because `./transmission-live-lib.ts` cannot be found.

- [ ] **Step 4: Write the parser**

Create `scripts/transmission-live-lib.ts`:

```typescript
const STAGING_MARKER = 'Skipping email send in staging environment'

function field(window: string, key: string): string | null {
  const inspect = new RegExp(`${key}:\\s*['"]([^'"]+)['"]`).exec(window)
  if (inspect?.[1]) return inspect[1]
  const json = new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`).exec(window)
  return json?.[1] ?? null
}

/** Last 6-digit staging OTP addressed to `email`, or null. */
export function parseStagingOtp(log: string, email: string): string | null {
  let found: string | null = null
  let from = 0
  while (from < log.length) {
    const at = log.indexOf(STAGING_MARKER, from)
    if (at < 0) break
    const window = log.slice(at, at + 600)
    const to = field(window, 'to')
    const otp = field(window, 'otp')
    if (to === email && otp !== null && /^\d{6}$/.test(otp)) found = otp
    from = at + STAGING_MARKER.length
  }
  return found
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run from `CIFER-sdk/examples/web2-integration`:

```bash
pnpm test:live-lib
```

Expected: PASS, 3 tests.

---

### Task 2: Live transmission script

**Files:**
- Create: `CIFER-sdk/examples/web2-integration/scripts/live-transmissions.ts`
- Test: the seed guard in Step 2. The seven live cases run in Task 3.

**Interfaces:**
- Consumes: `parseStagingOtp(log, email)` from Task 1. `web2.auth.register`, `web2.auth.verifyEmail`, `web2.auth.registerKey`, `web2.auth.retryNodeRegistration`, `web2.session.createManagedSession`, `web2.secret.createSecret`, `web2.secret.listSecrets`, and `web2.transmission` (`setupTransmission`, `cancelTransmission`, `approveTransmission`, `withdrawTransmission`, `getTransmission`, `listTransmissions`, `listTransmissionHistory`, `listConsentTransmissions`, `listIncomingTransmissions`, `getTransmissionUsage`, `blockNumberAt`). `restoreEd25519Signer` from `lib/ed25519.ts`.
- Produces: process exit 0 after seven `[pass]` lines, or exit 1 on the first failure. Writes `scripts/live-transmissions-report.json`.

- [ ] **Step 1: Write the script**

Create `scripts/live-transmissions.ts` with the exact source below.

```typescript
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import {
  BlackboxError,
  web2,
  type TransmissionChangeResult,
  type TransmissionView,
  type Web2Session,
} from 'cifer-sdk'
import { restoreEd25519Signer, type StoredEd25519Signer } from '../lib/ed25519.ts'
import { parseStagingOtp } from './transmission-live-lib.ts'

const execFileAsync = promisify(execFile)
const BLACKBOX_URL = 'http://localhost:3010'
const PM2_NAME = 'cifer-dev-blackbox'
const POLL_MS = 5_000
const SETTLING = ['previous attempt is still clearing', 'a transmission change is already open']
const ROLES = ['owner', 'recipient', 'consentee-a', 'consentee-b', 'observer'] as const
const PROTOCOLS = ['at_block', 'on_consent', 'on_consent_at_block'] as const

type Role = (typeof ROLES)[number]

interface Account {
  role: Role
  email: string
  principalId: string
  session: Web2Session
}

interface CaseTrace {
  secretId?: number
  transmissionIds: string[]
}

interface CaseRecord {
  name: string
  secretId?: number
  transmissionIds?: string[]
  outcome: string
}

interface Report {
  blackboxUrl: string
  principals: Partial<Record<Role, string>>
  cases: CaseRecord[]
}

interface LiveContext {
  blackboxUrl: string
  accounts: Record<Role, Account>
  report: Report
}

class CaseFailure extends Error {}

const reportPath = join(dirname(fileURLToPath(import.meta.url)), 'live-transmissions-report.json')

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function writeReport(report: Report): Promise<void> {
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
}

function recordOf(name: string, outcome: string, trace: CaseTrace): CaseRecord {
  return {
    name,
    outcome,
    ...(trace.secretId !== undefined ? { secretId: trace.secretId } : {}),
    ...(trace.transmissionIds.length > 0 ? { transmissionIds: [...trace.transmissionIds] } : {}),
  }
}

function failureText(trace: CaseTrace, error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const details = [
    trace.secretId !== undefined ? `secretId=${trace.secretId}` : '',
    trace.transmissionIds.length > 0 ? `transmissionIds=${trace.transmissionIds.join(',')}` : '',
  ].filter(Boolean)
  return details.length > 0 ? `${message} (${details.join(' ')})` : message
}

async function runCase(ctx: LiveContext, name: string, body: (trace: CaseTrace) => Promise<string>): Promise<void> {
  const trace: CaseTrace = { transmissionIds: [] }
  try {
    const outcome = await body(trace)
    ctx.report.cases.push(recordOf(name, outcome, trace))
    console.log(`[pass] ${name}`)
    await writeReport(ctx.report)
  } catch (error) {
    ctx.report.cases.push(recordOf(name, 'failed', trace))
    console.error(`[fail] ${name}`)
    console.error(failureText(trace, error))
    await writeReport(ctx.report)
    process.exit(1)
  }
}

async function poll(timeoutMs: number, label: string, check: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + timeoutMs
  let last = 'condition was false'
  for (;;) {
    try {
      if (await check()) return
    } catch (error) {
      last = error instanceof Error ? error.message : String(error)
    }
    if (Date.now() + POLL_MS > deadline) break
    await sleep(POLL_MS)
  }
  throw new CaseFailure(`${label}: ${last}`)
}

function isSettling(error: unknown): boolean {
  return error instanceof BlackboxError && SETTLING.some(message => error.message.includes(message))
}

async function callUntilSettled<T>(label: string, run: () => Promise<T>): Promise<T> {
  const deadline = Date.now() + 60_000
  for (;;) {
    try {
      return await run()
    } catch (error) {
      if (!isSettling(error) || Date.now() >= deadline) throw error
      await sleep(POLL_MS)
    }
  }
}

async function expectReject(run: () => Promise<unknown>, message: string): Promise<void> {
  const deadline = Date.now() + 60_000
  for (;;) {
    try {
      const result = await run()
      throw new CaseFailure(`expected BlackboxError containing "${message}", got ${JSON.stringify(result)}`)
    } catch (error) {
      if (error instanceof CaseFailure) throw error
      if (error instanceof BlackboxError && error.message.includes(message)) return
      if (!isSettling(error) || Date.now() >= deadline) throw error
      await sleep(POLL_MS)
    }
  }
}

function acceptChange(trace: CaseTrace, result: TransmissionChangeResult, outcome: 'pending' | 'cancelled'): string {
  if (!result.success || result.outcome !== outcome || result.transmissionId.length === 0) {
    throw new CaseFailure(`expected ${outcome}, got ${JSON.stringify({
      success: result.success,
      outcome: result.outcome,
      error: result.error,
      transmissionId: result.transmissionId,
    })}`)
  }
  if (!trace.transmissionIds.includes(result.transmissionId)) trace.transmissionIds.push(result.transmissionId)
  return result.transmissionId
}

async function pm2Text(args: string[]): Promise<string> {
  const { stdout, stderr } = await execFileAsync('pm2', args, {
    timeout: 20_000,
    maxBuffer: 8 * 1024 * 1024,
    encoding: 'utf8',
  })
  return `${String(stdout)}\n${String(stderr)}`
}

async function preflight(blackboxUrl: string): Promise<void> {
  const health = await fetch(`${blackboxUrl}/healthz`)
  if (!health.ok) throw new CaseFailure(`GET /healthz returned ${health.status}`)
  await pm2Text(['describe', PM2_NAME])
}

async function waitForOtp(email: string): Promise<string> {
  const deadline = Date.now() + 60_000
  while (Date.now() <= deadline) {
    const otp = parseStagingOtp(await pm2Text(['logs', PM2_NAME, '--nostream', '--lines', '400']), email)
    if (otp) return otp
    await sleep(POLL_MS)
  }
  throw new CaseFailure(`OTP for ${email} did not appear in ${PM2_NAME} logs`)
}

async function waitUntilComplete(principalId: string, blackboxUrl: string): Promise<void> {
  const deadline = Date.now() + 120_000
  let status = 'pending'
  while (Date.now() <= deadline) {
    const result = await web2.auth.retryNodeRegistration({ principalId, blackboxUrl })
    status = result.nodeRegistrationStatus
    if (status === 'complete') return
    if (status === 'failed') throw new CaseFailure(`key registration failed for ${principalId}`)
    await sleep(POLL_MS)
  }
  throw new CaseFailure(`key registration stayed ${status} for ${principalId}`)
}

async function registerAccount(
  role: Role,
  signer: StoredEd25519Signer,
  password: string,
  stamp: number,
  blackboxUrl: string,
): Promise<Account> {
  const email = `tx-${role}-${stamp}@cifer.test`
  console.log(`[run] registering ${role}`)
  const registered = await web2.auth.register({ email, password, blackboxUrl })
  const otp = await waitForOtp(email)
  const verified = await web2.auth.verifyEmail({ email, otp, blackboxUrl })
  if (!verified.emailVerified) throw new CaseFailure(`email was not verified for ${role}`)
  const key = await web2.auth.registerKey({
    principalId: registered.principalId,
    password,
    ed25519Signer: signer,
    blackboxUrl,
  })
  if (key.nodeRegistrationStatus !== 'complete') await waitUntilComplete(registered.principalId, blackboxUrl)
  const session = await web2.session.createManagedSession({
    principalId: registered.principalId,
    ed25519Signer: signer,
    blackboxUrl,
  })
  return { role, email, principalId: registered.principalId, session }
}

async function createReadySecret(ctx: LiveContext, trace: CaseTrace): Promise<number> {
  const created = await web2.secret.createSecret({
    session: ctx.accounts.owner.session,
    blackboxUrl: ctx.blackboxUrl,
  })
  if (!created.success || !Number.isSafeInteger(created.secretId) || created.secretId <= 0) {
    throw new CaseFailure(`createSecret failed: ${JSON.stringify({ success: created.success, secretId: created.secretId, status: created.status })}`)
  }
  await poll(90_000, `secret ${created.secretId} synced`, async () => {
    const list = await web2.secret.listSecrets({
      session: ctx.accounts.owner.session,
      blackboxUrl: ctx.blackboxUrl,
    })
    if (list.success !== true) return false
    const row = list.secrets.find(item => item.secretId === created.secretId)
    return row?.isSyncing === 0 && row.ownerPrincipalId === ctx.accounts.owner.principalId
  })
  trace.secretId = created.secretId
  return created.secretId
}

async function blockAt(ctx: LiveContext, secondsAhead: number): Promise<number> {
  return web2.transmission.blockNumberAt({
    unixTimestamp: Math.floor(Date.now() / 1000) + secondsAhead,
    blackboxUrl: ctx.blackboxUrl,
  })
}

function setupAtBlock(ctx: LiveContext, secretId: number, blockNumber: number): Promise<TransmissionChangeResult> {
  return web2.transmission.setupTransmission({
    session: ctx.accounts.owner.session,
    secretId,
    protocol: 'at_block',
    recipientPrincipalId: ctx.accounts.recipient.principalId,
    blockNumber,
    blackboxUrl: ctx.blackboxUrl,
  })
}

function setupConsent(
  ctx: LiveContext,
  secretId: number,
  consentees: string[],
  threshold: number,
): Promise<TransmissionChangeResult> {
  return web2.transmission.setupTransmission({
    session: ctx.accounts.owner.session,
    secretId,
    protocol: 'on_consent',
    recipientPrincipalId: ctx.accounts.recipient.principalId,
    consentees,
    threshold,
    blackboxUrl: ctx.blackboxUrl,
  })
}

function setupConsentAtBlock(
  ctx: LiveContext,
  secretId: number,
  blockNumber: number,
): Promise<TransmissionChangeResult> {
  return web2.transmission.setupTransmission({
    session: ctx.accounts.owner.session,
    secretId,
    protocol: 'on_consent_at_block',
    recipientPrincipalId: ctx.accounts.recipient.principalId,
    blockNumber,
    consentees: [ctx.accounts['consentee-a'].principalId],
    threshold: 1,
    blackboxUrl: ctx.blackboxUrl,
  })
}

function approve(ctx: LiveContext, session: Web2Session, secretId: number, transmissionId: string): Promise<TransmissionChangeResult> {
  return web2.transmission.approveTransmission({
    session,
    secretId,
    transmissionId,
    blackboxUrl: ctx.blackboxUrl,
  })
}

function withdraw(ctx: LiveContext, secretId: number, transmissionId: string): Promise<TransmissionChangeResult> {
  return web2.transmission.withdrawTransmission({
    session: ctx.accounts['consentee-a'].session,
    secretId,
    transmissionId,
    blackboxUrl: ctx.blackboxUrl,
  })
}

function cancel(ctx: LiveContext, secretId: number, transmissionId: string): Promise<TransmissionChangeResult> {
  return web2.transmission.cancelTransmission({
    session: ctx.accounts.owner.session,
    secretId,
    transmissionId,
    blackboxUrl: ctx.blackboxUrl,
  })
}

function hasRow(rows: TransmissionView[], transmissionId: string): boolean {
  return rows.some(row => row.transmissionId === transmissionId)
}

async function waitVisible(ctx: LiveContext, secretId: number, transmissionId: string): Promise<void> {
  await poll(60_000, `visible ${transmissionId}`, async () => {
    const lookup = await web2.transmission.getTransmission({
      session: ctx.accounts.owner.session,
      secretId,
      blackboxUrl: ctx.blackboxUrl,
    })
    const mine = await web2.transmission.listTransmissions({
      session: ctx.accounts.owner.session,
      blackboxUrl: ctx.blackboxUrl,
    })
    const incoming = await web2.transmission.listIncomingTransmissions({
      session: ctx.accounts.recipient.session,
      blackboxUrl: ctx.blackboxUrl,
    })
    return lookup.transmission?.transmissionId === transmissionId
      && hasRow(mine.transmissions, transmissionId)
      && hasRow(incoming.transmissions, transmissionId)
  })
}

async function waitPending(ctx: LiveContext, secretId: number, transmissionId: string, timeoutMs: number): Promise<void> {
  await poll(timeoutMs, `pending ${transmissionId}`, async () => {
    const lookup = await web2.transmission.getTransmission({
      session: ctx.accounts.owner.session,
      secretId,
      blackboxUrl: ctx.blackboxUrl,
    })
    return lookup.transmission?.transmissionId === transmissionId && lookup.transmission.outcome === 'pending'
  })
}

async function waitHistory(
  ctx: LiveContext,
  secretId: number,
  transmissionId: string,
  outcome: 'cancelled' | 'executed',
  timeoutMs: number,
): Promise<void> {
  await poll(timeoutMs, `history ${outcome} ${transmissionId}`, async () => {
    const history = await web2.transmission.listTransmissionHistory({
      session: ctx.accounts.owner.session,
      secretId,
      blackboxUrl: ctx.blackboxUrl,
    })
    return history.transmissions.some(row => row.transmissionId === transmissionId && row.outcome === outcome)
  })
}

async function waitCallerApproved(ctx: LiveContext, transmissionId: string, approved: boolean): Promise<void> {
  await poll(60_000, `callerApproved ${String(approved)} ${transmissionId}`, async () => {
    const list = await web2.transmission.listConsentTransmissions({
      session: ctx.accounts['consentee-a'].session,
      blackboxUrl: ctx.blackboxUrl,
    })
    const row = list.transmissions.find(item => item.transmissionId === transmissionId)
    return row?.outcome === 'pending' && row.callerApproved === approved
  })
}

async function assertHeldByOwner(ctx: LiveContext, secretId: number): Promise<void> {
  const ownerList = await web2.secret.listSecrets({
    session: ctx.accounts.owner.session,
    blackboxUrl: ctx.blackboxUrl,
  })
  const ownerRow = ownerList.secrets.find(row => row.secretId === secretId)
  if (ownerList.success !== true || !ownerRow || ownerRow.ownerPrincipalId !== ctx.accounts.owner.principalId) {
    throw new CaseFailure(`secret ${secretId} is not held by the owner`)
  }
  const recipientList = await web2.secret.listSecrets({
    session: ctx.accounts.recipient.session,
    blackboxUrl: ctx.blackboxUrl,
  })
  if (recipientList.secrets.some(row => row.secretId === secretId)) {
    throw new CaseFailure(`secret ${secretId} is already listed for the recipient`)
  }
}

async function transferred(ctx: LiveContext, secretId: number, transmissionId: string): Promise<boolean> {
  const history = await web2.transmission.listTransmissionHistory({
    session: ctx.accounts.owner.session,
    secretId,
    blackboxUrl: ctx.blackboxUrl,
  })
  if (!history.transmissions.some(row => row.transmissionId === transmissionId && row.outcome === 'executed')) return false
  const recipientList = await web2.secret.listSecrets({
    session: ctx.accounts.recipient.session,
    blackboxUrl: ctx.blackboxUrl,
  })
  const held = recipientList.secrets.find(row => row.secretId === secretId)
  if (recipientList.success !== true || !held || held.ownerPrincipalId !== ctx.accounts.recipient.principalId) return false
  const ownerList = await web2.secret.listSecrets({
    session: ctx.accounts.owner.session,
    blackboxUrl: ctx.blackboxUrl,
  })
  return ownerList.success === true && !ownerList.secrets.some(row => row.secretId === secretId)
}

async function caseUsage(ctx: LiveContext): Promise<string> {
  const usage = await web2.transmission.getTransmissionUsage({
    session: ctx.accounts.owner.session,
    blackboxUrl: ctx.blackboxUrl,
  })
  for (const protocol of PROTOCOLS) {
    const used = usage.used[protocol]
    const limit = usage.limits[protocol]
    if (usage.enabled[protocol] !== true || !Number.isFinite(used) || !Number.isFinite(limit) || used >= limit) {
      throw new CaseFailure(`${protocol} is not available (enabled=${String(usage.enabled[protocol])}, used=${String(used)}, limit=${String(limit)})`)
    }
  }
  return 'enabled'
}

async function caseAtBlockCancel(ctx: LiveContext, trace: CaseTrace): Promise<string> {
  const secretId = await createReadySecret(ctx, trace)
  const setup = await setupAtBlock(ctx, secretId, await blockAt(ctx, 3600))
  const transmissionId = acceptChange(trace, setup, 'pending')
  await waitVisible(ctx, secretId, transmissionId)
  await expectReject(() => setupAtBlock(ctx, secretId, await blockAt(ctx, 3600)), 'a transmission is already pending')
  await expectReject(
    () => approve(ctx, ctx.accounts.observer.session, secretId, transmissionId),
    'This transmission does not take consent',
  )
  acceptChange(trace, await callUntilSettled(`cancel ${transmissionId}`, () => cancel(ctx, secretId, transmissionId)), 'cancelled')
  await waitHistory(ctx, secretId, transmissionId, 'cancelled', 60_000)
  await assertHeldByOwner(ctx, secretId)
  const again = await callUntilSettled(`setup ${secretId}`, () => setupAtBlock(ctx, secretId, await blockAt(ctx, 3600)))
  const secondId = acceptChange(trace, again, 'pending')
  acceptChange(trace, await callUntilSettled(`cancel ${secondId}`, () => cancel(ctx, secretId, secondId)), 'cancelled')
  return 'cancelled-and-reset'
}

async function caseWithdraw(ctx: LiveContext, trace: CaseTrace): Promise<string> {
  const secretId = await createReadySecret(ctx, trace)
  const consentees = [ctx.accounts['consentee-a'].principalId, ctx.accounts['consentee-b'].principalId]
  const transmissionId = acceptChange(trace, await setupConsent(ctx, secretId, consentees, 2), 'pending')
  await waitPending(ctx, secretId, transmissionId, 60_000)
  acceptChange(
    trace,
    await callUntilSettled(`approve ${transmissionId}`, () => approve(ctx, ctx.accounts['consentee-a'].session, secretId, transmissionId)),
    'pending',
  )
  await waitCallerApproved(ctx, transmissionId, true)
  acceptChange(trace, await callUntilSettled(`withdraw ${transmissionId}`, () => withdraw(ctx, secretId, transmissionId)), 'pending')
  await waitCallerApproved(ctx, transmissionId, false)
  await assertHeldByOwner(ctx, secretId)
  acceptChange(trace, await callUntilSettled(`cancel ${transmissionId}`, () => cancel(ctx, secretId, transmissionId)), 'cancelled')
  return 'withdrawn-then-cancelled'
}

async function casePartialCancel(ctx: LiveContext, trace: CaseTrace): Promise<string> {
  const secretId = await createReadySecret(ctx, trace)
  const consentees = [ctx.accounts['consentee-a'].principalId, ctx.accounts['consentee-b'].principalId]
  const transmissionId = acceptChange(trace, await setupConsent(ctx, secretId, consentees, 2), 'pending')
  await waitPending(ctx, secretId, transmissionId, 60_000)
  await expectReject(
    () => approve(ctx, ctx.accounts.observer.session, secretId, transmissionId),
    'Only a consentee can approve or withdraw',
  )
  await assertHeldByOwner(ctx, secretId)
  acceptChange(
    trace,
    await callUntilSettled(`approve ${transmissionId}`, () => approve(ctx, ctx.accounts['consentee-a'].session, secretId, transmissionId)),
    'pending',
  )
  await waitPending(ctx, secretId, transmissionId, 60_000)
  await assertHeldByOwner(ctx, secretId)
  acceptChange(trace, await callUntilSettled(`cancel ${transmissionId}`, () => cancel(ctx, secretId, transmissionId)), 'cancelled')
  await waitHistory(ctx, secretId, transmissionId, 'cancelled', 60_000)
  await assertHeldByOwner(ctx, secretId)
  const again = await callUntilSettled(
    `setup ${secretId}`,
    () => setupConsent(ctx, secretId, consentees, 2),
  )
  const secondId = acceptChange(trace, again, 'pending')
  acceptChange(trace, await callUntilSettled(`cancel ${secondId}`, () => cancel(ctx, secretId, secondId)), 'cancelled')
  return 'cancelled-and-reset'
}

async function caseConsentExecute(ctx: LiveContext, trace: CaseTrace): Promise<string> {
  const secretId = await createReadySecret(ctx, trace)
  const transmissionId = acceptChange(
    trace,
    await setupConsent(ctx, secretId, [ctx.accounts['consentee-a'].principalId], 1),
    'pending',
  )
  acceptChange(
    trace,
    await callUntilSettled(`approve ${transmissionId}`, () => approve(ctx, ctx.accounts['consentee-a'].session, secretId, transmissionId)),
    'pending',
  )
  await poll(180_000, `executed ${transmissionId}`, () => transferred(ctx, secretId, transmissionId))
  return 'executed'
}

async function caseAtBlockExecute(ctx: LiveContext, trace: CaseTrace): Promise<string> {
  const secretId = await createReadySecret(ctx, trace)
  const blockNumber = await blockAt(ctx, 90)
  const started = Date.now()
  const transmissionId = acceptChange(trace, await setupAtBlock(ctx, secretId, blockNumber), 'pending')
  await poll(Math.max(0, started + 240_000 - Date.now()), `executed ${transmissionId}`, () => transferred(ctx, secretId, transmissionId))
  return 'executed'
}

async function caseConsentAtBlockExecute(ctx: LiveContext, trace: CaseTrace): Promise<string> {
  const secretId = await createReadySecret(ctx, trace)
  const blockNumber = await blockAt(ctx, 180)
  const started = Date.now()
  const transmissionId = acceptChange(trace, await setupConsentAtBlock(ctx, secretId, blockNumber), 'pending')
  await expectReject(
    () => approve(ctx, ctx.accounts.observer.session, secretId, transmissionId),
    'Only a consentee can approve or withdraw',
  )
  acceptChange(
    trace,
    await callUntilSettled(`approve ${transmissionId}`, () => approve(ctx, ctx.accounts['consentee-a'].session, secretId, transmissionId)),
    'pending',
  )
  await waitPending(ctx, secretId, transmissionId, 30_000)
  await assertHeldByOwner(ctx, secretId)
  await poll(Math.max(0, started + 360_000 - Date.now()), `executed ${transmissionId}`, () => transferred(ctx, secretId, transmissionId))
  return 'executed'
}

async function main(): Promise<void> {
  const seed = process.env.CIFER_TEST_ED25519_SEED?.trim() ?? ''
  if (!/^[0-9a-fA-F]{64}$/.test(seed)) {
    console.error('Set CIFER_TEST_ED25519_SEED to the 64-character hex Ed25519 seed')
    process.exit(1)
  }
  const report: Report = { blackboxUrl: BLACKBOX_URL, principals: {}, cases: [] }
  try {
    await preflight(BLACKBOX_URL)
  } catch (error) {
    console.error('[fail] preflight')
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
  const signer = restoreEd25519Signer(seed)
  const password = randomBytes(18).toString('base64url')
  const stamp = Date.now()
  const accounts = {} as Record<Role, Account>
  try {
    for (const role of ROLES) {
      const account = await registerAccount(role, signer, password, stamp, BLACKBOX_URL)
      accounts[role] = account
      report.principals[role] = account.principalId
      await writeReport(report)
    }
  } catch (error) {
    console.error('[fail] registration')
    console.error(error instanceof Error ? error.message : String(error))
    await writeReport(report)
    process.exit(1)
  }
  const ctx: LiveContext = { blackboxUrl: BLACKBOX_URL, accounts, report }
  await runCase(ctx, 'usage', () => caseUsage(ctx))
  await runCase(ctx, 'at_block cancel and setup again', trace => caseAtBlockCancel(ctx, trace))
  await runCase(ctx, 'on_consent withdraw', trace => caseWithdraw(ctx, trace))
  await runCase(ctx, 'on_consent partial cancel and setup again', trace => casePartialCancel(ctx, trace))
  await runCase(ctx, 'on_consent execution', trace => caseConsentExecute(ctx, trace))
  await runCase(ctx, 'at_block execution', trace => caseAtBlockExecute(ctx, trace))
  await runCase(ctx, 'on_consent_at_block execution', trace => caseConsentAtBlockExecute(ctx, trace))
  console.log('[pass] all cases')
}

await main()
```

- [ ] **Step 2: Verify the script loads and refuses a missing seed**

Build the SDK so the example's `file:../../` dependency exports `web2.transmission`, then start the script without the seed.

```bash
npm run build
```

Run that from `CIFER-sdk`. Then, from `CIFER-sdk/examples/web2-integration`, with `CIFER_TEST_ED25519_SEED` unset:

```bash
env -u CIFER_TEST_ED25519_SEED pnpm live:transmissions
```

Expected: exit 1. Stderr contains `Set CIFER_TEST_ED25519_SEED to the 64-character hex Ed25519 seed`. The process does not print a seed, password, or OTP.

---

### Task 3: Run the seven cases

**Files:**
- Read: `CIFER-sdk/examples/web2-integration/scripts/live-transmissions-report.json` after the run. This file is gitignored.

**Interfaces:**
- Consumes: the script from Task 2, local Blackbox on `http://localhost:3010`, and PM2 process `cifer-dev-blackbox`.
- Produces: seven passing cases and a report whose `cases` outcomes are `enabled`, `cancelled-and-reset`, `withdrawn-then-cancelled`, `cancelled-and-reset`, `executed`, `executed`, `executed`.

- [ ] **Step 1: Confirm the local services**

```bash
pm2 describe cifer-dev-blackbox
curl -sS -o /dev/null -w '%{http_code}\n' http://localhost:3010/healthz
```

Expected: `pm2 describe` shows the process online. `curl` prints `200`.

- [ ] **Step 2: Rebuild the SDK and run the live script**

From `CIFER-sdk`:

```bash
npm run build
```

From `CIFER-sdk/examples/web2-integration`, with `CIFER_TEST_ED25519_SEED` already exported as the 64-character hex seed:

```bash
pnpm test:live-lib
pnpm live:transmissions
```

Expected stdout includes these lines, in order, and the process exits 0:

```text
[pass] usage
[pass] at_block cancel and setup again
[pass] on_consent withdraw
[pass] on_consent partial cancel and setup again
[pass] on_consent execution
[pass] at_block execution
[pass] on_consent_at_block execution
[pass] all cases
```

The run waits for a 90-second block and a 180-second block, so allow at least 10 minutes. A `[fail]` line is a real result: stop, keep the report, and fix the script or report the Blackbox error. Do not continue past the first failure.

- [ ] **Step 3: Check the report stays free of the seed**

Run from `CIFER-sdk/examples/web2-integration`:

```bash
node --input-type=module -e "import { readFileSync } from 'node:fs'; const report = readFileSync('scripts/live-transmissions-report.json', 'utf8'); const seed = process.env.CIFER_TEST_ED25519_SEED ?? ''; if (!seed || report.includes(seed)) process.exit(1); const body = JSON.parse(report); if (body.cases.length !== 7) process.exit(1); console.log(body.cases.map(item => item.name + ' ' + item.outcome).join('\n'))"
```

Expected: exit 0, and the seven outcomes are `enabled`, `cancelled-and-reset`, `withdrawn-then-cancelled`, `cancelled-and-reset`, `executed`, `executed`, `executed`.
