# Web2 example V1 hub and V2 auth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the web2 integration example home page, replace the four old auth cards with one V1 Auth card, and add V2 register, login, reset-password, and delete-account cards that call `web2.auth.v2`.

**Architecture:** The four existing auth pages move under `/v1/*` and keep calling `web2.auth`. A new `/v1` page shows those four cards. Four new pages under `/v2/*` call `web2.auth.v2` and store the returned hex seed with the existing in-memory `Ed25519Signer`. Google sign-in uses Firebase Auth only to obtain the Google ID token. The SDK already generates the ML-KEM key and unwraps the custody seed, so these pages never call `local.generateKeyPair` or `local.decryptPayload`.

**Tech Stack:** Next.js 15 app router, React 19, the local `cifer-sdk` package, `@noble/ed25519` (already installed), `firebase` (add in this plan), `tsx --test`.

Repo root for commands: `/Users/mohsinriaz/Mohsin/Development/Netick/L2/cifer/CIFER-sdk`. Example root: `examples/web2-integration`. The directory name is `web2-integration`, singular.

## Global Constraints

- Home page auth entry for the old flows is one card, `V1 Auth`, linking to `/v1`. That page shows the existing Register, Reset Password, Delete Account, and Verify Credentials cards.
- Home page also shows four new cards: V2 Register (`/v2/register`), V2 Login (`/v2/login`), V2 Reset Password (`/v2/reset-password`), V2 Delete Account (`/v2/delete-account`).
- Session, Secrets, Delegate, Permit, Transmissions, Principal Lookup, Payload, Files, and Data Consumption stay on the home page at their current URLs.
- V1 pages keep calling `web2.auth.register`, `verifyEmail`, `resendOtp`, `registerKey`, `forgotPassword`, `resetPassword`, `requestAccountDeletion`, `confirmAccountDeletion`, and `verifyCredentials`. Do not point them at `web2.auth.v2`.
- V2 pages call `web2.auth.v2` only. They do not call `web2.auth.registerKey` and they do not call `web2.session.createManagedSession`.
- The example does not pass an ML-KEM key. `login`, `verifyEmail`, and `resetPassword` already unwrap the seed inside the SDK. `CustodyKeyResult.privateKey` is the lowercase 64-character hex seed.
- A returned status of `complete` or `partial` replaces the in-memory signer and clears the current session. A returned status of `failed` or `pending` keeps an existing signer so the device key can still open a session. If there is no signer yet, store the custody signer anyway and say that session signing waits until a later login reports `complete` or `partial`.
- A thrown `Web2AuthError`, including reset `503`, leaves the signer and session unchanged.
- Do not write the seed, password, OTP, or Google token to `localStorage`, `indexedDB`, or `console.log`. The success panel may show the seed so the user can paste it into Session after a reload. Context remains in-memory and still resets on reload.
- Social login on this web example is Google only. Do not add Facebook or Apple buttons.
- The token sent as `provider: "google"` is `GoogleAuthProvider.credentialFromResult(result).idToken`. Do not send `user.getIdToken()`. Blackbox checks that Google ID token's `aud` against the organization's `googleClientId`.
- Firebase web config goes in `examples/web2-integration/.env`. Do not create `.env.local`. Do not commit `.env`. The existing `.gitignore` rule `.env*` already ignores it.
- Do not edit `cifer-sdk` source, blackbox, or the SDK plans.

## File structure

- Modify: `examples/web2-integration/app/page.tsx` — one V1 card plus four V2 cards; other cards stay.
- Create: `examples/web2-integration/app/v1/page.tsx` — hub of the four old auth cards.
- Move: `app/register/page.tsx` → `app/v1/register/page.tsx`
- Move: `app/reset-password/page.tsx` → `app/v1/reset-password/page.tsx`
- Move: `app/delete-account/page.tsx` → `app/v1/delete-account/page.tsx`
- Move: `app/verify-credentials/page.tsx` → `app/v1/verify-credentials/page.tsx`
- Modify: those four pages' back links, and the V1 delete page's register link.
- Create: `examples/web2-integration/lib/custody-key.ts` — decide whether the custody seed replaces the signer.
- Create: `examples/web2-integration/lib/firebase-web.ts` — read `NEXT_PUBLIC_FIREBASE_*` and return a Google ID token.
- Create: `examples/web2-integration/.env` — local Firebase web config. Gitignored.
- Create: `examples/web2-integration/app/v2/login/page.tsx`
- Create: `examples/web2-integration/app/v2/register/page.tsx`
- Create: `examples/web2-integration/app/v2/reset-password/page.tsx`
- Create: `examples/web2-integration/app/v2/delete-account/page.tsx`
- Modify: `examples/web2-integration/app/session/page.tsx` — the empty-signer link points at V2 login.
- Modify: `examples/web2-integration/package.json` — `firebase` dependency and `test:v2-example` script.
- Create: `examples/web2-integration/scripts/v2-auth-example.test.ts`
- Test: `examples/web2-integration/lib/custody-key.test.ts`

---

### Task 1: Home page and V1 auth section

**Files:**
- Create: `examples/web2-integration/scripts/v2-auth-example.test.ts`
- Modify: `examples/web2-integration/package.json` (scripts only in this task)
- Modify: `examples/web2-integration/app/page.tsx`
- Create: `examples/web2-integration/app/v1/page.tsx`
- Move: `examples/web2-integration/app/register/page.tsx` → `examples/web2-integration/app/v1/register/page.tsx`
- Move: `examples/web2-integration/app/reset-password/page.tsx` → `examples/web2-integration/app/v1/reset-password/page.tsx`
- Move: `examples/web2-integration/app/delete-account/page.tsx` → `examples/web2-integration/app/v1/delete-account/page.tsx`
- Move: `examples/web2-integration/app/verify-credentials/page.tsx` → `examples/web2-integration/app/v1/verify-credentials/page.tsx`

**Interfaces:**
- Consumes: existing card fields `name`, `description`, `href`, `icon`, `tag`, `functions`.
- Produces: routes `/v1`, `/v1/register`, `/v1/reset-password`, `/v1/delete-account`, `/v1/verify-credentials`. Home hrefs `/v2/register`, `/v2/login`, `/v2/reset-password`, `/v2/delete-account` exist as links only until Tasks 5–7 create the pages.

- [ ] **Step 1: Write the failing navigation test**

Create `examples/web2-integration/scripts/v2-auth-example.test.ts`:

