# Local Payload Helpers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add three on-device helpers to `cifer-sdk`: `local.generateKeyPair`, `local.encryptPayload`, and `local.decryptPayload`.

**Architecture:** A new `local` namespace runs ML-KEM-768, HKDF-SHA256, and AES-256-GCM on the caller. `generateKeyPair` returns a base64 public key and a base64 private key. `encryptPayload` encrypts a UTF-8 string to a public key the caller already holds. `decryptPayload` opens that ciphertext with the matching private key. None of the three functions takes a URL, a secret id, or a chain id, and none of them imports the Blackbox client. The AES step inside these helpers encrypts only that short string (a message, or `base64` of a 32-byte data key). The app encrypts file bytes with its own platform AES and passes `base64(dek)` as `plaintext`.

**Tech Stack:** TypeScript ESM + CJS dual build, Vitest, `mlkem@2.5.0` (exact, the version installed in CIFER-blackbox), `@noble/ciphers@^1.3.0`, existing `@noble/hashes@^1.4.0`. Repo root: `/Users/mohsinriaz/Mohsin/Development/Netick/L2/cifer/CIFER-sdk`.

This plan keeps the payload slice of `docs/superpowers/plans/2026-09-29-sdk-local-encryption.md` and drops everything that talks to Blackbox or encrypts file bytes.

## Global Constraints

- Wire format matches `CIFER-blackbox/app/src/utils/cryptoHelpers.ts` `postQuantumEncrypt` / `postQuantumDecrypt`:
  - `cifer` bytes are `kemCiphertext || authTag`
  - `kemCiphertext` is 1088 bytes, `authTag` is 16 bytes, decoded `cifer` is 1104 bytes
  - `encryptedMessage` is the AES-GCM ciphertext with the tag removed
  - plaintext is the UTF-8 bytes of the string passed in
  - HKDF-SHA256: `ikm = sharedSecret`, `salt = ''` (zero-length; HKDF expands that to 32 zero bytes), `info = 'cifer-aes-gcm-key-iv'`, length 44; AES key is the first 32 bytes, IV is the last 12
- HKDF golden vector, IKM = 32 bytes of `0x11`: key `4a6e49943df9e345e233929093a0241a251f2a17056108d13b3405de5640045e`, IV `6133c008b1ae1b0ae049a593`. This matches Node `hkdfSync('sha256', ikm, '', 'cifer-aes-gcm-key-iv', 44)`.
- `encryptPayload` `outputFormat` defaults to `'hex'`. Hex fields are `0x` plus lowercase hex. `decryptPayload` `inputFormat` defaults to `'hex'`.
- Pass `outputFormat: 'base64'` when wrapping a data key. `plaintext` is the base64 string of the 32-byte DEK, not the raw DEK bytes. Decrypt returns that same base64 string.
- Dependency pin: `"mlkem": "2.5.0"` with no caret. CIFER-blackbox resolves `mlkem@2.5.0`. A caret range can resolve to 2.7.0. Use `new MlKem768()`, `generateKeyPair()`, `encap`, and `decap`.
- Public key must decode to exactly 1184 bytes. Otherwise throw `EncryptionError`.
- Private key must decode to exactly 2400 bytes. Otherwise throw `DecryptionError`.
- Public API is exactly three functions, imported as `import { local } from 'cifer-sdk'`:
  - `local.generateKeyPair(): Promise<{ publicKey: string; privateKey: string }>`
  - `local.encryptPayload(params): Promise<{ cifer: string; encryptedMessage: string; outputFormat: 'hex' | 'base64' }>`
  - `local.decryptPayload(params): Promise<{ plaintext: string }>`
- Do not export `encryptUtf8`, `decryptBuffer`, `bytesToBase64`, `deriveAesKeyAndIv`, or the size constants from `local`.
- Parameter objects contain `publicKey` or `privateKey`, the string or ciphertext fields, and the format field. They do not contain `blackboxUrl`, `secretId`, `chainId`, `signer`, `session`, or `readClient`.
- Do not import from `src/blackbox/`, `src/web2/`, `src/fileVault/`, or `src/internal/config/`. `EncryptionError` and `DecryptionError` from `src/internal/errors/index.ts` are allowed. They do not read a URL.
- A zero-length `encryptedMessage` is valid and decrypts to `''`.
- A wrong private key, a failed `decap`, and a failed AES-GCM tag check all throw `DecryptionError` with message `Decryption failed`. Do not put key bytes or the shared secret in the error message.
- Encrypt failures throw `EncryptionError`. Decrypt failures throw `DecryptionError`.
- Do not log plaintext, public keys, private keys, shared secrets, AES keys, or IVs.
- Do not change `blackbox.payload.encryptPayload` or `blackbox.payload.decryptPayload`.
- Node engine stays `>=18`. Use `@noble/ciphers` 1.x. Do not bump `@noble/hashes` to 2.x.
- Noble imports match this repo: `import { hkdf } from '@noble/hashes/hkdf'`, `import { sha256 } from '@noble/hashes/sha256'`, `import { gcm } from '@noble/ciphers/aes'`.

