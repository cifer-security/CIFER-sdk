/**
 * Transmissions Page
 * ==================
 *
 * Demonstrates web2.transmission with the current session:
 *
 *   1. Setup — at_block, on_consent, or on_consent_at_block.
 *      Block protocols can fill blockNumber from web2.transmission.blockNumberAt.
 *   2. Act — cancel, approve, or withdraw
 *   3. Reads — pending, one secret, history, consent, incoming
 *   4. Usage — protocol enablement, limits, and the current cycle
 *
 * A returned body, including success: false, stays in the result panel.
 * Thrown errors are the red line. The page does not poll or send email.
 */

"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import {
  AlertCircle,
  ArrowLeft,
  Check,
  List,
  Loader2,
  Send,
  Undo2,
  X,
} from "lucide-react"
import { Container } from "@/components/ui/container"
import { Button } from "@/components/ui/button"
import { ConsoleLog } from "@/components/console-log"
import { useWeb2 } from "@/lib/web2-context"
import { web2, type TransmissionProtocol, type Web2Session } from "cifer-sdk"

type Tab = "setup" | "act" | "reads" | "usage"
type ActAction = "cancel" | "approve" | "withdraw"
type ReadAction = "list" | "get" | "history" | "consent" | "incoming"

const fieldClass =
  "w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-[#00ff9d]/50 focus:outline-none focus:ring-1 focus:ring-[#00ff9d]/30 transition-colors"
const monoFieldClass = `${fieldClass} font-mono`

function parseConsentees(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

function thrownMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function transmissionIdOf(body: unknown): string {
  if (!body || typeof body !== "object" || !("transmissionId" in body)) return ""
  const id = (body as { transmissionId?: unknown }).transmissionId
  return typeof id === "string" ? id : ""
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  mono = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  type?: "text" | "number"
  mono?: boolean
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-zinc-500 mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={mono ? monoFieldClass : fieldClass}
      />
    </div>
  )
}

function Snippet({ code }: { code: string }) {
  return (
    <pre className="text-xs font-mono text-zinc-600 bg-zinc-900/50 rounded p-3 mb-4 whitespace-pre-wrap">
      {code}
    </pre>
  )
}

function SessionNote() {
  return (
    <div className="text-xs text-yellow-400 mb-3 flex items-center gap-1">
      <AlertCircle className="h-3 w-3" />
      Session required
    </div>
  )
}

function ResultPanel({ error, result }: { error: string; result: unknown }) {
  return (
    <>
      {error && <p className="text-xs text-red-400 mb-3">{error}</p>}
      {result !== null && (
        <div className="bg-zinc-900/50 rounded-lg p-4 border border-zinc-800 mb-3">
          <pre className="text-xs font-mono text-zinc-300 whitespace-pre-wrap break-all">
            {JSON.stringify(result, null, 2)}
          </pre>
        </div>
      )}
    </>
  )
}