```ts
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"
import { fileURLToPath } from "node:url"

const exampleRoot = fileURLToPath(new URL("..", import.meta.url))

function source(relativePath: string): string {
  return readFileSync(`${exampleRoot}/${relativePath}`, "utf8")
}

test("home keeps one V1 auth card and links the four V2 auth cards", () => {
  const home = source("app/page.tsx")
  assert.match(home, /href: "\/v1"/)
  assert.match(home, /href: "\/v2\/register"/)
  assert.match(home, /href: "\/v2\/login"/)
  assert.match(home, /href: "\/v2\/reset-password"/)
  assert.match(home, /href: "\/v2\/delete-account"/)
  assert.doesNotMatch(home, /href: "\/register"/)
  assert.doesNotMatch(home, /href: "\/reset-password"/)
  assert.doesNotMatch(home, /href: "\/delete-account"/)
  assert.doesNotMatch(home, /href: "\/verify-credentials"/)
  assert.match(home, /href: "\/session"/)
})

test("V1 hub lists the four old auth pages and those routes moved", () => {
  const hub = source("app/v1/page.tsx")
  assert.match(hub, /href: "\/v1\/register"/)
  assert.match(hub, /href: "\/v1\/reset-password"/)
  assert.match(hub, /href: "\/v1\/delete-account"/)
  assert.match(hub, /href: "\/v1\/verify-credentials"/)
  assert.equal(existsSync(`${exampleRoot}/app/register/page.tsx`), false)
  assert.equal(existsSync(`${exampleRoot}/app/reset-password/page.tsx`), false)
  assert.equal(existsSync(`${exampleRoot}/app/delete-account/page.tsx`), false)
  assert.equal(existsSync(`${exampleRoot}/app/verify-credentials/page.tsx`), false)
  const register = source("app/v1/register/page.tsx")
  assert.match(register, /href="\/v1"/)
  assert.match(register, /web2\.auth\.register/)
  assert.doesNotMatch(register, /web2\.auth\.v2/)
  const deleteAccount = source("app/v1/delete-account/page.tsx")
  assert.match(deleteAccount, /href="\/v1\/register"/)
})
```

Add this script to `examples/web2-integration/package.json` beside the existing scripts:

```json
"test:v2-example": "tsx --test scripts/v2-auth-example.test.ts lib/custody-key.test.ts"
```

`lib/custody-key.test.ts` does not exist yet. For this task only, run the navigation file directly.

- [ ] **Step 2: Run the test to verify it fails**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts
```

Expected: FAIL because `app/v1/page.tsx` cannot be read, and `app/page.tsx` still contains `href: "/register"`.

- [ ] **Step 3: Move the four auth routes**

Run from `examples/web2-integration`:

```bash
mkdir -p app/v1
git mv app/register app/v1/register
git mv app/reset-password app/v1/reset-password
git mv app/delete-account app/v1/delete-account
git mv app/verify-credentials app/v1/verify-credentials
```

In each moved page, replace the back link:

```tsx
href="/"
```

with:

```tsx
href="/v1"
```

and replace the link text `Back to Home` with `Back to V1 Auth`.

In `app/v1/delete-account/page.tsx`, replace:

```tsx
<Link href="/register">
```

with:

```tsx
<Link href="/v1/register">
```

Leave `href="/session"` on the V1 register and reset pages as it is.

- [ ] **Step 4: Add the V1 hub**

Create `examples/web2-integration/app/v1/page.tsx`:

```tsx
import Link from "next/link"
import { Container, Section } from "@/components/ui/container"
import { UserPlus, KeyRound, ShieldCheck, Trash2, ArrowLeft } from "lucide-react"

const pages = [
  {
    name: "Register",
    description:
      "Create a new account with email and password. Verify via OTP and register an Ed25519 key for session signing.",
    href: "/v1/register",
    icon: UserPlus,
    tag: "web2.auth",
    functions: ["register", "verifyEmail", "registerKey", "resendOtp"],
  },
  {
    name: "Reset Password",
    description:
      "Forgot your password? Request a password-reset OTP via email, then verify the OTP and set a new password.",
    href: "/v1/reset-password",
    icon: KeyRound,
    tag: "web2.auth",
    functions: ["forgotPassword", "resetPassword"],
  },
  {
    name: "Delete Account",
    description:
      "Delete your account (soft-delete / dormant). Confirm via emailed OTP. Re-register with the same email to reactivate and restore your secrets.",
    href: "/v1/delete-account",
    icon: Trash2,
    tag: "web2.auth",
    functions: ["requestAccountDeletion", "confirmAccountDeletion"],
  },
  {
    name: "Verify Credentials",
    description:
      "Web2 only: confirm email + password against the Blackbox principal store. Does not create a session.",
    href: "/v1/verify-credentials",
    icon: ShieldCheck,
    tag: "web2.auth",
    functions: ["verifyCredentials"],
  },
]

