"use client"

/**
 * Web2 React Context
 *
 * Shares session state, principal info, SDK instance, and Ed25519 signer
 * across all pages so users can register on one page and use their session
 * on subsequent pages without re-entering credentials.
 *
 * The SDK is created only after the user confirms the Blackbox URL and
 * application key. Those values stay visible in a header on every page.
 *
 * State is stored in React context (in-memory) — it resets on page reload.
 */

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react"

import { createCiferSdk, type CiferSdk } from "cifer-sdk"
import type { Web2Session } from "cifer-sdk"
import type { StoredEd25519Signer } from "./ed25519"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Default Blackbox URL — change this to your deployment */
const DEFAULT_BLACKBOX_URL = "https://blackbox.cifersecurity.com"
// const DEFAULT_BLACKBOX_URL = "http://localhost:3010"

/** Blank key attributes calls to the default organization, cifer-hub. */
const DEFAULT_APPLICATION_KEY = ""

const inputClassName =
  "w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-[#00ff9d]/50 focus:outline-none focus:ring-1 focus:ring-[#00ff9d]/30 transition-colors"

// ---------------------------------------------------------------------------
// Context shape
// ---------------------------------------------------------------------------

interface Web2ContextValue {
  /** The CIFER SDK instance (null until initialized) */
  sdk: CiferSdk | null
  /** Whether the SDK is still initializing */
  sdkLoading: boolean
  /** SDK initialization error */
  sdkError: string

  /** The Blackbox URL used for the current SDK instance */
  blackboxUrl: string

  /** The application key used for the current SDK instance (blank = cifer-hub) */
  applicationKey: string

  /** The registered principal ID (set after registration) */
  principalId: string
  setPrincipalId: (id: string) => void

  /** The user's email (set during registration) */
  email: string
  setEmail: (email: string) => void

  /** The user's password (kept for key registration & permits) */
  password: string
  setPassword: (password: string) => void

  /** The Ed25519 signer (generated during key registration) */
  ed25519Signer: StoredEd25519Signer | null
  setEd25519Signer: (signer: StoredEd25519Signer | null) => void

  /** The active Web2 session (set after createManagedSession) */
  session: Web2Session | null
  setSession: (session: Web2Session | null) => void

  /**
   * Ref to the latest session — use `sessionRef.current` inside async
   * callbacks so you always read the *newest* session, even if the
   * callback was created with a stale closure.
   */
  sessionRef: React.RefObject<Web2Session | null>

  /** Shared log function */
  logs: string[]
  log: (message: string) => void
  clearLogs: () => void
}