## Out of scope

- `local.encryptFile`, `local.decryptFile`, chunk zips, and `fflate`.
- `fileVault.sealFile`, `fileVault.openFile`, and any helper that calls `fetchSecretPublicKey` or a Blackbox job.
- Edits under `CIFER-blackbox/`.
- CCE1, Expo file URIs, and the app's bulk AES. The app chooses `node:crypto`, WebCrypto, or a native module for file bytes.
- A `package.json` `"./local"` subpath. Callers import `{ local }` from `cifer-sdk`.

## File structure

- Create: `src/local/encoding.ts` — base64 and `0x` hex, no Node `Buffer` requirement
- Create: `src/local/derive.ts` — HKDF key and IV
- Create: `src/local/encrypt.ts` — string hybrid encrypt
- Create: `src/local/keys.ts` — ML-KEM-768 `generateKeyPair`
- Create: `src/local/decrypt.ts` — string hybrid decrypt
- Create: `src/local/index.ts` — public barrel of the three functions and their types
- Create: `tests/local-encrypt.test.ts`
- Create: `tests/local-keys.test.ts`
- Create: `tests/local-decrypt.test.ts`
- Create: `docs-site/docs/guides/local-encryption.md`
- Modify: `package.json` dependencies
- Modify: `src/index.ts` — `export * as local`
- Modify: `docs-site/sidebars.js`
- Modify: `docs-site/docs/guides/web2/text-encryption.md`
- Modify: `docs-site/docs/guides/web3/text-encryption.md`
- Modify: `etc/cifer-sdk.api.md` via `npm run docs:api-report`

---

### Task 1: Encoding and HKDF

**Files:**
- Modify: `package.json` dependencies
- Create: `src/local/encoding.ts`
- Create: `src/local/derive.ts`
- Test: `tests/local-encrypt.test.ts`

**Interfaces:**
- Produces:
  - `bytesToBase64(bytes: Uint8Array): string`
  - `base64ToBytes(value: string): Uint8Array`
  - `bytesToPrefixedHex(bytes: Uint8Array): string`
  - `deriveAesKeyAndIv(sharedSecret: Uint8Array): { aesKey: Uint8Array; iv: Uint8Array }`

- [ ] **Step 1: Add dependencies**

In `package.json` `dependencies`, keep `@noble/hashes` and add:

```json
"@noble/ciphers": "^1.3.0",
"mlkem": "2.5.0"
```

Run: `npm install`
Expected: lockfile updates, install exits 0. `npm ls mlkem` prints `mlkem@2.5.0`.

- [ ] **Step 2: Write the failing HKDF test**

Create `tests/local-encrypt.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { deriveAesKeyAndIv } from '../src/local/derive.js';
import { bytesToBase64, bytesToPrefixedHex, base64ToBytes } from '../src/local/encoding.js';

describe('local encoding and HKDF', () => {
  it('matches the Blackbox HKDF vector for 32 bytes of 0x11', () => {
    const ikm = new Uint8Array(32).fill(0x11);
    const { aesKey, iv } = deriveAesKeyAndIv(ikm);
    expect(bytesToPrefixedHex(aesKey)).toBe(
      '0x4a6e49943df9e345e233929093a0241a251f2a17056108d13b3405de5640045e',
    );
    expect(bytesToPrefixedHex(iv)).toBe('0x6133c008b1ae1b0ae049a593');
  });

  it('round-trips base64 including a zero byte', () => {
    const bytes = new Uint8Array([0, 255, 16]);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npx vitest run tests/local-encrypt.test.ts`
Expected: FAIL, cannot find `../src/local/derive.js`.

- [ ] **Step 4: Implement encoding and HKDF**

Create `src/local/encoding.ts`:

```ts
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += ALPHABET[(triple >> 18) & 63];
    out += ALPHABET[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? ALPHABET[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? ALPHABET[triple & 63] : '=';
  }
  return out;
}

export function base64ToBytes(value: string): Uint8Array {
  if (value.length % 4 !== 0) {
    throw new Error('Invalid base64');
  }
  const cleaned = value.replace(/=+$/, '');
  const len = cleaned.length;
  const outLen = (len * 3) >> 2;
  const out = new Uint8Array(outLen);
  let j = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = ALPHABET.indexOf(cleaned[i] ?? '');
    const c1 = ALPHABET.indexOf(cleaned[i + 1] ?? '');
    const c2 = i + 2 < len ? ALPHABET.indexOf(cleaned[i + 2] ?? '') : 0;
    const c3 = i + 3 < len ? ALPHABET.indexOf(cleaned[i + 3] ?? '') : 0;
    if (c0 < 0 || c1 < 0 || (i + 2 < len && c2 < 0) || (i + 3 < len && c3 < 0)) {
      throw new Error('Invalid base64');
    }
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[j++] = (triple >> 16) & 255;
    if (i + 2 < len) out[j++] = (triple >> 8) & 255;
    if (i + 3 < len) out[j++] = triple & 255;
  }
  return out;
}

export function bytesToPrefixedHex(bytes: Uint8Array): string {
  let hex = '0x';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}
```

