"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, Trash2 } from "lucide-react"
import { web2 } from "cifer-sdk"
import { Container } from "@/components/ui/container"
import { Button } from "@/components/ui/button"
import { ConsoleLog } from "@/components/console-log"
import { useWeb2 } from "@/lib/web2-context"

export default function V2DeleteAccountPage() {
  const {
    blackboxUrl,
    session,
    setSession,
    setEd25519Signer,
    setPrincipalId,
    logs,
    log,
  } = useWeb2()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)

  async function handleDelete() {
    if (!session) return
    setLoading(true)
    setError("")
    try {
      const result = await web2.auth.v2.deleteAccount({ session, blackboxUrl })
      setSession(null)
      setEd25519Signer(null)
      setPrincipalId("")
      log(result.message)
      setDone(true)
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
              V2 <span className="text-accent">Delete Account</span>
            </h1>
          </div>
          <div className="grid lg:grid-cols-2 gap-8 items-start">
            <div className="glow-card p-6 space-y-4">
              {session ? (
                <Button variant="accent" disabled={loading || done} onClick={handleDelete}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Delete account
                </Button>
              ) : (
                <Link href="/session">
                  <Button variant="outline">Open a session first &rarr;</Button>
                </Link>
              )}
              {error ? <p className="text-sm text-red-400">{error}</p> : null}
              {done ? <p className="text-sm text-[#00ff9d]">Account deleted.</p> : null}
            </div>
            <ConsoleLog logs={logs} />
          </div>
        </Container>
      </div>
    </div>
  )
}
