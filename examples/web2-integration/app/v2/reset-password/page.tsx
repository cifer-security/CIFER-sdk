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