Create `src/local/derive.ts`:

```ts
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';

const INFO = new TextEncoder().encode('cifer-aes-gcm-key-iv');

export function deriveAesKeyAndIv(sharedSecret: Uint8Array): { aesKey: Uint8Array; iv: Uint8Array } {
  const out = hkdf(sha256, sharedSecret, new Uint8Array(0), INFO, 44);
  return { aesKey: out.slice(0, 32), iv: out.slice(32, 44) };
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run tests/local-encrypt.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/local/encoding.ts src/local/derive.ts tests/local-encrypt.test.ts
git commit -m "feat(sdk): add Blackbox-compatible HKDF and byte encoding"
```

---

### Task 2: Local payload encrypt

**Files:**
- Create: `src/local/encrypt.ts`
- Create: `src/local/index.ts`
- Modify: `src/index.ts` (insert the `local` export immediately after the `blackbox` namespace export)
- Modify: `tests/local-encrypt.test.ts`

**Interfaces:**
- Consumes: `bytesToBase64`, `base64ToBytes`, `bytesToPrefixedHex`, `deriveAesKeyAndIv`
- Produces:

```ts
export const KEM_CIPHERTEXT_BYTES = 1088;
export const AUTH_TAG_BYTES = 16;
export const CIFER_BYTES = 1104;
export const ML_KEM_768_PUBLIC_KEY_BYTES = 1184;

export interface LocalEncryptPayloadParams {
  publicKey: string;
  plaintext: string;
  outputFormat?: 'hex' | 'base64';
}

export interface LocalEncryptPayloadResult {
  cifer: string;
  encryptedMessage: string;
  outputFormat: 'hex' | 'base64';
}

export function encryptPayload(params: LocalEncryptPayloadParams): Promise<LocalEncryptPayloadResult>;
```

`encryptUtf8` stays in `encrypt.ts`. `src/local/index.ts` exports `encryptPayload` and the two param types. It does not export `encryptUtf8` or the constants.

- [ ] **Step 1: Write the failing Blackbox-oracle test**

Append to `tests/local-encrypt.test.ts`:

```ts
import { createDecipheriv, hkdfSync } from 'node:crypto';
import { MlKem768 } from 'mlkem';
import { EncryptionError } from '../src/internal/errors/index.js';
import { encryptPayload } from '../src/local/encrypt.js';

const KEM_CIPHERTEXT_BYTES = 1088;
const CIFER_BYTES = 1104;

async function blackboxDecrypt(
  privateKeyB64: string,
  cifer: string,
  encryptedMessage: string,
  inputFormat: 'hex' | 'base64',
): Promise<string> {
  const decode = (value: string) => {
    if (inputFormat === 'base64') return Buffer.from(value, 'base64');
    const hex = value.startsWith('0x') || value.startsWith('0X') ? value.slice(2) : value;
    return Buffer.from(hex, 'hex');
  };
  const ciferBuf = decode(cifer);
  if (ciferBuf.length !== CIFER_BYTES) throw new Error(`cifer length ${ciferBuf.length}`);
  const kem = new MlKem768();
  const shared = await kem.decap(ciferBuf.subarray(0, KEM_CIPHERTEXT_BYTES), Buffer.from(privateKeyB64, 'base64'));
  const derived = Buffer.from(hkdfSync('sha256', Buffer.from(shared), '', 'cifer-aes-gcm-key-iv', 44));
  const decipher = createDecipheriv('aes-256-gcm', derived.subarray(0, 32), derived.subarray(32, 44));
  decipher.setAuthTag(ciferBuf.subarray(KEM_CIPHERTEXT_BYTES));
  return Buffer.concat([decipher.update(decode(encryptedMessage)), decipher.final()]).toString('utf8');
}

describe('local payload encrypt', () => {
  it('default hex output decrypts with the Blackbox Node algorithm', async () => {
    const kem = new MlKem768();
    const [pk, sk] = await kem.generateKeyPair();
    const publicKey = Buffer.from(pk).toString('base64');
    const privateKey = Buffer.from(sk).toString('base64');
    const plaintext = 'hello_with_underscore_🔒';

    const encrypted = await encryptPayload({ publicKey, plaintext });

    expect(encrypted.outputFormat).toBe('hex');
    expect(encrypted.cifer.startsWith('0x')).toBe(true);
    expect(Buffer.from(encrypted.cifer.slice(2), 'hex')).toHaveLength(CIFER_BYTES);
    expect('blackboxUrl' in encrypted).toBe(false);
    await expect(blackboxDecrypt(privateKey, encrypted.cifer, encrypted.encryptedMessage, 'hex')).resolves.toBe(plaintext);
  });

  it('base64 output decrypts a wrapped base64 DEK', async () => {
    const kem = new MlKem768();
    const [pk, sk] = await kem.generateKeyPair();
    const dek = Buffer.alloc(32, 0x42).toString('base64');
    const encrypted = await encryptPayload({
      publicKey: Buffer.from(pk).toString('base64'),
      plaintext: dek,
      outputFormat: 'base64',
    });
    expect(Buffer.from(encrypted.cifer, 'base64')).toHaveLength(CIFER_BYTES);
    expect(Buffer.from(encrypted.encryptedMessage, 'base64')).toHaveLength(dek.length);
    await expect(
      blackboxDecrypt(Buffer.from(sk).toString('base64'), encrypted.cifer, encrypted.encryptedMessage, 'base64'),
    ).resolves.toBe(dek);
  });

  it('rejects a public key that is not 1184 bytes', async () => {
    await expect(encryptPayload({ publicKey: Buffer.from([1, 2, 3]).toString('base64'), plaintext: 'x' })).rejects.toBeInstanceOf(EncryptionError);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/local-encrypt.test.ts`
