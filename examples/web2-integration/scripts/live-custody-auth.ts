import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { web2, Web2AuthError, type CustodyKeyResult, type Web2Session } from 'cifer-sdk'
import {
  bytesToHex,
  generateEd25519Signer,
  restoreEd25519Signer,
  type StoredEd25519Signer,
} from '../lib/ed25519.ts'

const execFileAsync = promisify(execFile)
const BLACKBOX_URL = 'http://localhost:3010'
const PM2_NAME = 'cifer-dev-blackbox'
const STAGING_MARKER = 'Skipping email send in staging environment'
const HEX_64 = /^[0-9a-f]{64}$/
const POLL_MS = 3_000

type Purpose = 'verification' | 'password-reset' | 'account-deletion'

interface Account {
  email: string
  password: string
  principalId: string
  device: StoredEd25519Signer
}

interface CaseRecord {
  name: string
  outcome: string
  principalId?: string
}

interface Report {
  blackboxUrl: string
  cases: CaseRecord[]
}

class CaseFailure extends Error {}

const reportPath = join(dirname(fileURLToPath(import.meta.url)), 'live-custody-auth-report.json')
const hidden = new Set<string>()

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function hide(value: string): void {
  if (value.length > 0) hidden.add(value)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function writeReport(report: Report): Promise<void> {
  const text = `${JSON.stringify(report, null, 2)}\n`
  for (const secret of hidden) {
    if (text.includes(secret)) throw new CaseFailure('report included secret material')
  }
  await writeFile(reportPath, text, 'utf8')
}

async function runCase(report: Report, name: string, body: () => Promise<string>): Promise<void> {
  try {
    const outcome = await body()
    report.cases.push({ name, outcome })
    console.log(`[pass] ${name}`)
    await writeReport(report)
  } catch (error) {
    report.cases.push({ name, outcome: 'failed' })
    console.error(`[fail] ${name}`)
    console.error(messageOf(error))
    await writeReport(report)
    process.exit(1)
  }
}

function field(window: string, key: string): string | null {
  const inspect = new RegExp(`${key}:\\s*['"]([^'"]+)['"]`).exec(window)
  if (inspect?.[1]) return inspect[1]
  const json = new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`).exec(window)
  return json?.[1] ?? null
}

function lastOtp(log: string, email: string, purpose: Purpose): string | null {
  let found: string | null = null
  let from = 0
  while (from < log.length) {
    const at = log.indexOf(STAGING_MARKER, from)
    if (at < 0) break
    const window = log.slice(at, at + 700)
    const to = field(window, 'to')
    const otp = field(window, 'otp')
    const loggedPurpose = field(window, 'purpose')
    if (to === email && loggedPurpose === purpose && otp !== null && /^\d{6}$/.test(otp)) found = otp
    from = at + STAGING_MARKER.length
  }
  return found
}

async function pm2Text(args: string[]): Promise<string> {
  const { stdout, stderr } = await execFileAsync('pm2', args, {
    timeout: 20_000,
    maxBuffer: 8 * 1024 * 1024,
    encoding: 'utf8',
  })
  return `${String(stdout)}\n${String(stderr)}`
}

async function preflight(): Promise<void> {
  const health = await fetch(`${BLACKBOX_URL}/healthz`)
  if (!health.ok) throw new CaseFailure(`GET /healthz returned ${health.status}`)
  await pm2Text(['describe', PM2_NAME])
}

function cooldownSeconds(error: unknown): number | null {
  if (!(error instanceof Web2AuthError)) return null
  const match = /Please wait (\d+)s/.exec(error.message)
  return match ? Number(match[1]) : null
}

async function afterCooldown<T>(run: () => Promise<T>): Promise<T> {
  const deadline = Date.now() + 90_000
  for (;;) {
    try {
      return await run()
    } catch (error) {
      const wait = cooldownSeconds(error)
      if (wait === null || Date.now() >= deadline) throw error
      await sleep((wait + 1) * 1000)
    }
  }
}

async function waitForOtp(email: string, purpose: Purpose, previous: string | null): Promise<string> {
  const deadline = Date.now() + 60_000
  while (Date.now() <= deadline) {
    const otp = lastOtp(await pm2Text(['logs', PM2_NAME, '--nostream', '--lines', '800']), email, purpose)
    if (otp && otp !== previous) {
      hide(otp)
      return otp
    }
    await sleep(POLL_MS)
  }
  throw new CaseFailure(`OTP for ${purpose} did not appear`)
}

async function currentOtp(email: string, purpose: Purpose): Promise<string | null> {
  return lastOtp(await pm2Text(['logs', PM2_NAME, '--nostream', '--lines', '800']), email, purpose)
}

function password(): string {
  const value = randomBytes(18).toString('base64url')
  hide(value)
  return value
}

function emailFor(role: string): string {
  return `custody-${role}-${Date.now()}@cifer.test`
}

async function waitForDevice(principalId: string): Promise<string> {
  const deadline = Date.now() + 120_000
  let status = 'pending'
  while (Date.now() <= deadline) {
    const current = await web2.auth.nodeRegistrationStatus(principalId, BLACKBOX_URL)
    status = current.nodeRegistrationStatus
    if (status === 'complete' || status === 'partial') return status
    await web2.auth.retryNodeRegistration({ principalId, blackboxUrl: BLACKBOX_URL })
    await sleep(POLL_MS)
  }
  throw new CaseFailure(`node registration stayed ${status}`)
}

async function openSession(principalId: string, signer: StoredEd25519Signer): Promise<Web2Session> {
  const session = await web2.session.createManagedSession({
    principalId,
    ed25519Signer: signer,
    blackboxUrl: BLACKBOX_URL,
  })
  if (session.principalId !== principalId || !/^0x[0-9a-fA-F]{40}$/.test(session.sessionAddress)) {
    throw new CaseFailure(`session was not created for ${principalId}`)
  }
  return session
}

function signerFromCustody(result: CustodyKeyResult, principalId: string): StoredEd25519Signer {
  hide(result.privateKey)
  hide(result.publicKey)
  if (result.principalId !== principalId) throw new CaseFailure(`custody principal was ${result.principalId}`)
  if (!HEX_64.test(result.privateKey) || !HEX_64.test(result.publicKey)) {
    throw new CaseFailure('custody key shape is invalid')
  }
  const signer = restoreEd25519Signer(result.privateKey)
  if (bytesToHex(signer.getPublicKey()) !== result.publicKey) {
    throw new CaseFailure('custody public key does not match the returned private key')
  }
  return signer
}

async function readyCustody(account: Account, result: CustodyKeyResult): Promise<CustodyKeyResult> {
  if (result.nodeRegistrationStatus === 'complete' || result.nodeRegistrationStatus === 'partial') return result
  return loginReady(account)
}

async function loginReady(account: Account): Promise<CustodyKeyResult> {
  const deadline = Date.now() + 120_000
  let status = 'pending'
  let latest: CustodyKeyResult | null = null
  while (Date.now() <= deadline) {
    latest = await web2.auth.v2.login({
      method: 'password',
      email: account.email,
      password: account.password,
      blackboxUrl: BLACKBOX_URL,
    })
    status = latest.nodeRegistrationStatus
    if (status === 'complete' || status === 'partial') return latest
    await sleep(POLL_MS)
  }
  throw new CaseFailure(`v2 login stayed ${status}`)
}

async function registerOld(role: string): Promise<Account> {
  const email = emailFor(role)
  const accountPassword = password()
  console.log(`[run] registering ${role}`)
  const registered = await web2.auth.register({ email, password: accountPassword, blackboxUrl: BLACKBOX_URL })
  if (!registered.principalId) throw new CaseFailure('old register returned no principal')
  const otp = await waitForOtp(email, 'verification', null)
  const verified = await web2.auth.verifyEmail({ email, otp, blackboxUrl: BLACKBOX_URL })
  if (!verified.emailVerified || verified.principalId !== registered.principalId) {
    throw new CaseFailure('old verify-email did not verify the account')
  }
  const device = generateEd25519Signer()
  hide(bytesToHex(device.privateKey))
  const key = await web2.auth.registerKey({
    principalId: registered.principalId,
    password: accountPassword,
    ed25519Signer: device,
    blackboxUrl: BLACKBOX_URL,
  })
  if (key.principalId !== registered.principalId) throw new CaseFailure('old register-key returned another principal')
  await waitForDevice(registered.principalId)
  return { email, password: accountPassword, principalId: registered.principalId, device }
}

async function main(): Promise<void> {
  const report: Report = { blackboxUrl: BLACKBOX_URL, cases: [] }
  try {
    await preflight()
  } catch (error) {
    console.error('[fail] preflight')
    console.error(messageOf(error))
    process.exit(1)
  }

  const legacyEmail = emailFor('legacy')
  const legacyPassword = password()
  let legacy: Account | null = null
  await runCase(report, 'old register', async () => {
    const registered = await web2.auth.register({
      email: legacyEmail,
      password: legacyPassword,
      blackboxUrl: BLACKBOX_URL,
    })
    if (!registered.principalId || registered.message.length === 0) throw new CaseFailure('old register returned no principal')
    legacy = {
      email: legacyEmail,
      password: legacyPassword,
      principalId: registered.principalId,
      device: generateEd25519Signer(),
    }
    hide(bytesToHex(legacy.device.privateKey))
    return registered.principalId
  })
  if (!legacy) return

  await runCase(report, 'old resend and verify', async () => {
    const account = legacy as Account
    const previous = await currentOtp(account.email, 'verification')
    const resent = await afterCooldown(() => web2.auth.resendOtp({ email: account.email, blackboxUrl: BLACKBOX_URL }))
    if (resent.message.length === 0) throw new CaseFailure('old resend returned no message')
    const otp = await waitForOtp(account.email, 'verification', previous)
    const verified = await web2.auth.verifyEmail({ email: account.email, otp, blackboxUrl: BLACKBOX_URL })
    if (!verified.emailVerified || verified.principalId !== account.principalId) {
      throw new CaseFailure('old verify-email did not verify the account')
    }
    return account.principalId
  })

  await runCase(report, 'old register-key', async () => {
    const account = legacy as Account
    const key = await web2.auth.registerKey({
      principalId: account.principalId,
      password: account.password,
      ed25519Signer: account.device,
      blackboxUrl: BLACKBOX_URL,
    })
    if (key.principalId !== account.principalId) throw new CaseFailure('old register-key returned another principal')
    const status = await waitForDevice(account.principalId)
    return status
  })

  await runCase(report, 'old verify-credentials', async () => {
    const account = legacy as Account
    const verified = await web2.auth.verifyCredentials({
      email: account.email,
      password: account.password,
      blackboxUrl: BLACKBOX_URL,
    })
    if (verified.valid !== true || verified.principalId !== account.principalId) {
      throw new CaseFailure('old verify-credentials rejected the account')
    }
    return account.principalId
  })

  await runCase(report, 'old session', async () => {
    const account = legacy as Account
    const session = await openSession(account.principalId, account.device)
    return session.sessionAddress
  })

  let resetAccount: Account | null = null
  await runCase(report, 'old reset account', async () => {
    resetAccount = await registerOld('reset')
    return resetAccount.principalId
  })
  if (!resetAccount) return

  await runCase(report, 'old forgot and reset password', async () => {
    const account = resetAccount as Account
    const previous = await currentOtp(account.email, 'password-reset')
    const forgot = await afterCooldown(() => web2.auth.forgotPassword({ email: account.email, blackboxUrl: BLACKBOX_URL }))
    if (forgot.message.length === 0) throw new CaseFailure('old forgot-password returned no message')
    const otp = await waitForOtp(account.email, 'password-reset', previous)
    const nextPassword = password()
    const reset = await web2.auth.resetPassword({
      email: account.email,
      otp,
      newPassword: nextPassword,
      blackboxUrl: BLACKBOX_URL,
    })
    if (reset.message.length === 0 || 'privateKey' in reset) throw new CaseFailure('old reset-password returned a key')
    account.password = nextPassword
    const verified = await web2.auth.verifyCredentials({
      email: account.email,
      password: account.password,
      blackboxUrl: BLACKBOX_URL,
    })
    if (verified.valid !== true || verified.principalId !== account.principalId) {
      throw new CaseFailure('old password was not replaced')
    }
    await openSession(account.principalId, account.device)
    return account.principalId
  })

  await runCase(report, 'old delete account', async () => {
    const account = resetAccount as Account
    const previous = await currentOtp(account.email, 'account-deletion')
    const requested = await afterCooldown(() => web2.auth.requestAccountDeletion({
      email: account.email,
      password: account.password,
      principalId: account.principalId,
      blackboxUrl: BLACKBOX_URL,
    }))
    if (requested.message.length === 0) throw new CaseFailure('old request-deletion returned no message')
    const otp = await waitForOtp(account.email, 'account-deletion', previous)
    const confirmed = await web2.auth.confirmAccountDeletion({
      email: account.email,
      otp,
      blackboxUrl: BLACKBOX_URL,
    })
    if (confirmed.success !== true) throw new CaseFailure('old confirm-deletion did not succeed')
    try {
      await web2.auth.verifyCredentials({
        email: account.email,
        password: account.password,
        blackboxUrl: BLACKBOX_URL,
      })
    } catch (error) {
      if (error instanceof Web2AuthError) return account.principalId
      throw error
    }
    throw new CaseFailure('deleted account still verified')
  })

  await runCase(report, 'v2 login after old register', async () => {
    const account = legacy as Account
    const first = await loginReady(account)
    const custody = signerFromCustody(first, account.principalId)
    if (bytesToHex(custody.getPublicKey()) === bytesToHex(account.device.getPublicKey())) {
      throw new CaseFailure('v2 login returned the device key')
    }
    const session = await openSession(account.principalId, custody)
    const second = await web2.auth.v2.login({
      method: 'password',
      email: account.email,
      password: account.password,
      blackboxUrl: BLACKBOX_URL,
    })
    hide(second.privateKey)
    if (second.privateKey !== first.privateKey) throw new CaseFailure('second v2 login returned a different key')
    await openSession(account.principalId, account.device)
    return `${first.nodeRegistrationStatus} ${session.sessionAddress}`
  })

  let v2Account: Account | null = null
  let v2Key = ''
  await runCase(report, 'v2 register resend and verify', async () => {
    const email = emailFor('v2')
    const accountPassword = password()
    const registered = await web2.auth.v2.register({ email, password: accountPassword, blackboxUrl: BLACKBOX_URL })
    if (!registered.principalId || registered.message.length === 0 || 'privateKey' in registered) {
      throw new CaseFailure('v2 register returned a key')
    }
    const previous = await currentOtp(email, 'verification')
    const resent = await afterCooldown(() => web2.auth.v2.resendOtp({ email, blackboxUrl: BLACKBOX_URL }))
    if (resent.message.length === 0) throw new CaseFailure('v2 resend returned no message')
    const otp = await waitForOtp(email, 'verification', previous)
    const verified = await readyCustody(
      { email, password: accountPassword, principalId: registered.principalId, device: generateEd25519Signer() },
      await web2.auth.v2.verifyEmail({ email, otp, blackboxUrl: BLACKBOX_URL }),
    )
    const custody = signerFromCustody(verified, registered.principalId)
    await openSession(registered.principalId, custody)
    v2Account = { email, password: accountPassword, principalId: registered.principalId, device: custody }
    v2Key = verified.privateKey
    return registered.principalId
  })
  if (!v2Account) return

  await runCase(report, 'v2 login', async () => {
    const account = v2Account as Account
    const loggedIn = await loginReady(account)
    hide(loggedIn.privateKey)
    if (loggedIn.privateKey !== v2Key) throw new CaseFailure('v2 login returned a different key')
    const session = await openSession(account.principalId, signerFromCustody(loggedIn, account.principalId))
    return session.sessionAddress
  })

  await runCase(report, 'v2 forgot and reset password', async () => {
    const account = v2Account as Account
    const previous = await currentOtp(account.email, 'password-reset')
    const forgot = await afterCooldown(() => web2.auth.v2.forgotPassword({ email: account.email, blackboxUrl: BLACKBOX_URL }))
    if (forgot.message.length === 0 || 'privateKey' in forgot) throw new CaseFailure('v2 forgot-password returned a key')
    const otp = await waitForOtp(account.email, 'password-reset', previous)
    const nextPassword = password()
    const reset = await web2.auth.v2.resetPassword({
      email: account.email,
      otp,
      newPassword: nextPassword,
      blackboxUrl: BLACKBOX_URL,
    })
    account.password = nextPassword
    const replaced = await readyCustody(account, reset)
    const custody = signerFromCustody(replaced, account.principalId)
    if (replaced.privateKey === v2Key) throw new CaseFailure('v2 reset returned the previous key')
    v2Key = replaced.privateKey
    account.device = custody
    const session = await openSession(account.principalId, custody)
    const loggedIn = await web2.auth.v2.login({
      method: 'password',
      email: account.email,
      password: account.password,
      blackboxUrl: BLACKBOX_URL,
    })
    hide(loggedIn.privateKey)
    if (loggedIn.privateKey !== reset.privateKey) throw new CaseFailure('v2 login after reset returned a different key')
    return session.sessionAddress
  })

  await runCase(report, 'v2 delete account', async () => {
    const account = v2Account as Account
    const session = await openSession(account.principalId, account.device)
    const deleted = await web2.auth.v2.deleteAccount({ session, blackboxUrl: BLACKBOX_URL })
    if (deleted.success !== true || deleted.message.length === 0) throw new CaseFailure('v2 delete did not succeed')
    try {
      await web2.auth.v2.login({
        method: 'password',
        email: account.email,
        password: account.password,
        blackboxUrl: BLACKBOX_URL,
      })
    } catch (error) {
      if (error instanceof Web2AuthError) return account.principalId
      throw error
    }
    throw new CaseFailure('deleted account still logged in')
  })

  console.log('[pass] all cases')
}

void main()
