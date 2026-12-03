# Live Web2 transmission tests — Design

> **Date:** 2026-11-30
> **Status:** Approved 2026-11-30.
> **Scope:** `CIFER-sdk/examples/web2-integration` only. The SDK and Blackbox stay unchanged.
> **SDK:** The script imports the built `cifer-sdk` package already linked as `file:../../`. Every register, session, secret, and transmission call goes through that package.

## 1. What this adds

One Node script that registers five Web2 principals on the local Blackbox and drives `at_block`, `on_consent`, and `on_consent_at_block` until the cases below pass or the first one fails. Execution cases wait until the cluster transfers the secret.

The Chrome example is not used. The script does not send raw transmission HTTP. `blockNumberAt` is the only caller of Blackbox `GET /healthz`.

## 2. Runtime

- Blackbox: `http://localhost:3010`
- PM2 process: `cifer-dev-blackbox`
- `LE_STAGING=true`, so registration OTPs are printed and email is skipped
- Shared Ed25519 seed: environment variable `CIFER_TEST_ED25519_SEED`, a 64-character hex string. The script rejects any other value. The seed is not written to source, stdout, stderr, or the report.
- A generated password of at least 8 characters stays in memory for that process. It is not printed or stored.
- Emails are `tx-<role>-<unix-ms>@cifer.test` for that run.

Run from `CIFER-sdk/examples/web2-integration` after `npm run build` in `CIFER-sdk`:

```bash
CIFER_TEST_ED25519_SEED=<seed> pnpm live:transmissions
```

`tsx` is a dev dependency of the example. The npm script is `live:transmissions`.

## 3. Accounts

One shared Ed25519 signer, from `lib/ed25519.ts` `restoreEd25519Signer`, is passed to `web2.auth.registerKey` and `web2.session.createManagedSession` for every account. Sessions are separate ephemeral EOAs.

| Role | Work |
| --- | --- |
| owner | Creates every secret, sets transmissions up, cancels |
| recipient | Receives every secret that executes |
| consentee-a | Approves and withdraws |
| consentee-b | Second consentee when the threshold is 2 |
| observer | Not a consentee. Approve calls that must fail use this session |

Each account: `web2.auth.register`, OTP from the PM2 log, `web2.auth.verifyEmail`, `web2.auth.registerKey`, then `web2.auth.retryNodeRegistration` until `nodeRegistrationStatus` is `complete`. A thrown registration error, or status `failed`, stops the run. The wait is 2 minutes, polled every 5 seconds. Then `web2.session.createManagedSession`.

OTP lines are the staging message `Skipping email send in staging environment` in `pm2 logs cifer-dev-blackbox --nostream --lines 400`. The parser takes the last 6-digit `otp` whose `to` equals that account's email, in either Node inspect form or JSON. The wait for a new OTP is 60 seconds. The OTP is not printed.

## 4. Secrets and proof of transfer

The owner creates one secret per case with `web2.secret.createSecret` and waits until `web2.secret.listSecrets` shows that `secretId` with `isSyncing === 0`. The wait is 90 seconds, polled every 5 seconds.

A secret stays with the owner when the owner's list contains it with `ownerPrincipalId` equal to the owner, and the recipient's list does not contain it.

A secret has been transferred when all three are true:

- The owner's `listTransmissionHistory` row for that `transmissionId` has `outcome: "executed"`.
- The recipient's `listSecrets` contains that `secretId` with `ownerPrincipalId` equal to the recipient.
- The owner's `listSecrets` does not contain that `secretId`.

Block numbers come from `web2.transmission.blockNumberAt` with `unixTimestamp` in seconds and `blackboxUrl` `http://localhost:3010`. The script does not pass a hand-written block height.

## 5. Cases

The script runs these in order and stops on the first failure. Each case uses a new secret.

**1. Usage.** `getTransmissionUsage` for the owner. Each of `at_block`, `on_consent`, and `on_consent_at_block` has `enabled === true`, and `used` is a finite number strictly below a finite `limit`.

