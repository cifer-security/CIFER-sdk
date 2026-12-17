---
sidebar_position: 3
---

# Quick Start (Web2)

Get up and running with CIFER email-based encryption in 5 minutes — no blockchain wallet needed.

:::info Looking for Web3?
This guide covers **Web2** (email + password) usage. If you want to use CIFER with a **blockchain wallet**, see the [Quick Start (Web3)](/docs/getting-started/quick-start).
:::

:::tip Using AI Assistants?
Point your AI agent (ChatGPT, Claude, Cursor, etc.) to [`llm.txt`](/llm.txt) — a comprehensive plaintext reference designed for AI consumption. This helps agents understand the SDK and implement features more accurately.
:::

:::warning v1 auth will be removed
web2.auth v1 will be removed in March 2027. This page uses `web2.auth.v2`.
:::

## 1. Initialize the SDK and Create a Client

```typescript
import { createCiferSdk, web2 } from 'cifer-sdk';

const sdk = await createCiferSdk({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
});

// Create a Web2 client — stores session & defaults automatically
const client = web2.createClient({
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});

console.log('SDK ready');
```

`applicationKey` is required. It is your organization's public key. Blackbox uses it to attribute the calls from this instance. Omitting it, or passing a blank value, throws `ConfigError` before any Blackbox call. See [Organizations](/docs/getting-started/organizations).

:::tip Web2 Client
`web2.createClient()` stores `blackboxUrl`, `readClient`, and your session internally so you don't need to pass them on every call. This is the recommended way to use Web2 mode.
:::

## 2. Register and read the seed

```typescript
const reg = await web2.auth.v2.register({
  email: 'user@example.com',
  password: 'securePassword123',
  blackboxUrl: sdk.blackboxUrl,
});

const verified = await web2.auth.v2.verifyEmail({
  email: 'user@example.com',
  otp: '123456',
  blackboxUrl: sdk.blackboxUrl,
});
```

`verified.privateKey` is the lowercase 64-character seed. Store it. An existing account calls `web2.auth.v2.login` with `method: 'password'` and receives the same shape.

## 3. Build the signer from that seed

```bash
npm install @noble/ed25519
```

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

:::warning Store the seed
Save the hex seed in a secret manager. A later `web2.auth.v2.login` returns it again. `web2.auth.v2.resetPassword` returns a new seed and replaces this one.
:::

## 4. Create a Session

Sessions authenticate your API calls. Using the client, the session is stored automatically and used for all subsequent calls.

```typescript
await client.createManagedSession({
  principalId: verified.principalId,
  ed25519Signer,
});

console.log('Session address:', client.session!.sessionAddress);
```

## 5. Create a Secret, Encrypt, and Decrypt

```typescript
// Create a secret — no session or blackboxUrl needed!
const secret = await client.createSecret();

console.log('Secret ID:', secret.secretId);

// Encrypt
const encrypted = await client.payload.encryptPayload({
  secretId: secret.secretId,
  plaintext: 'Hello, quantum-resistant world!',
});

console.log('Encrypted:', encrypted.cifer);

// Decrypt
const decrypted = await client.payload.decryptPayload({
  secretId: secret.secretId,
  encryptedMessage: encrypted.encryptedMessage,
  cifer: encrypted.cifer,
});

console.log('Decrypted:', decrypted.decryptedMessage);
// Output: "Hello, quantum-resistant world!"
```

## Complete Example

Here's the full end-to-end flow using the Web2 client:

```typescript
import { createCiferSdk, web2 } from 'cifer-sdk';
import * as ed from '@noble/ed25519';

async function main() {
  const blackboxUrl = 'https://blackbox.cifersecurity.com:3010';

  // 1. Initialize SDK + Web2 client
  const sdk = await createCiferSdk({ blackboxUrl, applicationKey: 'ck_your_organization_key' });
  const client = web2.createClient({
    blackboxUrl,
    readClient: sdk.readClient,
  });

  // 2. Register and read the seed
  const reg = await web2.auth.v2.register({
    email: 'user@example.com',
    password: 'securePassword123',
    blackboxUrl: sdk.blackboxUrl,
  });

  const verified = await web2.auth.v2.verifyEmail({
    email: 'user@example.com',
    otp: '123456',
    blackboxUrl: sdk.blackboxUrl,
  });

  // 3. Build the signer from that seed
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

  // 4. Create session (auto-stored in client)
  await client.createManagedSession({
    principalId: verified.principalId,
    ed25519Signer,
  });

  // 5. Create secret + encrypt + decrypt (no session/blackboxUrl needed!)
  const secret = await client.createSecret();

  const encrypted = await client.payload.encryptPayload({
    secretId: secret.secretId,
    plaintext: 'Hello from Web2!',
  });

  const decrypted = await client.payload.decryptPayload({
    secretId: secret.secretId,
    encryptedMessage: encrypted.encryptedMessage,
    cifer: encrypted.cifer,
  });

  console.log('Round-trip successful:', decrypted.decryptedMessage);
}

main().catch(console.error);
```

<details>
<summary>Alternative: Stateless API (without client)</summary>

You can also use the stateless `web2.*` functions directly. This requires passing `session` and `blackboxUrl` on every call:

```typescript
// Create session
const session = await web2.session.createManagedSession({
  principalId: verified.principalId,
  ed25519Signer,
  blackboxUrl,
});

// Create secret — must pass session and blackboxUrl
const secret = await web2.secret.createSecret({ session, blackboxUrl });

// Encrypt — must pass session, blackboxUrl, and readClient
const encrypted = await web2.blackbox.payload.encryptPayload({
  session,
  secretId: secret.secretId,
  plaintext: 'Hello from Web2!',
  blackboxUrl,
  readClient: sdk.readClient,
});
```

</details>

## Next Steps

- [Account Management](/docs/guides/web2/authentication) - Registration, keys, sessions, password reset, and account deletion
- [Secret Management (Web2)](/docs/guides/web2/secret-management) - Delegates, permits, and more
- [Secret Transmissions (Web2)](/docs/guides/web2/transmissions) - Schedule one automatic ownership transfer
- [Text Encryption (Web2)](/docs/guides/web2/text-encryption) - Encrypt and decrypt text payloads
- [File Encryption (Web2)](/docs/guides/web2/file-encryption) - Encrypt and decrypt large files
- [Core Concepts](/docs/getting-started/concepts) - Understand secrets, delegation, and the encryption model
- [API Reference](/docs/api) - Complete API documentation