export default function V1AuthPage() {
  return (
    <div className="page-bg min-h-screen">
      <Section>
        <Container>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-[#00ff9d] transition-colors mb-8"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <div className="text-center max-w-3xl mx-auto mb-16">
            <p className="text-sm font-mono text-zinc-500 mb-4 tracking-wider uppercase">
              web2.auth
            </p>
            <h1 className="text-4xl md:text-6xl font-bold text-white mb-6">
              V1 <span className="text-accent">Auth</span>
            </h1>
            <p className="text-lg text-zinc-400 leading-relaxed">
              The original email flows. Register still generates a device key and calls registerKey.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {pages.map((page) => (
              <Link key={page.name} href={page.href} className="group">
                <div className="glow-card p-6 h-full flex flex-col">
                  <div className="h-12 w-12 rounded-lg bg-zinc-800 flex items-center justify-center mb-4 group-hover:bg-[rgba(0,255,157,0.1)] transition-colors">
                    <page.icon className="h-6 w-6 text-zinc-400 group-hover:text-[#00ff9d] transition-colors" />
                  </div>
                  <span className="text-xs font-mono text-zinc-500 mb-2">{page.tag}</span>
                  <h2 className="text-xl font-semibold text-white mb-3">{page.name}</h2>
                  <p className="text-sm text-zinc-400 leading-relaxed flex-1">{page.description}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {page.functions.map((fn) => (
                      <span
                        key={fn}
                        className="text-[10px] font-mono text-zinc-500 bg-zinc-800/50 px-1.5 py-0.5 rounded"
                      >
                        {fn}()
                      </span>
                    ))}
                  </div>
                  <div className="mt-4 text-sm font-medium text-[#00ff9d] group-hover:text-white transition-colors">
                    View Example &rarr;
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </Section>
    </div>
  )
}
```

- [ ] **Step 5: Replace the four home auth cards**

In `examples/web2-integration/app/page.tsx`, add `LogIn` to the `lucide-react` import and remove `ShieldCheck`. `ShieldCheck` was only used by the Verify Credentials card.

Replace the four objects whose hrefs are `/register`, `/reset-password`, `/delete-account`, and `/verify-credentials` with these five objects, leaving the Session object and every card after it unchanged:

```tsx
  {
    name: "V1 Auth",
    description:
      "Original email auth. Opens register, reset password, delete account, and verify credentials.",
    href: "/v1",
    icon: KeyRound,
    tag: "web2.auth",
    functions: [
      "register",
      "verifyEmail",
      "registerKey",
      "forgotPassword",
      "resetPassword",
      "requestAccountDeletion",
      "confirmAccountDeletion",
      "verifyCredentials",
    ],
  },
  {
    name: "V2 Register",
    description:
      "Create an account. The email OTP returns the custody Ed25519 seed. There is no register-key step.",
    href: "/v2/register",
    icon: UserPlus,
    tag: "web2.auth.v2",
    functions: ["register", "verifyEmail", "resendOtp"],
  },
  {
    name: "V2 Login",
    description:
      "Log in with email and password, or with Google. The SDK unwraps the custody seed.",
    href: "/v2/login",
    icon: LogIn,
    tag: "web2.auth.v2",
    functions: ["login"],
  },
  {
    name: "V2 Reset Password",
    description:
      "Request a reset OTP and set a new password. Success replaces the custody seed.",
    href: "/v2/reset-password",
    icon: KeyRound,
    tag: "web2.auth.v2",
    functions: ["forgotPassword", "resetPassword"],
  },
  {
    name: "V2 Delete Account",
    description:
      "Delete the account with the current session signature. No email OTP.",
    href: "/v2/delete-account",
    icon: Trash2,
    tag: "web2.auth.v2",
    functions: ["deleteAccount"],
  },
```

Replace the recommended-flow line:

```tsx
Recommended flow: Register &rarr; Session &rarr; Secrets &rarr; Encrypt/Decrypt
```

with:

```tsx
Recommended flow: V2 Register or V2 Login &rarr; Session &rarr; Secrets &rarr; Encrypt/Decrypt
```

- [ ] **Step 6: Run the test to verify it passes**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts
```

Expected: PASS, 2 tests.

- [ ] **Step 7: Commit**

Run from `CIFER-sdk`:

```bash
git add examples/web2-integration/app/page.tsx \
  examples/web2-integration/app/v1 \
  examples/web2-integration/package.json \
  examples/web2-integration/scripts/v2-auth-example.test.ts
git commit -m "$(cat <<'EOF'
feat(example): group v1 auth under one home card

EOF
)"
```

---

### Task 2: Custody signer decision

**Files:**
- Create: `examples/web2-integration/lib/custody-key.ts`
- Test: `examples/web2-integration/lib/custody-key.test.ts`

**Interfaces:**
- Consumes: `CustodyKeyResult` from `cifer-sdk`, `restoreEd25519Signer` and `StoredEd25519Signer` from `./ed25519`.
- Produces:
  - `sessionReadyStatus(status: CustodyKeyResult["nodeRegistrationStatus"]): boolean`
  - `signerFromCustodySeed(privateKeyHex: string): StoredEd25519Signer`
  - `nextSignerAfterCustody(input: { result: CustodyKeyResult; current: StoredEd25519Signer | null }): { signer: StoredEd25519Signer; replaced: boolean }`
  - `custodyStatusLine(status: CustodyKeyResult["nodeRegistrationStatus"], replaced: boolean): string`

- [ ] **Step 1: Write the failing test**

Create `examples/web2-integration/lib/custody-key.test.ts`:

```ts
import assert from "node:assert/strict"
import test from "node:test"
import type { CustodyKeyResult } from "cifer-sdk"
import { generateEd25519Signer } from "./ed25519.ts"
import {
  custodyStatusLine,
  nextSignerAfterCustody,
  sessionReadyStatus,
} from "./custody-key.ts"

const seed = "cd".repeat(32)

function result(
  nodeRegistrationStatus: CustodyKeyResult["nodeRegistrationStatus"],
): CustodyKeyResult {
  return {
    principalId: "p-1",
    publicKey: "ab".repeat(32),
    privateKey: seed,
    nodeRegistrationStatus,
  }
}

test("complete and partial replace the current signer", () => {
  const current = generateEd25519Signer()
  for (const status of ["complete", "partial"] as const) {
    const next = nextSignerAfterCustody({ result: result(status), current })
    assert.equal(next.replaced, true)
    assert.equal(Buffer.from(next.signer.privateKey).toString("hex"), seed)
    assert.equal(sessionReadyStatus(status), true)
  }
})

test("failed and pending keep an existing signer", () => {
  const current = generateEd25519Signer()
  for (const status of ["failed", "pending"] as const) {
    const next = nextSignerAfterCustody({ result: result(status), current })
    assert.equal(next.replaced, false)
    assert.equal(next.signer, current)
    assert.equal(sessionReadyStatus(status), false)
    assert.match(custodyStatusLine(status, false), /existing signer/)
  }
})

test("failed with no signer stores the custody seed", () => {
  const next = nextSignerAfterCustody({ result: result("failed"), current: null })
  assert.equal(next.replaced, true)
  assert.equal(Buffer.from(next.signer.privateKey).toString("hex"), seed)
  const line = custodyStatusLine("failed", true)
  assert.match(line, /complete or partial/)
  assert.equal(line.includes(seed), false)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test lib/custody-key.test.ts
```

Expected: FAIL because `./custody-key.ts` cannot be resolved.

- [ ] **Step 3: Write the helper**

Create `examples/web2-integration/lib/custody-key.ts`:

```ts
import type { CustodyKeyResult } from "cifer-sdk"
import { restoreEd25519Signer, type StoredEd25519Signer } from "./ed25519"

export function sessionReadyStatus(
  status: CustodyKeyResult["nodeRegistrationStatus"],
): boolean {
  return status === "complete" || status === "partial"
}

export function signerFromCustodySeed(privateKeyHex: string): StoredEd25519Signer {
  return restoreEd25519Signer(privateKeyHex)
}

export function nextSignerAfterCustody(input: {
  result: CustodyKeyResult
  current: StoredEd25519Signer | null
}): { signer: StoredEd25519Signer; replaced: boolean } {
  if (sessionReadyStatus(input.result.nodeRegistrationStatus) || input.current === null) {
    return {
      signer: signerFromCustodySeed(input.result.privateKey),
      replaced: true,
    }
  }
  return { signer: input.current, replaced: false }
}

export function custodyStatusLine(
  status: CustodyKeyResult["nodeRegistrationStatus"],
  replaced: boolean,
): string {
  if (sessionReadyStatus(status)) {
    return "Custody key is in this tab. Continue to Session."
  }
  if (!replaced) {
    return `Node registration is ${status}. This tab kept the existing signer.`
  }
  return `Node registration is ${status}. Session signing waits until a later login reports complete or partial.`
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test lib/custody-key.test.ts
```

Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

Run from `CIFER-sdk`:

```bash
git add examples/web2-integration/lib/custody-key.ts \
  examples/web2-integration/lib/custody-key.test.ts
git commit -m "$(cat <<'EOF'
feat(example): choose when a custody seed replaces the signer

EOF
)"
```

---

### Task 3: Firebase web config in `.env`

**Files:**
- Create: `examples/web2-integration/.env` (do not commit)
- Create: `examples/web2-integration/lib/firebase-web.ts`
- Modify: `examples/web2-integration/scripts/v2-auth-example.test.ts`
- Modify: `examples/web2-integration/package.json` (dependency)

**Interfaces:**
- Consumes: `process.env.NEXT_PUBLIC_FIREBASE_*`.
- Produces:
  - `readFirebaseWebConfig(env?: Record<string, string | undefined>): { apiKey: string; authDomain: string; projectId: string; storageBucket: string; messagingSenderId: string; appId: string }`
  - `signInWithGoogleIdToken(): Promise<{ idToken: string; email: string | null }>`

- [ ] **Step 1: Extend the failing test**

Add this import next to the existing imports in `examples/web2-integration/scripts/v2-auth-example.test.ts`:

```ts
import { readFirebaseWebConfig } from "../lib/firebase-web.ts"
```

Append this test to that file:

```ts
test("firebase config reads NEXT_PUBLIC fields and rejects a missing one", () => {
  const config = readFirebaseWebConfig({
    NEXT_PUBLIC_FIREBASE_API_KEY: "key",
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "web2-cifer.firebaseapp.com",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: "web2-cifer",
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "web2-cifer.firebasestorage.app",
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "324143803604",
    NEXT_PUBLIC_FIREBASE_APP_ID: "1:324143803604:web:2520abe34b0bd7fd2d9f41",
  })
  assert.equal(config.projectId, "web2-cifer")
  assert.throws(
    () =>
      readFirebaseWebConfig({
        NEXT_PUBLIC_FIREBASE_API_KEY: "",
        NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "web2-cifer.firebaseapp.com",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "web2-cifer",
        NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "web2-cifer.firebasestorage.app",
        NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "324143803604",
        NEXT_PUBLIC_FIREBASE_APP_ID: "1:324143803604:web:2520abe34b0bd7fd2d9f41",
      }),
    /NEXT_PUBLIC_FIREBASE_API_KEY/,
  )
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts
```

Expected: FAIL because `../lib/firebase-web.ts` cannot be resolved.

- [ ] **Step 3: Add firebase and the config reader**

Run from `examples/web2-integration`:

```bash
pnpm add firebase
```

Create `examples/web2-integration/lib/firebase-web.ts`:

```ts
const fields = {
  apiKey: "NEXT_PUBLIC_FIREBASE_API_KEY",
  authDomain: "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  projectId: "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  storageBucket: "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  messagingSenderId: "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
  appId: "NEXT_PUBLIC_FIREBASE_APP_ID",
} as const

export type FirebaseWebConfig = {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
}

export function readFirebaseWebConfig(
  env: Record<string, string | undefined> = process.env,
): FirebaseWebConfig {
  const config = {} as FirebaseWebConfig
  for (const [name, envName] of Object.entries(fields)) {
    const value = env[envName]?.trim() ?? ""
    if (!value) {
      throw new Error(`Missing ${envName} in examples/web2-integration/.env`)
    }
    config[name as keyof FirebaseWebConfig] = value
  }
  return config
}

export async function signInWithGoogleIdToken(): Promise<{
  idToken: string
  email: string | null
}> {
  const { initializeApp, getApps } = await import("firebase/app")
  const { getAuth, GoogleAuthProvider, signInWithPopup } = await import("firebase/auth")
  const app = getApps()[0] ?? initializeApp(readFirebaseWebConfig())
  const result = await signInWithPopup(getAuth(app), new GoogleAuthProvider())
  const credential = GoogleAuthProvider.credentialFromResult(result)
  const idToken = credential?.idToken
  if (!idToken) {
    throw new Error("Google did not return an ID token")
  }
  return { idToken, email: result.user.email }
}
```

Create `examples/web2-integration/.env` with exactly these lines. Do not also create `.env.local`.

```bash
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSyAQ98JIFTSovL99EkguVGxd5K41KDF5_rs
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=web2-cifer.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=web2-cifer
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=web2-cifer.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=324143803604
NEXT_PUBLIC_FIREBASE_APP_ID=1:324143803604:web:2520abe34b0bd7fd2d9f41
```

Confirm `git check-ignore -v examples/web2-integration/.env` from `CIFER-sdk` prints the `.env*` rule. Do not `git add -f` that file.

- [ ] **Step 4: Run the test to verify it passes**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts lib/custody-key.test.ts
```

Expected: PASS. The navigation tests still pass, and the firebase config test passes.

- [ ] **Step 5: Commit**

Run from `CIFER-sdk`. Do not stage `.env`.

```bash
git add examples/web2-integration/lib/firebase-web.ts \
  examples/web2-integration/scripts/v2-auth-example.test.ts \
  examples/web2-integration/package.json \
  examples/web2-integration/pnpm-lock.yaml
git commit -m "$(cat <<'EOF'
feat(example): read the Firebase web config for Google sign-in

EOF
)"
```

---

### Task 4: V2 login page

**Files:**
- Create: `examples/web2-integration/app/v2/login/page.tsx`
- Modify: `examples/web2-integration/scripts/v2-auth-example.test.ts`
- Modify: `examples/web2-integration/app/session/page.tsx`

**Interfaces:**
- Consumes: `web2.auth.v2.login`, `nextSignerAfterCustody`, `custodyStatusLine`, `signInWithGoogleIdToken`, `useWeb2()`.
- Produces: page `/v2/login`. On `complete` or `partial`, context `ed25519Signer` is the custody signer and `session` is null. On `failed` or `pending` with an existing signer, both stay as they were.

- [ ] **Step 1: Write the failing source test**

Append to `scripts/v2-auth-example.test.ts`:

```ts
test("v2 login uses password and the Google ID token only", () => {
  const page = source("app/v2/login/page.tsx")
  assert.match(page, /web2\.auth\.v2\.login/)
  assert.match(page, /method: "password"/)
  assert.match(page, /method: "social"/)
  assert.match(page, /provider: "google"/)
  assert.match(page, /signInWithGoogleIdToken/)
  assert.match(page, /nextSignerAfterCustody/)
  assert.doesNotMatch(page, /getIdToken/)
  assert.doesNotMatch(page, /facebook/)
  assert.doesNotMatch(page, /apple/)
  assert.doesNotMatch(page, /generateKeyPair|decryptPayload|registerKey/)
  assert.doesNotMatch(page, /console\.log\([^)]*privateKey/)
  const session = source("app/session/page.tsx")
  assert.match(session, /href="\/v2\/login"/)
  assert.doesNotMatch(session, /href="\/register"/)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts
```

Expected: FAIL because `app/v2/login/page.tsx` cannot be read.

- [ ] **Step 3: Write the login page**

Create `examples/web2-integration/app/v2/login/page.tsx`:

```tsx
"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, LogIn, Loader2 } from "lucide-react"
import { web2 } from "cifer-sdk"
import type { CustodyKeyResult } from "cifer-sdk"
import { Container } from "@/components/ui/container"
import { Button } from "@/components/ui/button"
import { ConsoleLog } from "@/components/console-log"
import { useWeb2 } from "@/lib/web2-context"
import { custodyStatusLine, nextSignerAfterCustody } from "@/lib/custody-key"
import { signInWithGoogleIdToken } from "@/lib/firebase-web"

const inputClassName =
  "w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-[#00ff9d]/50 focus:outline-none focus:ring-1 focus:ring-[#00ff9d]/30 transition-colors"

export default function V2LoginPage() {
  const {
    blackboxUrl,
    ed25519Signer,
    setEd25519Signer,
    setSession,
    setPrincipalId,
    setEmail,
    setPassword,
    logs,
    log,
  } = useWeb2()
  const [email, setLocalEmail] = useState("")
  const [password, setLocalPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [statusLine, setStatusLine] = useState("")
  const [seed, setSeed] = useState("")

  function applyCustody(result: CustodyKeyResult, accountEmail: string) {
    const next = nextSignerAfterCustody({ result, current: ed25519Signer })
    setPrincipalId(result.principalId)
    if (accountEmail) setEmail(accountEmail)
    if (next.replaced && (result.nodeRegistrationStatus === "complete" || result.nodeRegistrationStatus === "partial")) {
      setSession(null)
    }
    if (next.replaced) setEd25519Signer(next.signer)
    const line = custodyStatusLine(result.nodeRegistrationStatus, next.replaced)
    setStatusLine(line)
    setSeed(result.privateKey)
    log(`principalId: ${result.principalId}`)
    log(`publicKey: ${result.publicKey}`)
    log(`nodeRegistrationStatus: ${result.nodeRegistrationStatus}`)
    log(line)
  }

  async function handlePasswordLogin() {
    setLoading(true)
    setError("")
    try {
      log("V2 password login...")
      const result = await web2.auth.v2.login({
        method: "password",
        email,
        password,
        blackboxUrl,
      })
      setPassword(password)
      applyCustody(result, email)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      log(`ERROR: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogleLogin() {
    setLoading(true)
    setError("")
    try {
      log("Opening Google sign-in...")
      const google = await signInWithGoogleIdToken()
      log("Google returned an ID token")
      const result = await web2.auth.v2.login({
        method: "social",
        provider: "google",
        token: google.idToken,
        ...(google.email ? { email: google.email } : {}),
        blackboxUrl,
      })
      applyCustody(result, google.email ?? "")
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      log(`ERROR: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page-bg min-h-screen">
      <div className="py-12">
        <Container>
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-[#00ff9d] transition-colors mb-8">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <div className="mb-12">
            <span className="text-xs font-mono text-zinc-500 uppercase tracking-wider">web2.auth.v2</span>
            <h1 className="text-3xl md:text-5xl font-bold text-white mb-4">
              V2 <span className="text-accent">Login</span>
            </h1>
            <p className="text-zinc-400 max-w-2xl">
              Password and Google both call login. The SDK unwraps the custody seed.
              The organization googleClientId must be the OAuth client that issued the Google ID token.
            </p>
          </div>
          <div className="grid lg:grid-cols-2 gap-8 items-start">
            <div className="glow-card p-6 space-y-4">
              <label className="block text-xs text-zinc-500">
                Email
                <input className={`${inputClassName} mt-1`} value={email} onChange={(event) => setLocalEmail(event.target.value)} />
              </label>
              <label className="block text-xs text-zinc-500">
                Password
                <input type="password" className={`${inputClassName} mt-1`} value={password} onChange={(event) => setLocalPassword(event.target.value)} />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button variant="accent" disabled={loading || !email || !password} onClick={handlePasswordLogin}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                  Log in
                </Button>
                <Button variant="outline" disabled={loading} onClick={handleGoogleLogin}>
                  Continue with Google
                </Button>
              </div>
              {error ? <p className="text-sm text-red-400">{error}</p> : null}
              {statusLine ? <p className="text-sm text-[#00ff9d]">{statusLine}</p> : null}
              {seed ? (
                <label className="block text-xs text-zinc-500">
                  Ed25519 seed, this tab only
                  <textarea readOnly rows={3} className={`${inputClassName} mt-1 font-mono`} value={seed} />
                </label>
              ) : null}
              {statusLine ? (
                <Link href="/session">
                  <Button variant="outline" size="sm">Session &rarr;</Button>
                </Link>
              ) : null}
            </div>
            <ConsoleLog logs={logs} />
          </div>
        </Container>
      </div>
    </div>
  )
}
```

In `app/session/page.tsx`, replace the register link:

```tsx
                    <Link href="/register">
                      <Button variant="outline">
                        Register First &rarr;
                      </Button>
                    </Link>
```

with:

```tsx
                    <Link href="/v2/login">
                      <Button variant="outline">
                        V2 Login &rarr;
                      </Button>
                    </Link>
```

- [ ] **Step 4: Run the tests**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts lib/custody-key.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run from `CIFER-sdk`:

```bash
git add examples/web2-integration/app/v2/login/page.tsx \
  examples/web2-integration/app/session/page.tsx \
  examples/web2-integration/scripts/v2-auth-example.test.ts
git commit -m "$(cat <<'EOF'
feat(example): add v2 password and Google login

EOF
)"
```

---

### Task 5: V2 register page

**Files:**
- Create: `examples/web2-integration/app/v2/register/page.tsx`
- Modify: `examples/web2-integration/scripts/v2-auth-example.test.ts`

**Interfaces:**
- Consumes: `web2.auth.v2.register`, `web2.auth.v2.resendOtp`, `web2.auth.v2.verifyEmail`, `nextSignerAfterCustody`.
- Produces: page `/v2/register`. `verifyEmail` is the only call that stores a signer.

- [ ] **Step 1: Write the failing source test**

Append to `scripts/v2-auth-example.test.ts`:

```ts
test("v2 register verifies through v2 and does not register a device key", () => {
  const page = source("app/v2/register/page.tsx")
  assert.match(page, /web2\.auth\.v2\.register/)
  assert.match(page, /web2\.auth\.v2\.verifyEmail/)
  assert.match(page, /web2\.auth\.v2\.resendOtp/)
  assert.match(page, /nextSignerAfterCustody/)
  assert.doesNotMatch(page, /registerKey|generateEd25519Signer|web2\.auth\.register\(/)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts
```

Expected: FAIL because `app/v2/register/page.tsx` cannot be read.

- [ ] **Step 3: Write the register page**

Create `examples/web2-integration/app/v2/register/page.tsx`:

```tsx
"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, UserPlus } from "lucide-react"
import { web2 } from "cifer-sdk"
import type { CustodyKeyResult } from "cifer-sdk"
import { Container } from "@/components/ui/container"
import { Button } from "@/components/ui/button"
import { ConsoleLog } from "@/components/console-log"
import { useWeb2 } from "@/lib/web2-context"
import { custodyStatusLine, nextSignerAfterCustody } from "@/lib/custody-key"

const inputClassName =
  "w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-[#00ff9d]/50 focus:outline-none focus:ring-1 focus:ring-[#00ff9d]/30 transition-colors"

export default function V2RegisterPage() {
  const {
    blackboxUrl,
    ed25519Signer,
    setEd25519Signer,
    setSession,
    setPrincipalId,
    setEmail,
    setPassword,
    logs,
    log,
  } = useWeb2()
  const [email, setLocalEmail] = useState("")
  const [password, setLocalPassword] = useState("")
  const [otp, setOtp] = useState("")
  const [step, setStep] = useState<"register" | "verify" | "done">("register")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [statusLine, setStatusLine] = useState("")
  const [seed, setSeed] = useState("")

  function applyCustody(result: CustodyKeyResult) {
    const next = nextSignerAfterCustody({ result, current: ed25519Signer })
    setPrincipalId(result.principalId)
    setEmail(email)
    setPassword(password)
    if (next.replaced && (result.nodeRegistrationStatus === "complete" || result.nodeRegistrationStatus === "partial")) {
      setSession(null)
    }
    if (next.replaced) setEd25519Signer(next.signer)
    const line = custodyStatusLine(result.nodeRegistrationStatus, next.replaced)
    setStatusLine(line)
    setSeed(result.privateKey)
    log(`principalId: ${result.principalId}`)
    log(`publicKey: ${result.publicKey}`)
    log(`nodeRegistrationStatus: ${result.nodeRegistrationStatus}`)
    log(line)
  }

  async function handleRegister() {
    setLoading(true)
    setError("")
    try {
      log("V2 register...")
      const result = await web2.auth.v2.register({ email, password, blackboxUrl })
      setPrincipalId(result.principalId)
      setEmail(email)
      setPassword(password)
      log(`principalId: ${result.principalId}`)
      log(result.message)
      setStep("verify")
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      log(`ERROR: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  async function handleResend() {
    setLoading(true)
    setError("")
    try {
      const result = await web2.auth.v2.resendOtp({ email, blackboxUrl })
      log(result.message)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      log(`ERROR: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  async function handleVerify() {
    setLoading(true)
    setError("")
    try {
      log("V2 verify email...")
      const result = await web2.auth.v2.verifyEmail({ email, otp, blackboxUrl })
      applyCustody(result)
      setStep("done")
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      log(`ERROR: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page-bg min-h-screen">
      <div className="py-12">
        <Container>
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-[#00ff9d] transition-colors mb-8">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <div className="mb-12">
            <span className="text-xs font-mono text-zinc-500 uppercase tracking-wider">web2.auth.v2</span>
            <h1 className="text-3xl md:text-5xl font-bold text-white mb-4">
              V2 <span className="text-accent">Register</span>
            </h1>
          </div>
          <div className="grid lg:grid-cols-2 gap-8 items-start">
            <div className="glow-card p-6 space-y-4">
              {step === "register" ? (
                <>
                  <label className="block text-xs text-zinc-500">
                    Email
                    <input className={`${inputClassName} mt-1`} value={email} onChange={(event) => setLocalEmail(event.target.value)} />
                  </label>
                  <label className="block text-xs text-zinc-500">
                    Password
                    <input type="password" className={`${inputClassName} mt-1`} value={password} onChange={(event) => setLocalPassword(event.target.value)} />
                  </label>
                  <Button variant="accent" disabled={loading || !email || !password} onClick={handleRegister}>
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                    Register
                  </Button>
                </>
              ) : null}
              {step === "verify" ? (
                <>
                  <label className="block text-xs text-zinc-500">
                    OTP
                    <input className={`${inputClassName} mt-1`} value={otp} onChange={(event) => setOtp(event.target.value)} />
                  </label>
                  <div className="flex gap-2">
                    <Button variant="accent" disabled={loading || !otp} onClick={handleVerify}>Verify email</Button>
                    <Button variant="outline" disabled={loading} onClick={handleResend}>Resend OTP</Button>
                  </div>
                </>
              ) : null}
              {error ? <p className="text-sm text-red-400">{error}</p> : null}
              {statusLine ? <p className="text-sm text-[#00ff9d]">{statusLine}</p> : null}
              {seed ? (
                <label className="block text-xs text-zinc-500">
                  Ed25519 seed, this tab only
                  <textarea readOnly rows={3} className={`${inputClassName} mt-1 font-mono`} value={seed} />
                </label>
              ) : null}
              {step === "done" ? (
                <Link href="/session"><Button variant="outline" size="sm">Session &rarr;</Button></Link>
              ) : null}
            </div>
            <ConsoleLog logs={logs} />
          </div>
        </Container>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run the tests**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts lib/custody-key.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run from `CIFER-sdk`:

```bash
git add examples/web2-integration/app/v2/register/page.tsx \
  examples/web2-integration/scripts/v2-auth-example.test.ts
git commit -m "$(cat <<'EOF'
feat(example): add v2 register and email verification

EOF
)"
```

---

### Task 6: V2 reset-password page

**Files:**
- Create: `examples/web2-integration/app/v2/reset-password/page.tsx`
- Modify: `examples/web2-integration/scripts/v2-auth-example.test.ts`

**Interfaces:**
- Consumes: `web2.auth.v2.forgotPassword`, `web2.auth.v2.resetPassword`, `signerFromCustodySeed`.
- Produces: page `/v2/reset-password`. A `200` replaces the signer and clears the session. A thrown error does not.

- [ ] **Step 1: Write the failing source test**

Append to `scripts/v2-auth-example.test.ts`:

```ts
test("v2 reset replaces the signer only from resetPassword", () => {
  const page = source("app/v2/reset-password/page.tsx")
  assert.match(page, /web2\.auth\.v2\.forgotPassword/)
  assert.match(page, /web2\.auth\.v2\.resetPassword/)
  assert.match(page, /signerFromCustodySeed/)
  assert.match(page, /setSession\(null\)/)
  assert.doesNotMatch(page, /web2\.auth\.resetPassword|web2\.auth\.forgotPassword/)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts
```

Expected: FAIL because `app/v2/reset-password/page.tsx` cannot be read.

- [ ] **Step 3: Write the reset page**

Create `examples/web2-integration/app/v2/reset-password/page.tsx`:

```tsx
"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, KeyRound, Loader2 } from "lucide-react"
import { web2 } from "cifer-sdk"
import { Container } from "@/components/ui/container"
import { Button } from "@/components/ui/button"
import { ConsoleLog } from "@/components/console-log"
import { useWeb2 } from "@/lib/web2-context"
import { custodyStatusLine, signerFromCustodySeed } from "@/lib/custody-key"

const inputClassName =
  "w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-[#00ff9d]/50 focus:outline-none focus:ring-1 focus:ring-[#00ff9d]/30 transition-colors"

export default function V2ResetPasswordPage() {
  const {
    blackboxUrl,
    setEd25519Signer,
    setSession,
    setPrincipalId,
    setEmail,
    setPassword,
    logs,
    log,
  } = useWeb2()
  const [email, setLocalEmail] = useState("")
  const [otp, setOtp] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [step, setStep] = useState<"request" | "reset" | "done">("request")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [statusLine, setStatusLine] = useState("")
  const [seed, setSeed] = useState("")

  async function handleForgot() {
    setLoading(true)
    setError("")
    try {
      const result = await web2.auth.v2.forgotPassword({ email, blackboxUrl })
      setEmail(email)
      log(result.message)
      setStep("reset")
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      log(`ERROR: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  async function handleReset() {
    setLoading(true)
    setError("")
    try {
      const result = await web2.auth.v2.resetPassword({
        email,
        otp,
        newPassword,
        blackboxUrl,
      })
      setEd25519Signer(signerFromCustodySeed(result.privateKey))
      setSession(null)
      setPrincipalId(result.principalId)
      setEmail(email)
      setPassword(newPassword)
      const line = custodyStatusLine(result.nodeRegistrationStatus, true)
      setStatusLine(line)
      setSeed(result.privateKey)
      log(`principalId: ${result.principalId}`)
      log(`publicKey: ${result.publicKey}`)
      log(`nodeRegistrationStatus: ${result.nodeRegistrationStatus}`)
      log(line)
      setStep("done")
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      log(`ERROR: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page-bg min-h-screen">
      <div className="py-12">
        <Container>
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-[#00ff9d] transition-colors mb-8">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <div className="mb-12">
            <span className="text-xs font-mono text-zinc-500 uppercase tracking-wider">web2.auth.v2</span>
            <h1 className="text-3xl md:text-5xl font-bold text-white mb-4">
              V2 <span className="text-accent">Reset Password</span>
            </h1>
            <p className="text-zinc-400 max-w-2xl">
              A 503 leaves the seed already in this tab in place.
            </p>
          </div>
          <div className="grid lg:grid-cols-2 gap-8 items-start">
            <div className="glow-card p-6 space-y-4">
              <label className="block text-xs text-zinc-500">
                Email
                <input className={`${inputClassName} mt-1`} value={email} onChange={(event) => setLocalEmail(event.target.value)} />
              </label>
              {step === "request" ? (
                <Button variant="accent" disabled={loading || !email} onClick={handleForgot}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                  Send reset OTP
                </Button>
              ) : (
                <>
                  <label className="block text-xs text-zinc-500">
                    OTP
                    <input className={`${inputClassName} mt-1`} value={otp} onChange={(event) => setOtp(event.target.value)} />
                  </label>
                  <label className="block text-xs text-zinc-500">
                    New password
                    <input type="password" className={`${inputClassName} mt-1`} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
                  </label>
                  <Button variant="accent" disabled={loading || !otp || !newPassword} onClick={handleReset}>
                    Reset password
                  </Button>
                </>
              )}
              {error ? <p className="text-sm text-red-400">{error}</p> : null}
              {statusLine ? <p className="text-sm text-[#00ff9d]">{statusLine}</p> : null}
              {seed ? (
                <label className="block text-xs text-zinc-500">
                  Replacement seed, this tab only
                  <textarea readOnly rows={3} className={`${inputClassName} mt-1 font-mono`} value={seed} />
                </label>
              ) : null}
              {step === "done" ? (
                <Link href="/session"><Button variant="outline" size="sm">Session &rarr;</Button></Link>
              ) : null}
            </div>
            <ConsoleLog logs={logs} />
          </div>
        </Container>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run the tests**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts lib/custody-key.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run from `CIFER-sdk`:

```bash
git add examples/web2-integration/app/v2/reset-password/page.tsx \
  examples/web2-integration/scripts/v2-auth-example.test.ts
git commit -m "$(cat <<'EOF'
feat(example): add v2 password reset that replaces the custody seed

EOF
)"
```

---

### Task 7: V2 delete-account page

**Files:**
- Create: `examples/web2-integration/app/v2/delete-account/page.tsx`
- Modify: `examples/web2-integration/scripts/v2-auth-example.test.ts`

**Interfaces:**
- Consumes: `web2.auth.v2.deleteAccount({ session, blackboxUrl })`.
- Produces: page `/v2/delete-account`. Success clears `session`, `ed25519Signer`, and `principalId`.

- [ ] **Step 1: Write the failing source test**

Append to `scripts/v2-auth-example.test.ts`:

```ts
test("v2 delete uses the session signature and no OTP", () => {
  const page = source("app/v2/delete-account/page.tsx")
  assert.match(page, /web2\.auth\.v2\.deleteAccount/)
  assert.match(page, /session,\s*blackboxUrl/)
  assert.doesNotMatch(page, /requestAccountDeletion|confirmAccountDeletion|otp/)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts
```

Expected: FAIL because `app/v2/delete-account/page.tsx` cannot be read.

- [ ] **Step 3: Write the delete page**

Create `examples/web2-integration/app/v2/delete-account/page.tsx`:

```tsx
"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, Trash2 } from "lucide-react"
import { web2 } from "cifer-sdk"
import { Container } from "@/components/ui/container"
import { Button } from "@/components/ui/button"
import { ConsoleLog } from "@/components/console-log"
import { useWeb2 } from "@/lib/web2-context"

export default function V2DeleteAccountPage() {
  const {
    blackboxUrl,
    session,
    setSession,
    setEd25519Signer,
    setPrincipalId,
    logs,
    log,
  } = useWeb2()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)

  async function handleDelete() {
    if (!session) return
    setLoading(true)
    setError("")
    try {
      const result = await web2.auth.v2.deleteAccount({ session, blackboxUrl })
      setSession(null)
      setEd25519Signer(null)
      setPrincipalId("")
      log(result.message)
      setDone(true)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      log(`ERROR: ${message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page-bg min-h-screen">
      <div className="py-12">
        <Container>
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-[#00ff9d] transition-colors mb-8">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <div className="mb-12">
            <span className="text-xs font-mono text-zinc-500 uppercase tracking-wider">web2.auth.v2</span>
            <h1 className="text-3xl md:text-5xl font-bold text-white mb-4">
              V2 <span className="text-accent">Delete Account</span>
            </h1>
          </div>
          <div className="grid lg:grid-cols-2 gap-8 items-start">
            <div className="glow-card p-6 space-y-4">
              {session ? (
                <Button variant="accent" disabled={loading || done} onClick={handleDelete}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Delete account
                </Button>
              ) : (
                <Link href="/session">
                  <Button variant="outline">Open a session first &rarr;</Button>
                </Link>
              )}
              {error ? <p className="text-sm text-red-400">{error}</p> : null}
              {done ? <p className="text-sm text-[#00ff9d]">Account deleted.</p> : null}
            </div>
            <ConsoleLog logs={logs} />
          </div>
        </Container>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run the tests**

Run from `examples/web2-integration`:

```bash
pnpm exec tsx --test scripts/v2-auth-example.test.ts lib/custody-key.test.ts
```

Expected: PASS. `pnpm test:v2-example` runs the same two files.

- [ ] **Step 5: Commit**

Run from `CIFER-sdk`:

```bash
git add examples/web2-integration/app/v2/delete-account/page.tsx \
  examples/web2-integration/scripts/v2-auth-example.test.ts
git commit -m "$(cat <<'EOF'
feat(example): add v2 session-signed account deletion

EOF
)"
```

---

### Task 8: Typecheck, build, and browser pass

**Files:**
- Modify: none unless the build reports a type error in the files from Tasks 1–7.

**Interfaces:**
- Consumes: the pages and helpers from the earlier tasks.
- Produces: a Next build whose route list contains `/v1`, `/v1/register`, `/v1/reset-password`, `/v1/delete-account`, `/v1/verify-credentials`, `/v2/register`, `/v2/login`, `/v2/reset-password`, and `/v2/delete-account`, and does not contain `/register`.

- [ ] **Step 1: Run the example checks**

Run from `examples/web2-integration`:

```bash
pnpm test:v2-example
pnpm exec tsc --noEmit
pnpm exec next build
```

Expected: tests PASS, `tsc` prints no errors, and `next build` finishes with the V1 and V2 routes above. `/register` is absent.

- [ ] **Step 2: Browser pass**

Restart `next dev` after `.env` exists so Next loads the `NEXT_PUBLIC_FIREBASE_*` values. Then, in the browser:

1. Open `/`. The old Register, Reset Password, Delete Account, and Verify Credentials cards are gone. One `V1 Auth` card is present, plus `V2 Register`, `V2 Login`, `V2 Reset Password`, and `V2 Delete Account`. Session and the later cards are still there.
2. Open `V1 Auth`. The four old cards are on that page. Open each one and confirm the back link returns to `/v1`, and Register still shows the device-key step.
3. On `/v2/login`, submit an empty password and confirm the button stays disabled. Click `Continue with Google` and confirm the popup is Google only.
4. A successful password or Google login shows `principalId`, `publicKey`, and `nodeRegistrationStatus` in the console panel, and the seed only in the readonly textarea.
5. Open `/session` with no signer. The button goes to `/v2/login`.

Google login against a live blackbox also needs that organization's `googleClientId` to equal the OAuth client id in the Google ID token's `aud`. A mismatch returns `Invalid sign-in token.` The Firebase web config does not include that client id.

- [ ] **Step 3: Commit only if Step 1 required a fix**

If `tsc` or `next build` forced a change, commit that fix from `CIFER-sdk` with message `fix(example): satisfy v2 auth page typecheck`. If nothing changed, do not create an empty commit. Do not commit `.env`.
