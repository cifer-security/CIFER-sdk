import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { readFirebaseWebConfig } from "../lib/firebase-web.ts"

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

test("no-arg firebase config uses static NEXT_PUBLIC reads", () => {
  const file = source("lib/firebase-web.ts")
  for (const name of [
    "NEXT_PUBLIC_FIREBASE_API_KEY",
    "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
    "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
    "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
    "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
    "NEXT_PUBLIC_FIREBASE_APP_ID",
  ]) {
    assert.match(file, new RegExp(`process\\.env\\.${name}`))
  }
})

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

test("v2 register verifies through v2 and does not register a device key", () => {
  const page = source("app/v2/register/page.tsx")
  assert.match(page, /web2\.auth\.v2\.register/)
  assert.match(page, /web2\.auth\.v2\.verifyEmail/)
  assert.match(page, /web2\.auth\.v2\.resendOtp/)
  assert.match(page, /nextSignerAfterCustody/)
  assert.doesNotMatch(page, /registerKey|generateEd25519Signer|web2\.auth\.register\(/)
})

test("v2 reset replaces the signer only from resetPassword", () => {
  const page = source("app/v2/reset-password/page.tsx")
  assert.match(page, /web2\.auth\.v2\.forgotPassword/)
  assert.match(page, /web2\.auth\.v2\.resetPassword/)
  assert.match(page, /signerFromCustodySeed/)
  assert.match(page, /setSession\(null\)/)
  assert.doesNotMatch(page, /web2\.auth\.resetPassword|web2\.auth\.forgotPassword/)
})

test("v2 delete uses the session signature and no OTP", () => {
  const page = source("app/v2/delete-account/page.tsx")
  assert.match(page, /web2\.auth\.v2\.deleteAccount/)
  assert.match(page, /session,\s*blackboxUrl/)
  assert.doesNotMatch(page, /requestAccountDeletion|confirmAccountDeletion|otp/)
})