Expected: FAIL, `encryptPayload` is not exported.

- [ ] **Step 3: Implement payload encrypt**

Create `src/local/encrypt.ts`:

```ts
import { gcm } from '@noble/ciphers/aes';
import { MlKem768 } from 'mlkem';
import type { OutputFormat } from '../types/common.js';
import { EncryptionError } from '../internal/errors/index.js';
import { deriveAesKeyAndIv } from './derive.js';
import { base64ToBytes, bytesToBase64, bytesToPrefixedHex } from './encoding.js';

export const KEM_CIPHERTEXT_BYTES = 1088;
export const AUTH_TAG_BYTES = 16;
export const CIFER_BYTES = KEM_CIPHERTEXT_BYTES + AUTH_TAG_BYTES;
export const ML_KEM_768_PUBLIC_KEY_BYTES = 1184;

export interface LocalEncryptPayloadParams {
  /** Base64 ML-KEM-768 public key. Raw length 1184. The caller supplies it. */
  publicKey: string;
  /** UTF-8 string. A DEK wrap passes base64(DEK), not raw bytes. */
  plaintext: string;
  /** Default 'hex'. Use 'base64' when wrapping a data key. */
  outputFormat?: OutputFormat;
}

export interface LocalEncryptPayloadResult {
  cifer: string;
  encryptedMessage: string;
  outputFormat: OutputFormat;
}

function encodeField(bytes: Uint8Array, outputFormat: OutputFormat): string {
  return outputFormat === 'base64' ? bytesToBase64(bytes) : bytesToPrefixedHex(bytes);
}

export async function encryptUtf8(publicKey: string, plaintext: string): Promise<{ cifer: Uint8Array; ciphertext: Uint8Array }> {
  let recipientPublicKey: Uint8Array;
  try {
    recipientPublicKey = base64ToBytes(publicKey);
  } catch (err) {
    throw new EncryptionError('Public key is not valid base64', err instanceof Error ? err : undefined);
  }
  if (recipientPublicKey.length !== ML_KEM_768_PUBLIC_KEY_BYTES) {
    throw new EncryptionError(`Public key must be ${ML_KEM_768_PUBLIC_KEY_BYTES} bytes, got ${recipientPublicKey.length}`);
  }

  const kem = new MlKem768();
  let kemCiphertext: Uint8Array;
  let sharedSecret: Uint8Array;
  try {
    [kemCiphertext, sharedSecret] = await kem.encap(recipientPublicKey);
  } catch (err) {
    throw new EncryptionError('Encryption failed', err instanceof Error ? err : undefined);
  }
  const { aesKey, iv } = deriveAesKeyAndIv(sharedSecret);
  const sealed = gcm(aesKey, iv).encrypt(new TextEncoder().encode(plaintext));
  const tagOffset = sealed.length - AUTH_TAG_BYTES;
  const cifer = new Uint8Array(CIFER_BYTES);
  cifer.set(kemCiphertext, 0);
  cifer.set(sealed.subarray(tagOffset), KEM_CIPHERTEXT_BYTES);
  return { cifer, ciphertext: sealed.subarray(0, tagOffset) };
}

export async function encryptPayload(params: LocalEncryptPayloadParams): Promise<LocalEncryptPayloadResult> {
  const outputFormat = params.outputFormat ?? 'hex';
  if (outputFormat !== 'hex' && outputFormat !== 'base64') {
    throw new EncryptionError('outputFormat must be "hex" or "base64"');
  }
  const { cifer, ciphertext } = await encryptUtf8(params.publicKey, params.plaintext);
  return {
    cifer: encodeField(cifer, outputFormat),
    encryptedMessage: encodeField(ciphertext, outputFormat),
    outputFormat,
  };
}
```