**2. `at_block` cancel, then set up again.** Block 3600 seconds ahead. Setup returns `success: true` and `outcome: "pending"`. Poll up to 60 seconds until `getTransmission`, `listTransmissions`, and the recipient's `listIncomingTransmissions` contain that row. A second setup on the same secret throws `BlackboxError` whose message contains `a transmission is already pending`. The observer's `approveTransmission` throws `BlackboxError` whose message contains `This transmission does not take consent`. The owner cancels. The response is `success: true` and `outcome: "cancelled"`. Poll up to 60 seconds until history for that id is `cancelled`. The secret stays with the owner. Setup on that same secret, with a new 3600-second block, returns `pending`. The script cancels that second transmission and requires `outcome: "cancelled"`.

**3. `on_consent` withdraw.** Consentees are A and B, threshold 2. After setup is visible as `pending`, A approves and the response is `pending`. Poll up to 60 seconds until A's `listConsentTransmissions` row has `callerApproved: true` and `getTransmission` is still `pending`. A withdraws. Poll up to 60 seconds until `callerApproved` is false and the row is still `pending`. The secret stays with the owner. The owner cancels as cleanup and the response is `cancelled`.

**4. `on_consent` partial consent, outsider, cancel, set up again.** Consentees are A and B, threshold 2. The observer's `approveTransmission` throws `BlackboxError` whose message contains `Only a consentee can approve or withdraw`. The row stays `pending` and the owner still holds the secret. A approves. The row stays `pending` because one approval is below the threshold, and the owner still holds the secret. The owner cancels. History becomes `cancelled` within 60 seconds, and the secret stays with the owner. Setup on that same secret returns `pending`. The script cancels that second transmission.

**5. `on_consent` execution.** Consentee A only, threshold 1. A approves. Poll up to 3 minutes for the transfer proof in section 4.

**6. `at_block` execution.** Block 90 seconds ahead. No consent. Poll up to 4 minutes from setup for the same transfer proof.

**7. `on_consent_at_block` execution.** Consentee A, threshold 1, block 180 seconds ahead. Before A approves, the observer's approve throws `BlackboxError` whose message contains `Only a consentee can approve or withdraw`. A approves. Poll up to 30 seconds, so the check finishes while the block is still ahead: the row is `pending` and the owner still holds the secret. Then poll up to 6 minutes from setup for the transfer proof.

## 6. Failures, settling, and output

A call that should succeed must return `success: true` and the outcome named in the case. `success: false` fails the case.

A call that should be rejected must throw `BlackboxError`, and `message` must contain the exact server string in section 5. Any other error fails the case.

The first setup on a fresh secret does not retry. Every other transmission call retries only when the thrown `BlackboxError` message contains `previous attempt is still clearing` or `a transmission change is already open`. The interval is 5 seconds and the budget is 60 seconds. An expected rejection must still end on its expected message. Any other error fails immediately.

A failure during registration prints `[fail] registration`, the error message, writes the report, and exits 1. The first failed case prints `[fail]`, the case name, the error message, and the secret id and transmission id when they exist, writes the report, and exits 1. Later cases do not run.

Stdout prints one `[pass]` line per completed case. The script writes `scripts/live-transmissions-report.json` with the Blackbox URL, principal ids by role, and for each case the name, secret id when it has one, transmission ids, and outcome. The file is listed in `.gitignore`. The seed, password, and OTP are absent from stdout, stderr, and that file.

## 7. Files

| File | Change |
| --- | --- |
| `scripts/transmission-live-lib.ts` | OTP log parser |
| `scripts/transmission-live-lib.test.ts` | Parser tests, no network |
| `scripts/live-transmissions.ts` | Registration and the seven cases |
| `package.json` | `tsx`, `live:transmissions`, `test:live-lib` |
| `.gitignore` | `scripts/live-transmissions-report.json` |

No change to the SDK, Blackbox, the transmissions page, or `lib/web2-context.tsx`.
