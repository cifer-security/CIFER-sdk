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