Create `src/local/index.ts`:

```ts
export { encryptPayload } from './encrypt.js';
export type { LocalEncryptPayloadParams, LocalEncryptPayloadResult } from './encrypt.js';
```

In `src/index.ts`, immediately after `export * as blackbox from './blackbox/index.js';`, add:

```ts
/**
 * On-device ML-KEM-768 helpers.
 *
 * @remarks
 * These functions run on the caller. They do not take `blackboxUrl`, `secretId`,
 * or `chainId`, and they do not fetch or register a key.
 *
 * @public
 */
export * as local from './local/index.js';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/local-encrypt.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/local/encrypt.ts src/local/index.ts src/index.ts tests/local-encrypt.test.ts
git commit -m "feat(sdk): encrypt a local ML-KEM payload without calling Blackbox"
```

---

### Task 3: ML-KEM-768 keypair

**Files:**
- Create: `src/local/keys.ts`
- Modify: `src/local/index.ts`
- Test: `tests/local-keys.test.ts`

**Interfaces:**
- Consumes: `bytesToBase64` from `encoding.ts`, `ML_KEM_768_PUBLIC_KEY_BYTES` from `encrypt.ts`, `EncryptionError`, `MlKem768` from `mlkem@2.5.0`
- Produces:

```ts
export const ML_KEM_768_PRIVATE_KEY_BYTES = 2400;

export interface MlKem768KeyPair {
  /** Base64. Raw length 1184. */
  publicKey: string;
  /** Base64. Raw length 2400. */
  privateKey: string;
}

export function generateKeyPair(): Promise<MlKem768KeyPair>;
```

Do not redefine `ML_KEM_768_PUBLIC_KEY_BYTES`. Import it from `./encrypt.js`. `generateKeyPair` takes no arguments. It does not accept a seed.

- [ ] **Step 1: Write the failing keypair test**

Create `tests/local-keys.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { base64ToBytes } from '../src/local/encoding.js';
import { ML_KEM_768_PUBLIC_KEY_BYTES } from '../src/local/encrypt.js';
import { generateKeyPair, ML_KEM_768_PRIVATE_KEY_BYTES } from '../src/local/keys.js';

describe('local ML-KEM-768 keypair', () => {
  it('returns a 1184-byte public key and a 2400-byte private key', async () => {
    const keys = await generateKeyPair();
    expect(base64ToBytes(keys.publicKey)).toHaveLength(ML_KEM_768_PUBLIC_KEY_BYTES);
    expect(base64ToBytes(keys.privateKey)).toHaveLength(ML_KEM_768_PRIVATE_KEY_BYTES);
    expect(keys.publicKey).not.toBe(keys.privateKey);
  });

  it('returns a different pair on each call', async () => {
    const first = await generateKeyPair();
    const second = await generateKeyPair();
    expect(first.publicKey).not.toBe(second.publicKey);
    expect(first.privateKey).not.toBe(second.privateKey);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/local-keys.test.ts`
Expected: FAIL, cannot find `../src/local/keys.js`.

- [ ] **Step 3: Implement generateKeyPair**

Create `src/local/keys.ts`:

```ts
import { MlKem768 } from 'mlkem';
import { EncryptionError } from '../internal/errors/index.js';
import { bytesToBase64 } from './encoding.js';
import { ML_KEM_768_PUBLIC_KEY_BYTES } from './encrypt.js';

export const ML_KEM_768_PRIVATE_KEY_BYTES = 2400;

export interface MlKem768KeyPair {
  /** Base64. Raw length 1184. */
  publicKey: string;
  /** Base64. Raw length 2400. */
  privateKey: string;
}

export async function generateKeyPair(): Promise<MlKem768KeyPair> {
  const kem = new MlKem768();
  const [publicKey, privateKey] = await kem.generateKeyPair();
  if (publicKey.length !== ML_KEM_768_PUBLIC_KEY_BYTES || privateKey.length !== ML_KEM_768_PRIVATE_KEY_BYTES) {
    throw new EncryptionError(
      `ML-KEM-768 keypair size mismatch: public ${publicKey.length}, private ${privateKey.length}`,
    );
  }
  return {
    publicKey: bytesToBase64(publicKey),
    privateKey: bytesToBase64(privateKey),
  };
}
```

Append to `src/local/index.ts`:

```ts
export { generateKeyPair } from './keys.js';
export type { MlKem768KeyPair } from './keys.js';
```

