const fields = {
  apiKey: "NEXT_PUBLIC_FIREBASE_API_KEY",
  authDomain: "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  projectId: "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  storageBucket: "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  messagingSenderId: "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
  appId: "NEXT_PUBLIC_FIREBASE_APP_ID",
} as const

export type FirebaseWebConfig = {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
}

export function readFirebaseWebConfig(
  env?: Record<string, string | undefined>,
): FirebaseWebConfig {
  const resolved = env ?? {
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  }
  const config = {} as FirebaseWebConfig
  for (const [name, envName] of Object.entries(fields)) {
    const value = resolved[envName]?.trim() ?? ""
    if (!value) {
      throw new Error(`Missing ${envName} in examples/web2-integration/.env`)
    }
    config[name as keyof FirebaseWebConfig] = value
  }
  return config
}

export async function signInWithGoogleIdToken(): Promise<{
  idToken: string
  email: string | null
}> {
  const { initializeApp, getApps } = await import("firebase/app")
  const { getAuth, GoogleAuthProvider, signInWithPopup } = await import("firebase/auth")
  const app = getApps()[0] ?? initializeApp(readFirebaseWebConfig())
  const result = await signInWithPopup(getAuth(app), new GoogleAuthProvider())
  const credential = GoogleAuthProvider.credentialFromResult(result)
  const idToken = credential?.idToken
  if (!idToken) {
    throw new Error("Google did not return an ID token")
  }
  return { idToken, email: result.user.email }
}
