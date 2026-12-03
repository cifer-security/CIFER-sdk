import { execFile } from 'node:child_process'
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
const EXISTING: Record<(typeof ROLES)[number], { email: string; principalId: string }> = {
  owner: {
    email: 'tx-owner-1796050163328@cifer.test',
    principalId: 'd30ee986-58eb-4279-9efc-e4c04591523c',
  },
  recipient: {
    email: 'tx-recipient-1796050163328@cifer.test',
    principalId: '8b2cc886-0d9a-4888-8825-e2447198a45b',
  },
  'consentee-a': {
    email: 'tx-consentee-a-1796050163328@cifer.test',
    principalId: 'eb92d331-f41f-43fa-821f-9413ef51a9b2',
  },
  'consentee-b': {
    email: 'tx-consentee-b-1796050163328@cifer.test',
    principalId: 'd951be83-d28f-4b84-b3ea-609d90404bfb',
  },
  observer: {
    email: 'tx-observer-1796050163328@cifer.test',
    principalId: 'a59bfdf2-d264-4bd2-9530-bff6339c068d',
  },
}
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
  await grantTransmissions(registered.principalId, blackboxUrl)
  const session = await web2.session.createManagedSession({
    principalId: registered.principalId,
    ed25519Signer: signer,
    blackboxUrl,
  })
  return { role, email, principalId: registered.principalId, session }
}

async function openExistingAccount(role: Role, signer: StoredEd25519Signer, blackboxUrl: string): Promise<Account> {
  const existing = EXISTING[role]
  console.log(`[run] opening ${role}`)
  await grantTransmissions(existing.principalId, blackboxUrl)
  const session = await web2.session.createManagedSession({
    principalId: existing.principalId,
    ed25519Signer: signer,
    blackboxUrl,
  })
  return { role, email: existing.email, principalId: existing.principalId, session }
}

async function grantTransmissions(principalId: string, blackboxUrl: string): Promise<void> {
  const apiKey = process.env.ADMIN_API_KEY?.trim() ?? ''
  if (!apiKey) throw new CaseFailure('Set ADMIN_API_KEY to the local Blackbox admin key')
  const headers = { 'content-type': 'application/json', 'x-admin-api-key': apiKey }
  const protocols = await fetch(`${blackboxUrl}/admin/user/${encodeURIComponent(principalId)}/transmission-protocols`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ atBlock: true, onConsent: true, onConsentAtBlock: true }),
  })
  if (!protocols.ok) {
    throw new CaseFailure(`enable transmissions failed (${protocols.status})`)
  }
  const limits = await fetch(`${blackboxUrl}/admin/user/${encodeURIComponent(principalId)}/limits`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ at_block_limit: 10, on_consent_limit: 10, on_consent_at_block_limit: 10 }),
  })
  if (!limits.ok) {
    throw new CaseFailure(`set transmission limits failed (${limits.status})`)
  }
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
  await expectReject(async () => setupAtBlock(ctx, secretId, await blockAt(ctx, 3600)), 'a transmission change is already open')
  await expectReject(
    () => approve(ctx, ctx.accounts.observer.session, secretId, transmissionId),
    'This transmission does not take consent',
  )
  acceptChange(trace, await callUntilSettled(`cancel ${transmissionId}`, () => cancel(ctx, secretId, transmissionId)), 'cancelled')
  await waitHistory(ctx, secretId, transmissionId, 'cancelled', 60_000)
  await assertHeldByOwner(ctx, secretId)
  const again = await callUntilSettled(`setup ${secretId}`, async () => setupAtBlock(ctx, secretId, await blockAt(ctx, 3600)))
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
  if (!process.env.ADMIN_API_KEY?.trim()) {
    console.error('Set ADMIN_API_KEY to the local Blackbox admin key')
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
  const accounts = {} as Record<Role, Account>
  try {
    for (const role of ROLES) {
      const account = await openExistingAccount(role, signer, BLACKBOX_URL)
      accounts[role] = account
      report.principals[role] = account.principalId
      await writeReport(report)
    }
  } catch (error) {
    console.error('[fail] session')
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

void main()