Do not export `ML_KEM_768_PRIVATE_KEY_BYTES` from the barrel.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/local-keys.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
git add src/local/keys.ts src/local/index.ts tests/local-keys.test.ts
git commit -m "feat(sdk): generate a local ML-KEM-768 keypair"
```

---

### Task 4: Local payload decrypt

**Files:**
- Modify: `src/local/encoding.ts` (add `prefixedHexToBytes`)
- Create: `src/local/decrypt.ts`
- Modify: `src/local/index.ts`
- Test: `tests/local-decrypt.test.ts`

**Interfaces:**
- Consumes: `generateKeyPair`, `encryptPayload`, `deriveAesKeyAndIv`, `base64ToBytes`, `CIFER_BYTES`, `KEM_CIPHERTEXT_BYTES`, `AUTH_TAG_BYTES`, `ML_KEM_768_PRIVATE_KEY_BYTES`, `DecryptionError`
- Produces: `prefixedHexToBytes` stays inside `encoding.ts` and is not exported from `local`. `decryptBuffer` stays inside `decrypt.ts` and is not exported from `local`.

```ts
export interface LocalDecryptPayloadParams {
  /** Base64 ML-KEM-768 private key. Raw length 2400. */
  privateKey: string;
  cifer: string;
  encryptedMessage: string;
  /** Default 'hex', matching encryptPayload outputFormat default. */
  inputFormat?: 'hex' | 'base64';
}

export interface LocalDecryptPayloadResult {
  plaintext: string;
}

export function decryptPayload(params: LocalDecryptPayloadParams): Promise<LocalDecryptPayloadResult>;
```

`@noble/ciphers` `gcm(key, iv).decrypt` expects ciphertext with the 16-byte tag appended. `encryptPayload` stores that tag at the end of `cifer` and stores the tag-stripped ciphertext in `encryptedMessage`. Rebuild `ciphertext || authTag` before `decrypt`.

- [ ] **Step 1: Write the failing decrypt test**

Create `tests/local-decrypt.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { decryptPayload } from '../src/local/decrypt.js';
import { encryptPayload } from '../src/local/encrypt.js';
import { generateKeyPair } from '../src/local/keys.js';
import { DecryptionError } from '../src/internal/errors/index.js';