const Web2Context = createContext<Web2ContextValue | null>(null)

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function Web2Provider({ children }: { children: React.ReactNode }) {
  // SDK state
  const [sdk, setSdk] = useState<CiferSdk | null>(null)
  const [sdkLoading, setSdkLoading] = useState(false)
  const [sdkError, setSdkError] = useState("")
  const [connected, setConnected] = useState(false)

  const [blackboxUrl, setBlackboxUrl] = useState(DEFAULT_BLACKBOX_URL)
  const [applicationKey, setApplicationKey] = useState(DEFAULT_APPLICATION_KEY)
  const [draftUrl, setDraftUrl] = useState(DEFAULT_BLACKBOX_URL)
  const [draftKey, setDraftKey] = useState(DEFAULT_APPLICATION_KEY)

  // User state
  const [principalId, setPrincipalId] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [ed25519Signer, setEd25519Signer] = useState<StoredEd25519Signer | null>(null)
  const [session, _setSession] = useState<Web2Session | null>(null)
  const sessionRef = useRef<Web2Session | null>(null)

  /** Update both React state (for UI reactivity) and the ref (for latest-value reads). */
  const setSession = useCallback((s: Web2Session | null) => {
    sessionRef.current = s
    _setSession(s)
  }, [])

  // Logs
  const [logs, setLogs] = useState<string[]>([])
  const log = useCallback((message: string) => {
    setLogs((prev) => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] ${message}`,
    ])
    console.log(`[Web2 Example] ${message}`)
  }, [])
  const clearLogs = useCallback(() => setLogs([]), [])

  const connect = useCallback(async () => {
    const url = draftUrl.trim()
    const key = draftKey.trim()
    if (!url) {
      setSdkError("Blackbox URL is required")
      return
    }

    setSdkLoading(true)
    setSdkError("")
    setSdk(null)
    try {
      log(`Initializing CIFER SDK (${url})...`)
      const sdkInstance = await createCiferSdk({
        blackboxUrl: url,
        applicationKey: key,
      })
      setBlackboxUrl(url)
      setApplicationKey(key)
      setSdk(sdkInstance)
      setConnected(true)
      log(key ? "SDK initialized with application key" : "SDK initialized with a blank application key")
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setSdkError(msg)
      log(`ERROR: Failed to initialize SDK: ${msg}`)
    } finally {
      setSdkLoading(false)
    }
  }, [draftKey, draftUrl, log])

  const disconnect = useCallback(() => {
    setConnected(false)
    setSdk(null)
    setSdkError("")
  }, [])

  const value = useMemo<Web2ContextValue>(
    () => ({
      sdk,
      sdkLoading,
      sdkError,
      blackboxUrl,
      applicationKey,
      principalId,
      setPrincipalId,
      email,
      setEmail,
      password,
      setPassword,
      ed25519Signer,
      setEd25519Signer,
      session,
      setSession,
      sessionRef,
      logs,
      log,
      clearLogs,
    }),
    [
      sdk,
      sdkLoading,
      sdkError,
      blackboxUrl,
      applicationKey,
      principalId,
      email,
      password,
      ed25519Signer,
      session,
      logs,
      log,
      clearLogs,
    ]
  )

  return (
    <Web2Context.Provider value={value}>
      {connected && sdk ? (
        <>
          <div className="sticky top-0 z-50 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
            <div className="max-w-6xl mx-auto px-4 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono">
              <span className="text-zinc-500">Blackbox</span>
              <span className="text-zinc-200 break-all">{blackboxUrl}</span>
              <span className="text-zinc-700">|</span>
              <span className="text-zinc-500">Application key</span>
              <span className="text-zinc-200 break-all">
                {applicationKey || "(blank)"}
              </span>
              <button
                type="button"
                onClick={disconnect}
                className="ml-auto text-zinc-400 hover:text-[#00ff9d] transition-colors"
              >
                Change
              </button>
            </div>
          </div>
          {children}
        </>
      ) : (
        <div className="page-bg min-h-screen flex items-center justify-center px-4">
          <form
            className="glow-card w-full max-w-lg p-8"
            onSubmit={(event) => {
              event.preventDefault()
              void connect()
            }}
          >
            <p className="text-sm font-mono text-zinc-500 mb-3 tracking-wider uppercase">
              cifer-sdk / examples
            </p>
            <h1 className="text-3xl font-bold text-white mb-2">
              Connect <span className="text-accent">SDK</span>
            </h1>
            <p className="text-sm text-zinc-400 mb-6">
              Confirm the Blackbox URL and application key before the example
              creates the SDK. A blank key uses cifer-hub.
            </p>

            <label className="block text-xs font-medium text-zinc-500 mb-1">
              Blackbox URL
            </label>
            <input
              value={draftUrl}
              onChange={(event) => setDraftUrl(event.target.value)}
              className={`${inputClassName} mb-4`}
              autoComplete="off"
              spellCheck={false}
            />

            <label className="block text-xs font-medium text-zinc-500 mb-1">
              Application key
            </label>
            <input
              value={draftKey}
              onChange={(event) => setDraftKey(event.target.value)}
              placeholder="blank uses cifer-hub"
              className={`${inputClassName} mb-4 font-mono`}
              autoComplete="off"
              spellCheck={false}
            />

            {sdkError && (
              <p className="text-sm text-red-400 mb-4">{sdkError}</p>
            )}

            <button
              type="submit"
              disabled={sdkLoading || !draftUrl.trim()}
              className="inline-flex items-center justify-center rounded-md bg-[#00ff9d] px-4 py-2 text-sm font-semibold text-[#09090b] disabled:opacity-50"
            >
              {sdkLoading ? "Connecting..." : "Connect"}
            </button>
          </form>
        </div>
      )}
    </Web2Context.Provider>
  )
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useWeb2(): Web2ContextValue {
  const ctx = useContext(Web2Context)
  if (!ctx) {
    throw new Error("useWeb2 must be used within a Web2Provider")
  }
  return ctx
}
