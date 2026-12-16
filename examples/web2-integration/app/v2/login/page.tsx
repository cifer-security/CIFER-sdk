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
