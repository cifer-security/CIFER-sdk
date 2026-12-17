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