function toDatetimeLocal(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function unixSecondsFromLocal(value: string): number | null {
  if (!value) return null
  const ms = new Date(value).getTime()
  if (!Number.isFinite(ms)) return null
  return Math.floor(ms / 1000)
}

function setupSnippet(protocol: TransmissionProtocol): string {
  const estimate = `const blockNumber = await web2.transmission.blockNumberAt({
  unixTimestamp, // seconds
  blackboxUrl,
})

`
  if (protocol === "at_block") {
    return `${estimate}await web2.transmission.setupTransmission({
  session,
  secretId,
  protocol: 'at_block',
  recipientPrincipalId,
  blockNumber,
  blackboxUrl,
})`
  }
  if (protocol === "on_consent") {
    return `await web2.transmission.setupTransmission({
  session,
  secretId,
  protocol: 'on_consent',
  recipientPrincipalId,
  consentees,
  threshold,
  blackboxUrl,
})`
  }
  return `${estimate}await web2.transmission.setupTransmission({
  session,
  secretId,
  protocol: 'on_consent_at_block',
  recipientPrincipalId,
  blockNumber,
  consentees,
  threshold,
  blackboxUrl,
})`
}

export default function TransmissionsPage() {
  const { blackboxUrl, session, sessionRef, logs, log } = useWeb2()
  const [tab, setTab] = useState<Tab>("setup")

  const [protocol, setProtocol] = useState<TransmissionProtocol>("at_block")
  const [setupSecretId, setSetupSecretId] = useState("")
  const [recipientPrincipalId, setRecipientPrincipalId] = useState("")
  const [blockNumber, setBlockNumber] = useState("")
  const [runAt, setRunAt] = useState("")
  const [estimateLoading, setEstimateLoading] = useState(false)
  const [consentees, setConsentees] = useState("")
  const [threshold, setThreshold] = useState("")
  const [requestId, setRequestId] = useState("")
  const [setupResult, setSetupResult] = useState<unknown>(null)
  const [setupError, setSetupError] = useState("")
  const [setupLoading, setSetupLoading] = useState(false)

  const [actSecretId, setActSecretId] = useState("")
  const [actTransmissionId, setActTransmissionId] = useState("")
  const [actResult, setActResult] = useState<unknown>(null)
  const [actError, setActError] = useState("")
  const [actLoading, setActLoading] = useState<ActAction | null>(null)

  const [readSecretId, setReadSecretId] = useState("")
  const [readResult, setReadResult] = useState<unknown>(null)
  const [readError, setReadError] = useState("")
  const [readLoading, setReadLoading] = useState<ReadAction | null>(null)

  const [usageResult, setUsageResult] = useState<unknown>(null)
  const [usageError, setUsageError] = useState("")
  const [usageLoading, setUsageLoading] = useState(false)

  const needsBlock = protocol === "at_block" || protocol === "on_consent_at_block"
  const needsConsent = protocol === "on_consent" || protocol === "on_consent_at_block"
  const parsedConsentees = parseConsentees(consentees)
  const setupReady =
    !!session &&
    setupSecretId.trim() !== "" &&
    recipientPrincipalId.trim() !== "" &&
    (!needsBlock || blockNumber.trim() !== "") &&
    (!needsConsent || (threshold.trim() !== "" && parsedConsentees.length > 0))

  const rememberTransmission = useCallback((body: unknown, secretId: string) => {
    const id = transmissionIdOf(body)
    if (id.length === 0) return
    setActTransmissionId(id)
    setActSecretId(secretId)
  }, [])

  const estimateBlock = useCallback(
    async (value: string) => {
      const unixTimestamp = unixSecondsFromLocal(value)
      if (unixTimestamp === null) {
        setSetupError("Pick a time to estimate the Base block")
        return
      }
      try {
        setEstimateLoading(true)
        setSetupError("")
        log(`Estimating Base block for unix ${unixTimestamp}...`)
        const estimated = await web2.transmission.blockNumberAt({
          unixTimestamp,
          blackboxUrl,
        })
        setBlockNumber(String(estimated))
        log(`  blockNumber: ${estimated}`)
      } catch (err) {
        const message = thrownMessage(err)
        setSetupError(message)
        log(`ERROR: ${message}`)
      } finally {
        setEstimateLoading(false)
      }
    },
    [blackboxUrl, log],
  )

  const handleSetup = useCallback(async () => {
    const current = sessionRef.current
    if (!current || !setupReady) return
    try {
      setSetupLoading(true)
      setSetupError("")
      setSetupResult(null)
      log(`Setting up ${protocol} transmission...`)
      log(`  secretId: ${setupSecretId}`)
      log(`  recipientPrincipalId: ${recipientPrincipalId.trim()}`)

      const shared = {
        session: current,
        secretId: Number(setupSecretId),
        recipientPrincipalId: recipientPrincipalId.trim(),
        blackboxUrl,
        ...(requestId.trim() ? { requestId: requestId.trim() } : {}),
      }
      const result =
        protocol === "at_block"
          ? await web2.transmission.setupTransmission({
              ...shared,
              protocol: "at_block",
              blockNumber: Number(blockNumber),
            })
          : protocol === "on_consent"
            ? await web2.transmission.setupTransmission({
                ...shared,
                protocol: "on_consent",
                consentees: parsedConsentees,
                threshold: Number(threshold),
              })
            : await web2.transmission.setupTransmission({
                ...shared,
                protocol: "on_consent_at_block",
                blockNumber: Number(blockNumber),
                consentees: parsedConsentees,
                threshold: Number(threshold),
              })

      setSetupResult(result)
      rememberTransmission(result, setupSecretId)
      log(`result: ${JSON.stringify(result)}`)
    } catch (err) {
      const message = thrownMessage(err)
      setSetupError(message)
      log(`ERROR: ${message}`)
    } finally {
      setSetupLoading(false)
    }
  }, [
    sessionRef,
    setupReady,
    protocol,
    setupSecretId,
    recipientPrincipalId,
    blackboxUrl,
    requestId,
    blockNumber,
    parsedConsentees,
    threshold,
    log,
    rememberTransmission,
  ])

  const handleAct = useCallback(
    async (action: ActAction) => {
      const current = sessionRef.current
      if (!current || !actSecretId.trim() || !actTransmissionId.trim()) return
      try {
        setActLoading(action)
        setActError("")
        setActResult(null)
        log(`${action} transmission...`)
        log(`  secretId: ${actSecretId}`)
        log(`  transmissionId: ${actTransmissionId.trim()}`)

        const params = {
          session: current,
          secretId: Number(actSecretId),
          transmissionId: actTransmissionId.trim(),
          blackboxUrl,
        }
        const result =
          action === "cancel"
            ? await web2.transmission.cancelTransmission(params)
            : action === "approve"
              ? await web2.transmission.approveTransmission(params)
              : await web2.transmission.withdrawTransmission(params)

        setActResult(result)
        log(`result: ${JSON.stringify(result)}`)
      } catch (err) {
        const message = thrownMessage(err)
        setActError(message)
        log(`ERROR: ${message}`)
      } finally {
        setActLoading(null)
      }
    },
    [sessionRef, actSecretId, actTransmissionId, blackboxUrl, log],
  )

  const handleRead = useCallback(
    async (action: ReadAction) => {
      const current = sessionRef.current
      if (!current) return
      if (action === "get" && readSecretId.trim() === "") return
      try {
        setReadLoading(action)
        setReadError("")
        setReadResult(null)
        log(`Reading transmissions (${action})...`)
        const result = await readTransmissions(action, current, blackboxUrl, readSecretId)
        setReadResult(result)
        log(`result: ${JSON.stringify(result)}`)
      } catch (err) {
        const message = thrownMessage(err)
        setReadError(message)
        log(`ERROR: ${message}`)
      } finally {
        setReadLoading(null)
      }
    },
    [sessionRef, blackboxUrl, readSecretId, log],
  )

  const handleUsage = useCallback(async () => {
    const current = sessionRef.current
    if (!current) return
    try {
      setUsageLoading(true)
      setUsageError("")
      setUsageResult(null)
      log("Reading transmission usage...")
      const result = await web2.transmission.getTransmissionUsage({
        session: current,
        blackboxUrl,
      })
      setUsageResult(result)
      log(`result: ${JSON.stringify(result)}`)
    } catch (err) {
      const message = thrownMessage(err)
      setUsageError(message)
      log(`ERROR: ${message}`)
    } finally {
      setUsageLoading(false)
    }
  }, [sessionRef, blackboxUrl, log])

  return (
    <div className="page-bg min-h-screen">
      <div className="py-12">
        <Container>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-[#00ff9d] transition-colors mb-8"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>

          <div className="mb-12">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-lg bg-zinc-800 flex items-center justify-center">
                <Send className="h-5 w-5 text-zinc-400" />
              </div>
              <span className="text-xs font-mono text-zinc-500 uppercase tracking-wider">
                web2.transmission
              </span>
            </div>
            <h1 className="text-3xl md:text-5xl font-bold text-white mb-4">
              Secret <span className="text-accent">Transmissions</span>
            </h1>
            <p className="text-lg text-zinc-400 leading-relaxed max-w-2xl">
              The signed-in session schedules one transfer, or approves and withdraws when that
              principal is a consentee. Blackbox coordinates the nodes. This page does not poll or
              send email.
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-8 items-start">
            <div className="space-y-6">
              <div className="flex gap-1 bg-zinc-900/50 rounded-lg p-1">
                {(
                  [
                    { id: "setup", label: "Setup" },
                    { id: "act", label: "Act" },
                    { id: "reads", label: "Reads" },
                    { id: "usage", label: "Usage" },
                  ] as const
                ).map(({ id, label }) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`flex-1 py-2 px-3 text-sm rounded-md transition-all ${
                      tab === id ? "bg-zinc-800 text-white" : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === "setup" && (
                <div className="glow-card p-6">
                  <h3 className="text-lg font-semibold text-white mb-2">Set up a transmission</h3>
                  <p className="text-sm text-zinc-400 mb-4">
                    One pending transfer per secret. Check <code>success</code> on the result. A
                    false result is returned, not thrown.
                  </p>
                  <Snippet code={setupSnippet(protocol)} />
                  {!session && <SessionNote />}
                  <div className="space-y-3 mb-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-500 mb-1">Protocol</label>
                      <select
                        value={protocol}
                        onChange={(event) => setProtocol(event.target.value as TransmissionProtocol)}
                        className={fieldClass}
                      >
                        <option value="at_block">at_block</option>
                        <option value="on_consent">on_consent</option>
                        <option value="on_consent_at_block">on_consent_at_block</option>
                      </select>
                    </div>
                    <Field
                      label="Secret ID"
                      type="number"
                      value={setupSecretId}
                      onChange={setSetupSecretId}
                      placeholder="e.g. 42"
                    />
                    <Field
                      label="Recipient principal ID"
                      value={recipientPrincipalId}
                      onChange={setRecipientPrincipalId}
                      placeholder="recipient-uuid"
                      mono
                    />
                    {needsBlock && (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-zinc-500 mb-1">
                            Run at
                          </label>
                          <input
                            type="datetime-local"
                            value={runAt}
                            onChange={(event) => setRunAt(event.target.value)}
                            className={fieldClass}
                          />
                          <p className="text-xs text-zinc-600 mt-1 font-mono">
                            {unixSecondsFromLocal(runAt) === null
                              ? "unixTimestamp in seconds"
                              : `unixTimestamp: ${unixSecondsFromLocal(runAt)}`}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            onClick={() => estimateBlock(runAt)}
                            disabled={estimateLoading || unixSecondsFromLocal(runAt) === null}
                          >
                            {estimateLoading ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" /> Estimating...
                              </>
                            ) : (
                              "Estimate block"
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => {
                              const next = toDatetimeLocal(new Date(Date.now() + 60 * 60 * 1000))
                              setRunAt(next)
                              void estimateBlock(next)
                            }}
                            disabled={estimateLoading}
                          >
                            1 hour from now
                          </Button>
                        </div>
                        <Field
                          label="Block number"
                          type="number"
                          value={blockNumber}
                          onChange={setBlockNumber}
                          placeholder="filled by blockNumberAt"
                        />
                      </>
                    )}
                    {needsConsent && (
                      <>
                        <Field
                          label="Consentees"
                          value={consentees}
                          onChange={setConsentees}
                          placeholder="id-a, id-b"
                          mono
                        />
                        <Field
                          label="Threshold"
                          type="number"
                          value={threshold}
                          onChange={setThreshold}
                          placeholder="e.g. 1"
                        />
                      </>
                    )}
                    <Field
                      label="Request ID (optional)"
                      value={requestId}
                      onChange={setRequestId}
                      placeholder="lowercase UUIDv4"
                      mono
                    />
                  </div>
                  <ResultPanel error={setupError} result={setupResult} />
                  <Button variant="accent" onClick={handleSetup} disabled={setupLoading || !setupReady}>
                    {setupLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Setting up...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" /> Set up transmission
                      </>
                    )}
                  </Button>
                </div>
              )}

              {tab === "act" && (
                <div className="glow-card p-6">
                  <h3 className="text-lg font-semibold text-white mb-2">Cancel, approve, or withdraw</h3>
                  <p className="text-sm text-zinc-400 mb-4">
                    Cancel uses the owner session. Approve and withdraw use that consentee&apos;s
                    session. Sign in as the principal who is acting.
                  </p>
                  <Snippet
                    code={`await web2.transmission.cancelTransmission({
  session,
  secretId,
  transmissionId,
  blackboxUrl,
})`}
                  />
                  {!session && <SessionNote />}
                  <div className="space-y-3 mb-4">
                    <Field
                      label="Secret ID"
                      type="number"
                      value={actSecretId}
                      onChange={setActSecretId}
                      placeholder="e.g. 42"
                    />
                    <Field
                      label="Transmission ID"
                      value={actTransmissionId}
                      onChange={setActTransmissionId}
                      placeholder="filled from setup"
                      mono
                    />
                  </div>
                  <ResultPanel error={actError} result={actResult} />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="accent"
                      onClick={() => handleAct("cancel")}
                      disabled={actLoading !== null || !session || !actSecretId.trim() || !actTransmissionId.trim()}
                    >
                      {actLoading === "cancel" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <X className="h-4 w-4" />
                      )}
                      Cancel
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleAct("approve")}
                      disabled={actLoading !== null || !session || !actSecretId.trim() || !actTransmissionId.trim()}
                    >
                      {actLoading === "approve" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      Approve
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleAct("withdraw")}
                      disabled={actLoading !== null || !session || !actSecretId.trim() || !actTransmissionId.trim()}
                    >
                      {actLoading === "withdraw" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Undo2 className="h-4 w-4" />
                      )}
                      Withdraw
                    </Button>
                  </div>
                </div>
              )}

              {tab === "reads" && (
                <div className="glow-card p-6">
                  <h3 className="text-lg font-semibold text-white mb-2">Read transmissions</h3>
                  <p className="text-sm text-zinc-400 mb-4">
                    Pending, one secret, history, consent waiting on you, and transmissions that
                    name you as recipient.
                  </p>
                  <Snippet
                    code={`await web2.transmission.listTransmissions({ session, blackboxUrl })`}
                  />
                  {!session && <SessionNote />}
                  <div className="space-y-3 mb-4">
                    <Field
                      label="Secret ID"
                      type="number"
                      value={readSecretId}
                      onChange={setReadSecretId}
                      placeholder="required for Get one, optional for History"
                    />
                  </div>
                  <ResultPanel error={readError} result={readResult} />
                  <div className="flex flex-wrap gap-2">
                    <ReadButton
                      label="List pending"
                      loading={readLoading === "list"}
                      disabled={readLoading !== null || !session}
                      onClick={() => handleRead("list")}
                    />
                    <ReadButton
                      label="Get one"
                      loading={readLoading === "get"}
                      disabled={readLoading !== null || !session || readSecretId.trim() === ""}
                      onClick={() => handleRead("get")}
                    />
                    <ReadButton
                      label="History"
                      loading={readLoading === "history"}
                      disabled={readLoading !== null || !session}
                      onClick={() => handleRead("history")}
                    />
                    <ReadButton
                      label="Consent"
                      loading={readLoading === "consent"}
                      disabled={readLoading !== null || !session}
                      onClick={() => handleRead("consent")}
                    />
                    <ReadButton
                      label="Incoming"
                      loading={readLoading === "incoming"}
                      disabled={readLoading !== null || !session}
                      onClick={() => handleRead("incoming")}
                    />
                  </div>
                </div>
              )}

              {tab === "usage" && (
                <div className="glow-card p-6">
                  <h3 className="text-lg font-semibold text-white mb-2">Protocol usage</h3>
                  <p className="text-sm text-zinc-400 mb-4">
                    Enabled protocols, limits, used counts, and the current cycle. The SDK does not
                    cache this.
                  </p>
                  <Snippet
                    code={`await web2.transmission.getTransmissionUsage({ session, blackboxUrl })`}
                  />
                  {!session && <SessionNote />}
                  <ResultPanel error={usageError} result={usageResult} />
                  <Button variant="accent" onClick={handleUsage} disabled={usageLoading || !session}>
                    {usageLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Reading...
                      </>
                    ) : (
                      <>
                        <List className="h-4 w-4" /> Read usage
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
              <ConsoleLog logs={logs} />
            </div>
          </div>
        </Container>
      </div>
    </div>
  )
}

function ReadButton({
  label,
  loading,
  disabled,
  onClick,
}: {
  label: string
  loading: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <Button variant="outline" onClick={onClick} disabled={disabled}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {label}
    </Button>
  )
}

async function readTransmissions(
  action: ReadAction,
  session: Web2Session,
  blackboxUrl: string,
  secretId: string,
) {
  if (action === "list") {
    return web2.transmission.listTransmissions({ session, blackboxUrl })
  }
  if (action === "get") {
    return web2.transmission.getTransmission({
      session,
      blackboxUrl,
      secretId: Number(secretId),
    })
  }
  if (action === "history") {
    return web2.transmission.listTransmissionHistory({
      session,
      blackboxUrl,
      ...(secretId.trim() ? { secretId: Number(secretId) } : {}),
    })
  }
  if (action === "consent") {
    return web2.transmission.listConsentTransmissions({ session, blackboxUrl })
  }
  return web2.transmission.listIncomingTransmissions({ session, blackboxUrl })
}
