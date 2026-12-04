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
