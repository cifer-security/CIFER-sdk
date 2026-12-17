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
