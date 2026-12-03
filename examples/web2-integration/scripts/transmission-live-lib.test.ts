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
