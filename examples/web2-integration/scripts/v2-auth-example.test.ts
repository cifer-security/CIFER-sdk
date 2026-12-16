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