describe('local payload decrypt', () => {
  it('round-trips the default hex output', async () => {
    const { publicKey, privateKey } = await generateKeyPair();
    const plaintext = 'hello_with_underscore_🔒';
    const encrypted = await encryptPayload({ publicKey, plaintext });
    const opened = await decryptPayload({
      privateKey,
      cifer: encrypted.cifer,
      encryptedMessage: encrypted.encryptedMessage,
    });
    expect(opened.plaintext).toBe(plaintext);
  });

  it('round-trips base64 output, including an empty string', async () => {
    const { publicKey, privateKey } = await generateKeyPair();
    const dek = Buffer.alloc(32, 0x42).toString('base64');
    const encrypted = await encryptPayload({ publicKey, plaintext: dek, outputFormat: 'base64' });
    await expect(
      decryptPayload({
        privateKey,
        cifer: encrypted.cifer,
        encryptedMessage: encrypted.encryptedMessage,
        inputFormat: 'base64',
      }),
    ).resolves.toEqual({ plaintext: dek });

    const empty = await encryptPayload({ publicKey, plaintext: '', outputFormat: 'base64' });
    await expect(
      decryptPayload({
        privateKey,
        cifer: empty.cifer,
        encryptedMessage: empty.encryptedMessage,
        inputFormat: 'base64',
      }),
    ).resolves.toEqual({ plaintext: '' });
  });

  it('rejects a different private key and a short private key', async () => {
    const alice = await generateKeyPair();
    const bob = await generateKeyPair();
    const encrypted = await encryptPayload({ publicKey: alice.publicKey, plaintext: 'secret' });
    await expect(
      decryptPayload({ privateKey: bob.privateKey, cifer: encrypted.cifer, encryptedMessage: encrypted.encryptedMessage }),
    ).rejects.toBeInstanceOf(DecryptionError);
    await expect(
      decryptPayload({
        privateKey: Buffer.from([1, 2, 3]).toString('base64'),
        cifer: encrypted.cifer,
        encryptedMessage: encrypted.encryptedMessage,
      }),
    ).rejects.toBeInstanceOf(DecryptionError);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/local-decrypt.test.ts`
Expected: FAIL, `decryptPayload` is not exported.

- [ ] **Step 3: Implement hex decode and payload decrypt**

Append to `src/local/encoding.ts`:

```ts
export function prefixedHexToBytes(value: string): Uint8Array {
  const hex = value.startsWith('0x') || value.startsWith('0X') ? value.slice(2) : value;
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error('Invalid hex');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}
```

Create `src/local/decrypt.ts`:

```ts
import { gcm } from '@noble/ciphers/aes';
import { MlKem768 } from 'mlkem';
import type { InputFormat } from '../types/common.js';
import { DecryptionError } from '../internal/errors/index.js';
import { AUTH_TAG_BYTES, CIFER_BYTES, KEM_CIPHERTEXT_BYTES } from './encrypt.js';
import { deriveAesKeyAndIv } from './derive.js';
import { base64ToBytes, prefixedHexToBytes } from './encoding.js';
import { ML_KEM_768_PRIVATE_KEY_BYTES } from './keys.js';

export interface LocalDecryptPayloadParams {
  /** Base64 ML-KEM-768 private key. Raw length 2400. */
  privateKey: string;
  cifer: string;
  encryptedMessage: string;
  /** Default 'hex', matching encryptPayload outputFormat default. */
  inputFormat?: InputFormat;
}

export interface LocalDecryptPayloadResult {
  plaintext: string;
}

function decodeField(value: string, inputFormat: InputFormat): Uint8Array {
  try {
    return inputFormat === 'base64' ? base64ToBytes(value) : prefixedHexToBytes(value);
  } catch (err) {
    throw new DecryptionError('Ciphertext is not valid ' + inputFormat, err instanceof Error ? err : undefined);
  }
}

function decodePrivateKey(privateKey: string): Uint8Array {
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(privateKey);
  } catch (err) {
    throw new DecryptionError('Private key is not valid base64', err instanceof Error ? err : undefined);
  }
  if (bytes.length !== ML_KEM_768_PRIVATE_KEY_BYTES) {
    throw new DecryptionError(`Private key must be ${ML_KEM_768_PRIVATE_KEY_BYTES} bytes, got ${bytes.length}`);
  }
  return bytes;
}

export async function decryptBuffer(privateKey: string, cifer: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array> {
  if (cifer.length !== CIFER_BYTES) {
    throw new DecryptionError(`Invalid CIFER: expected ${CIFER_BYTES} bytes, got ${cifer.length} bytes`);
  }
  const kemCiphertext = cifer.subarray(0, KEM_CIPHERTEXT_BYTES);
  const authTag = cifer.subarray(KEM_CIPHERTEXT_BYTES);
  const secretKey = decodePrivateKey(privateKey);
  const kem = new MlKem768();
  let sharedSecret: Uint8Array;
  try {
    sharedSecret = await kem.decap(kemCiphertext, secretKey);
  } catch (err) {
    throw new DecryptionError('Decryption failed', err instanceof Error ? err : undefined);
  }
  const { aesKey, iv } = deriveAesKeyAndIv(sharedSecret);
  const sealed = new Uint8Array(ciphertext.length + AUTH_TAG_BYTES);
  sealed.set(ciphertext, 0);
  sealed.set(authTag, ciphertext.length);
  try {
    return gcm(aesKey, iv).decrypt(sealed);
  } catch (err) {
    throw new DecryptionError('Decryption failed', err instanceof Error ? err : undefined);
  }
}

export async function decryptPayload(params: LocalDecryptPayloadParams): Promise<LocalDecryptPayloadResult> {
  const inputFormat = params.inputFormat ?? 'hex';
  if (inputFormat !== 'hex' && inputFormat !== 'base64') {
    throw new DecryptionError('inputFormat must be "hex" or "base64"');
  }
  const cifer = decodeField(params.cifer, inputFormat);
  const ciphertext = decodeField(params.encryptedMessage, inputFormat);
  const plain = await decryptBuffer(params.privateKey, cifer, ciphertext);
  return { plaintext: new TextDecoder().decode(plain) };
}
```

Append to `src/local/index.ts`:

```ts
export { decryptPayload } from './decrypt.js';
export type { LocalDecryptPayloadParams, LocalDecryptPayloadResult } from './decrypt.js';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/local-decrypt.test.ts tests/local-encrypt.test.ts tests/local-keys.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/local/encoding.ts src/local/decrypt.ts src/local/index.ts tests/local-decrypt.test.ts
git commit -m "feat(sdk): decrypt a local ML-KEM payload without calling Blackbox"
```

---

### Task 5: Docs and API report

**Files:**
- Create: `docs-site/docs/guides/local-encryption.md`
- Modify: `docs-site/sidebars.js` (insert the doc id after the Web2 Guides category, before API Reference)
- Modify: `docs-site/docs/guides/web2/text-encryption.md`
- Modify: `docs-site/docs/guides/web3/text-encryption.md`
- Modify: `src/index.ts` feature list and the `local` export remarks
- Modify: `etc/cifer-sdk.api.md` by running the extractor

**Interfaces:**
- Consumes: `local.generateKeyPair`, `local.encryptPayload`, `local.decryptPayload`

- [ ] **Step 1: Write the guide**

Create `docs-site/docs/guides/local-encryption.md`:

````md
---
title: Local Encryption
---

# Local Encryption

`local.generateKeyPair`, `local.encryptPayload`, and `local.decryptPayload` run on the device. They do not take a Blackbox URL, a secret id, or a chain id. They do not fetch or register a key. The caller supplies the public or private key.

`blackbox.payload.encryptPayload` still sends the plaintext to Blackbox. `blackbox.payload.decryptPayload` still asks Blackbox to decrypt. Those functions are separate.

## Keypair

```typescript
import { local } from 'cifer-sdk';

const { publicKey, privateKey } = await local.generateKeyPair();
```

`publicKey` is base64 and decodes to 1184 bytes. `privateKey` is base64 and decodes to 2400 bytes. Keep the private key in the app. This pair is not stored by these functions.

## Payload

```typescript
const encrypted = await local.encryptPayload({
  publicKey,
  plaintext: 'My secret message',
});

const opened = await local.decryptPayload({
  privateKey,
  cifer: encrypted.cifer,
  encryptedMessage: encrypted.encryptedMessage,
});
```

`opened.plaintext` is the original string. The default format is hex: `cifer` and `encryptedMessage` are `0x` plus lowercase hex, and decoded `cifer` is 1104 bytes. Omit `inputFormat` when `encryptPayload` used the default. To store base64, pass `outputFormat: 'base64'` and pass `inputFormat: 'base64'` to `decryptPayload`.

## Wrapping a data key

These helpers encrypt a short string. They do not encrypt a file. The app draws a 32-byte data key, encrypts the file with its own AES-GCM, and wraps that data key here:

```typescript
const dek = crypto.getRandomValues(new Uint8Array(32));
const dekBase64 = Buffer.from(dek).toString('base64');

const wrap = await local.encryptPayload({
  publicKey,
  plaintext: dekBase64,
  outputFormat: 'base64',
});

const opened = await local.decryptPayload({
  privateKey,
  cifer: wrap.cifer,
  encryptedMessage: wrap.encryptedMessage,
  inputFormat: 'base64',
});

// opened.plaintext === dekBase64
// The app then AES-GCM-decrypts the file with those 32 bytes.
```

The same `{ cifer, encryptedMessage }` bytes match Blackbox `postQuantumEncrypt`. An app that already has a recipient public key can pass that string in. This module does not load it.
````

In `docs-site/docs/guides/web2/text-encryption.md`, after the Encrypt (Client) code block and before `## Decrypt (Client)`, add:

```md
To encrypt that string on the device, use [Local Encryption](/docs/guides/local-encryption). `encryptPayload` on this page uploads the plaintext.
```

In `docs-site/docs/guides/web3/text-encryption.md`, after the Encrypt code block and before `## Decrypt`, add the same paragraph.

In `docs-site/sidebars.js`, after the Web2 Guides category (the item that ends with `'guides/web2/file-encryption'`) and before the API Reference category, add:

```js
'guides/local-encryption',
```

In `src/index.ts`, add this bullet to the Main Features list, after the `blackbox` bullet:

```md
 * - **local**: On-device ML-KEM-768 key generation and payload encrypt/decrypt
```

Replace the `local` export remarks added in Task 2 with:

```ts
/**
 * On-device ML-KEM-768 helpers.
 *
 * @remarks
 * `generateKeyPair`, `encryptPayload`, and `decryptPayload` run on the caller.
 * They do not take `blackboxUrl`, `secretId`, or `chainId`, and they do not
 * fetch or register a key. The caller supplies the public or private key.
 * File bytes stay in the app. Pass `base64(dek)` as `plaintext` to wrap a
 * data key.
 *
 * @public
 */
export * as local from './local/index.js';
```

- [ ] **Step 2: Refresh the API report and typecheck**

Run: `npm run build:types && npm run docs:api-report && npm test`
Expected: type emit succeeds, `etc/cifer-sdk.api.md` lists `local.generateKeyPair`, `local.encryptPayload`, and `local.decryptPayload`, and it does not list `local.encryptFile`, `local.decryptFile`, or `fileVault`. Tests PASS.

- [ ] **Step 3: Commit**

```bash
git add docs-site/docs/guides/local-encryption.md docs-site/docs/guides/web2/text-encryption.md docs-site/docs/guides/web3/text-encryption.md docs-site/sidebars.js src/index.ts etc/cifer-sdk.api.md
git commit -m "docs(sdk): document the three local ML-KEM payload helpers"
```

---

## Self-review

- Spec coverage: `generateKeyPair` is Task 3. `encryptPayload` wire format, hex default, and base64 DEK wrap are Task 2. `decryptPayload`, empty plaintext, and wrong-key failure are Task 4. `mlkem` exact `2.5.0` and the HKDF vector are Task 1. The public barrel and the "no Blackbox URL" docs are Task 5. File zip, Blackbox job acceptance, and `fileVault` from the 2026-09-29 plan are listed under Out of scope and have no tasks.
- Placeholder scan: every code step includes the file contents. No task says "similar to" another task.
- Type consistency: `LocalEncryptPayloadParams`, `LocalEncryptPayloadResult`, `MlKem768KeyPair`, `LocalDecryptPayloadParams`, and `LocalDecryptPayloadResult` use the same names in the interfaces, the implementation, the barrel, and the guide. `outputFormat` / `inputFormat` are `'hex' | 'base64'`. `decryptPayload` returns `{ plaintext }`.
