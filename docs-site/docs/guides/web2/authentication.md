---
sidebar_position: 1
---

# Account Management

Learn how to register, authenticate, manage sessions, recover passwords, and delete accounts in CIFER Web2 mode.

:::warning v1 auth will be removed
web2.auth v1 will be removed in March 2027. Use `web2.auth.v2`. The v1 functions stay callable until that removal. The list is under [v1 auth](#v1-auth) at the bottom of this page.
:::

## Overview

The `web2` namespace enables email + password registration for CIFER, removing the requirement for a blockchain wallet. This is ideal for:

- Server-side applications and backend services
- Traditional web apps that don't use wallets
- TEE (Trusted Execution Environment) integrations
- Onboarding users who aren't familiar with Web3

Under the hood, Web2 mode uses the same blackbox encryption pipeline as Web3 mode, but replaces wallet-based signing with **session-based signing** using ephemeral EOA keypairs.

```mermaid
sequenceDiagram
    participant App
    participant Blackbox

    App->>Blackbox: web2.auth.v2.register(email, password)
    Blackbox-->>App: principalId + OTP sent

    App->>Blackbox: web2.auth.v2.verifyEmail(email, otp)
    Blackbox-->>App: custody seed

    App->>Blackbox: createManagedSession(principalId, ed25519 signature)
    Blackbox-->>App: sessionToken + sessionAddress

    App->>Blackbox: encrypt/decrypt (session signer)
    Blackbox-->>App: encrypted/decrypted data
```

### Web2 vs Web3

| Feature | Web3 | Web2 |
|---------|------|------|
| **Auth** | EIP-1193 wallet (MetaMask, etc.) | Email + password. web2.auth.v2 returns the Ed25519 seed |
| **Chain ID** | Real chain ID (e.g. 8453) | `WEB2_CHAIN_ID = -1` (sentinel) |
| **Block freshness** | RPC `eth_blockNumber` | `Date.now()` (millisecond timestamp) |
| **Signer** | Wallet `personal_sign` | Session EOA `personal_sign` |
| **Secret creation** | On-chain transaction | `POST /web2/secret` API call |

## Web2 Client (Recommended)

The `web2.createClient()` factory creates a client that stores your `session`, `blackboxUrl`, and `readClient` internally. Once a session is created, all subsequent calls use it automatically — no need to pass `session` and `blackboxUrl` on every call.

```typescript
import { createCiferSdk, web2 } from 'cifer-sdk';

const sdk = await createCiferSdk({ blackboxUrl: 'https://blackbox.cifersecurity.com:3010', applicationKey: 'ck_your_organization_key' });

// Create a client with stored defaults
const client = web2.createClient({
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});

// Session is auto-stored after creation
await client.createManagedSession({
  principalId: 'your-principal-uuid',
  ed25519Signer: myEd25519Signer,
});

// All subsequent calls use the stored session automatically
const secret = await client.createSecret();
const encrypted = await client.payload.encryptPayload({
  secretId: secret.secretId,
  plaintext: 'Hello Web2!',
});
```

### Per-Call Overrides

Every client method accepts optional overrides for `session`, `blackboxUrl`, and `readClient`:

```typescript
// Use a different session for this one call
const secret = await client.createSecret({
  session: anotherSession,
});

// Override blackboxUrl for this call
const secret2 = await client.createSecret({
  blackboxUrl: 'https://other-blackbox.example.com:3010',
});
```

### Manual Session Management

You can also set the session manually:

```typescript
// Set session from external source
const session = web2.session.useExistingSessionKey({
  sessionPrivateKey: '0xabc123...',
});
client.setSession(session);
```

:::tip Stateless API
The original stateless `web2.*` functions (`web2.secret.createSecret()`, `web2.blackbox.payload.encryptPayload()`, etc.) remain available. Use them when you need full control or are managing multiple sessions.
:::

## Registration

`web2.auth.v2.register` sends an OTP. `web2.auth.v2.verifyEmail` returns the custody seed. There is no `registerKey` call.

```typescript
const reg = await web2.auth.v2.register({
  email: 'user@example.com',
  password: 'securePassword123',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const verified = await web2.auth.v2.verifyEmail({
  email: 'user@example.com',
  otp: '123456',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```

`verified.privateKey` is the lowercase 64-character seed. `verified.publicKey` is the lowercase 64-character public key. `verified.nodeRegistrationStatus` is `complete`, `partial`, `failed`, or `pending`. Store the seed with the principal id.

:::tip Resend OTP
`web2.auth.v2.resendOtp({ email, blackboxUrl })` sends another OTP. There is a 60-second cooldown.
:::

## Login

An existing account uses `web2.auth.v2.login`. The result is the same `CustodyKeyResult` as verify-email.

```typescript
const result = await web2.auth.v2.login({
  method: 'password',
  email: 'user@example.com',
  password: 'securePassword123',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```

Social login sends a provider token. `provider` is `'google'`, `'facebook'`, or `'apple'`. Set `email` only when the app has one to check.

```typescript
const social = await web2.auth.v2.login({
  method: 'social',
  provider: 'google',
  token: googleIdToken,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```

Social unlock after inactivity uses `web2.auth.v2.verifySocial`. Store `provider` and `token`. Reuse the token while it is unexpired. Blackbox only checks the token you send.

```typescript
const checked = await web2.auth.v2.verifySocial({
  provider: 'google',
  token: storedProviderToken,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```

## Ed25519 signer from the seed

The SDK uses a bring-your-own-library `Ed25519Signer`:

```typescript
interface Ed25519Signer {
  sign(message: Uint8Array): Promise<Uint8Array>;
  getPublicKey(): Uint8Array;
}
```

Build it from `privateKey` on the v2 result. Install `@noble/ed25519`.

```typescript
import * as ed from '@noble/ed25519';

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

const seed = hexToBytes(verified.privateKey);
const publicKey = await ed.getPublicKeyAsync(seed);
const ed25519Signer = {
  async sign(message: Uint8Array): Promise<Uint8Array> {
    return ed.signAsync(message, seed);
  },
  getPublicKey(): Uint8Array {
    return publicKey;
  },
};
```

Store the hex seed. The next login returns it again. A password reset returns a new one and the stored signer has to be replaced.

## Session Management

Sessions authenticate blackbox API calls. The SDK provides two modes.

### Managed Sessions (Recommended)

The SDK generates an ephemeral EOA keypair, authenticates via your Ed25519 key, and handles renewal automatically.

```typescript
const session = await web2.session.createManagedSession({
  principalId: 'your-principal-uuid',
  ed25519Signer: myEd25519Signer,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  ttl: 900, // Optional: session TTL in seconds (default: 15 min)
});

console.log('Session address:', session.sessionAddress);
console.log('Expires at:', session.expiresAt);
```

**Key properties of managed sessions:**

- `session.signer` -- The ephemeral EOA signer (used automatically by wrappers)
- `session.ensureValid()` -- Checks expiry with 60s skew, auto-renews if needed
- `session.renew()` -- Force-renew the session
- `session.isManaged` -- Always `true`

### Existing Session Key

For advanced use cases (e.g. TEE web front) where a session was already created externally:

```typescript
const session = web2.session.useExistingSessionKey({
  sessionPrivateKey: '0xabc123...', // Hex-encoded secp256k1 private key
  principalId: 'your-principal-uuid', // Optional
});
```

:::warning Cannot Renew
Sessions created with `useExistingSessionKey` cannot renew. Calling `session.renew()` will throw a `Web2SessionError`. The session must be recreated externally when it expires.
:::

## Password reset

`forgotPassword` sends an OTP. `resetPassword` returns the replacement seed.

```typescript
await web2.auth.v2.forgotPassword({
  email: 'user@example.com',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const reset = await web2.auth.v2.resetPassword({
  email: 'user@example.com',
  otp: '654321',
  newPassword: 'newSecurePassword456',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```

Build the signer from `reset.privateKey` and drop the previous seed.

## Account deletion

`web2.auth.v2.deleteAccount` takes a live session. The session signs the request. It is not a method on `web2.createClient()`.

```typescript
const deletion = await web2.auth.v2.deleteAccount({
  session,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

console.log(deletion.success, deletion.message);
```

After `success` is true, clear the stored seed and the session from the app.

## Error Handling

```typescript
import {
  Web2Error,
  Web2SessionError,
  Web2AuthError,
  isWeb2Error,
  isWeb2SessionError,
  isCiferError,
} from 'cifer-sdk';

try {
  await web2.auth.v2.login({ method: 'password', email, password, blackboxUrl });
} catch (error) {
  if (isWeb2SessionError(error)) {
    // Session expired or cannot be renewed
    console.log('Session error:', error.message);
    // Re-create the session
  } else if (error instanceof Web2AuthError) {
    // Registration, OTP, or password error
    console.log('Auth error:', error.message);
  } else if (isWeb2Error(error)) {
    // Generic Web2 error
    console.log('Web2 error:', error.code, error.message);
  } else if (isCiferError(error)) {
    // Any other CIFER SDK error
    console.log('CIFER error:', error.code, error.message);
  }
}
```

## Best Practices

1. **Use the Web2 Client** - Prefer `web2.createClient()` over individual stateless functions. The client stores your session and defaults, reducing boilerplate.
2. **Secure Your Ed25519 Key** - Store Ed25519 private keys securely (e.g. environment variables, HSMs, or secret managers). Never expose them in client-side code.
3. **Use Managed Sessions** - Prefer `createManagedSession()` over `useExistingSessionKey()` for automatic renewal and simpler lifecycle management.
4. **Let `ensureValid()` Handle Renewal** - The `web2.blackbox.*` wrappers and the Web2 client call `session.ensureValid()` automatically before each request.
5. **Read `nodeRegistrationStatus` on the v2 result** — `login`, `verifyEmail`, and `resetPassword` return it. v2 has no retry call.
6. **Respect rate limits** — `web2.auth.v2.resendOtp` and `web2.auth.v2.forgotPassword` have a 60-second cooldown.
7. **Clear the stored seed after deletion** — Remove the hex seed and the session after `web2.auth.v2.deleteAccount` returns `success: true`.

## v1 auth

web2.auth v1 will be removed in March 2027. Use `web2.auth.v2`.

These v1 functions stay callable until that removal:

| v1 | v2 replacement |
| --- | --- |
| `web2.auth.register` | `web2.auth.v2.register` |
| `web2.auth.verifyEmail` | `web2.auth.v2.verifyEmail` (returns the seed) |
| `web2.auth.registerKey` | none; verify-email and login return the seed |
| `web2.auth.resendOtp` | `web2.auth.v2.resendOtp` |
| `web2.auth.forgotPassword` | `web2.auth.v2.forgotPassword` |
| `web2.auth.resetPassword` | `web2.auth.v2.resetPassword` (returns the replacement seed) |
| `web2.auth.requestAccountDeletion` | `web2.auth.v2.deleteAccount({ session, blackboxUrl })` |
| `web2.auth.confirmAccountDeletion` | `web2.auth.v2.deleteAccount({ session, blackboxUrl })` |
| `web2.auth.retryNodeRegistration` | none; read `nodeRegistrationStatus` on the v2 result |
| `web2.auth.nodeRegistrationStatus` | none; read `nodeRegistrationStatus` on the v2 result |

`web2.auth.verifyCredentials` stays after March 2027. `web2.auth.v2.register` still creates email and password accounts, and a social account can later set a password with forgot-password. Social unlock uses `web2.auth.v2.verifySocial`.

## Next Steps

- [Secret Management (Web2)](/docs/guides/web2/secret-management) - Create and manage secrets
- [Text Encryption (Web2)](/docs/guides/web2/text-encryption) - Encrypt and decrypt text payloads
- [File Encryption (Web2)](/docs/guides/web2/file-encryption) - Encrypt and decrypt large files
- [Quick Start (Web2)](/docs/getting-started/quick-start-web2) - Concise end-to-end walkthrough
