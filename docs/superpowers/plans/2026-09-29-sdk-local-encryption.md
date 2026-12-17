# SDK Local Encryption Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add local ML-KEM-768 key generation, encryption, and decryption to `cifer-sdk`. The caller can generate a keypair, encrypt a payload or file with the public key, and decrypt that payload or file with the private key. The wire format matches CIFER Blackbox, so Blackbox `decryptPayload` and file decrypt can still open locally encrypted data.

**Architecture:** New `local` namespace runs ML-KEM-768 plus HKDF-SHA256 plus AES-256-GCM on the caller. Plaintext never goes to Blackbox. `generateKeyPair` returns a base64 public key and a base64 private key. `encryptPayload` and `encryptFile` take a base64 public key. `decryptPayload` and `decryptFile` take a base64 private key. These functions do not take `secretId` or `chainId`, and they do not fetch or register a key. A caller who already has a Blackbox secret still loads that public key with `fetchSecretPublicKey`. The private key for a Blackbox secret stays on Blackbox; local decrypt is for a private key the caller holds, including one from `generateKeyPair`. `fileVault.sealFile` stores one zip: `data.enc` is the user file encrypted to a fresh ML-KEM key, and `key.enc` is that private key encrypted to the secret's public key. `fileVault.openFile` sends `key.enc` through the Blackbox file-decrypt job, then decrypts `data.enc` with `local.decryptFile`.

**Tech Stack:** TypeScript ESM + CJS dual build, Vitest, `mlkem@2.5.0` (exact, the version installed in CIFER-blackbox), `@noble/ciphers@^1.3.0`, existing `@noble/hashes@^1.4.0`, `fflate@^0.8.2`. Repo root: `/Users/mohsinriaz/Mohsin/Development/Netick/L2/cifer/CIFER-sdk`.

## Global Constraints

- Wire format matches `CIFER-blackbox/app/src/utils/cryptoHelpers.ts` `postQuantumEncrypt` / `postQuantumEncryptBuffer` / `postQuantumEncryptChunked`:
  - `cifer = base64(kemCiphertext || authTag)`
  - `kemCiphertext` is 1088 bytes, `authTag` is 16 bytes, decoded `cifer` is 1104 bytes
  - `encryptedMessage` is base64 of the AES-GCM ciphertext with the tag removed
  - plaintext is the UTF-8 bytes of the string passed in
  - HKDF-SHA256: `ikm = sharedSecret`, `salt = ''` (zero-length), `info = 'cifer-aes-gcm-key-iv'`, length 44; AES key is the first 32 bytes, IV is the last 12
- Payload `outputFormat` defaults to `'hex'`. Hex fields are `0x` plus lowercase hex, matching Blackbox `base64ToHex` and SDK `decryptPayload` `inputFormat` default `'hex'`.
- File zip `metadata.cifers` stay base64. Blackbox file decrypt does not hex-decode them.
- File zip entries are `chunk_0.enc`, `chunk_1.enc`, ... and `metadata.json`. Chunk bytes are the raw AES-GCM ciphertext. Default chunk size is `64 * 1024 * 1024`.
- `metadata.json` is `JSON.stringify(metadata, null, 2)` with fields `cifers`, `chunkCount`, `originalHash`, `originalName`, `originalExtension`, `originalSize`, `timestamp`. It does not include `secretId` or `chainId`. `originalHash` is `sha256:` plus lowercase hex of SHA-256 of the original bytes. Extension is the substring after the last `.`, or `unknown` when there is no dot.
- `encryptPayload` and `encryptFile` parameters are the public key plus the plaintext or file bytes. Do not add `encryptPayloadForSecret`, `encryptFileForSecret`, or Web2 wrappers that accept `secretId` or `chainId`. Callers who need a key call the existing `fetchSecretPublicKey` themselves.
- Empty files throw `EncryptionError`. Blackbox `processEncryptJob` emits zero chunks for a zero-length buffer, and file decrypt rejects `cifers.length === 0`.
- Dependency pin: `"mlkem": "2.5.0"` with no caret and no `2.7.0`. CIFER-blackbox declares `"mlkem": "^2.5.0"` and the installed package is `2.5.0` (`CIFER-blackbox/app/node_modules/mlkem/package.json`). A caret range can resolve to 2.7.0. Use `new MlKem768()`, `generateKeyPair()`, `encap`, and `decap` the same way as `CIFER-blackbox/app/src/utils/cryptoHelpers.ts`.
- Public key must decode to exactly 1184 bytes. Otherwise throw `EncryptionError`.
- Private key must decode to exactly 2400 bytes. Otherwise throw `DecryptionError`.
- Local public API is `local.generateKeyPair`, `local.encryptPayload`, `local.encryptFile`, `local.decryptPayload`, and `local.decryptFile`, imported as `import { local } from 'cifer-sdk'`. `generateKeyPair` returns `{ publicKey, privateKey }`, both base64. It does not register the key with Blackbox. Do not hang this namespace off `blackbox` or `web2.blackbox`.
- `fileVault.sealFile` and `fileVault.openFile` are the only helpers that take `secretId` and `chainId`. They live in `src/fileVault/` and are exported as `fileVault` from `src/index.ts`. `sealFile` fetches the secret public key with `fetchSecretPublicKey`. `openFile` decrypts `key.enc` with `blackbox.files.decryptFile`, `pollUntilComplete`, and `download`. The user file never goes to Blackbox.
- `decryptPayload` takes that private key plus `cifer` and `encryptedMessage`. `inputFormat` defaults to `'hex'`, matching `encryptPayload`'s default `outputFormat`. A zero-length `encryptedMessage` is valid and decrypts to `''`.
- `decryptFile` takes that private key and the zip `encryptFile` returned. It returns the original bytes and the parsed metadata. `metadata.cifers` stay base64. Throw `DecryptionError` when a chunk is missing, AES-GCM authentication fails, `originalSize` does not match, or `originalHash` does not match.
- Encrypt failures throw `EncryptionError`. Decrypt failures throw `DecryptionError`.
- Do not log plaintext, public keys, private keys, shared secrets, AES keys, or IVs.
- Do not change `blackbox.payload.encryptPayload` or `blackbox.payload.decryptPayload`. The first still POSTs plaintext to `/encrypt-payload`. The second still asks Blackbox to decrypt.
- Node engine stays `>=18`. Use `@noble/ciphers` 1.x. Do not bump `@noble/hashes` to 2.x.
- HKDF golden vector, IKM = 32 bytes of `0x11`: key `4a6e49943df9e345e233929093a0241a251f2a17056108d13b3405de5640045e`, IV `6133c008b1ae1b0ae049a593`.

## Out of scope

VEIL media bulk stays CCE1 (`bulk.bin` plus a wrap of `base64(DEK)`). Blackbox file decrypt does not open CCE1. VEIL keeps calling `decryptPayload` on the wrap. A later VEIL change can replace `VEIL/src/services/crypto/mlkem.ts` `postQuantumEncrypt` with `local.encryptPayload({ outputFormat: 'base64' })`. That migration is not part of this plan.

Reading a React Native `file://` URI is not part of this plan. The app reads the URI and passes bytes or a `Blob`. A `web2.fileVault` wrapper that fixes `chainId` to `-1` is not part of this plan. Callers pass `chainId` and `session.signer`.

## File structure

- Create: `src/local/encoding.ts` — base64 and `0x` hex, no Node `Buffer` requirement
- Create: `src/local/derive.ts` — HKDF key and IV
- Create: `src/local/encrypt.ts` — string and buffer hybrid encrypt
- Create: `src/local/keys.ts` — ML-KEM-768 `generateKeyPair`
- Create: `src/local/decrypt.ts` — payload and buffer hybrid decrypt
- Create: `src/local/fileZip.ts` — Blackbox chunk zip encrypt and decrypt
- Create: `src/local/index.ts` — public barrel
- Create: `src/fileVault/source.ts` — `Uint8Array`, `ArrayBuffer`, and `Blob`/`File` to bytes
- Create: `src/fileVault/vault.ts` — `sealFile` and `openFile`
- Create: `src/fileVault/index.ts` — public barrel
- Create: `tests/file-vault.test.ts`
- Create: `docs-site/docs/guides/web2/file-vault.md`
- Create: `tests/local-encrypt.test.ts`
- Create: `tests/local-file.test.ts`
- Create: `tests/local-keys.test.ts`
- Create: `tests/local-decrypt.test.ts`
- Create: `docs-site/docs/guides/web2/local-encryption.md`
- Modify: `package.json` dependencies
- Modify: `src/index.ts` — `export * as local` and `export * as fileVault` next to the other domain namespaces. Do not export `local` or `fileVault` from `src/blackbox/index.ts` or `src/web2/blackbox/index.ts`.
- Modify: `CIFER-blackbox/app/src/api/controller.ts` uploaded-zip metadata check
- Modify: `CIFER-blackbox/docs/web2-error-cases.md` uploaded-zip metadata error row
- Modify: `docs-site/sidebars.js`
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
"fflate": "^0.8.2",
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
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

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
- Modify: `tests/local-encrypt.test.ts`
- Modify: `src/index.ts`

**Interfaces:**
- Consumes: `bytesToBase64`, `base64ToBytes`, `bytesToPrefixedHex`, `deriveAesKeyAndIv`
- Produces:

```ts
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
import { gcm } from '@noble/ciphers/aes.js';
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
  /** Base64 ML-KEM-768 public key from fetchSecretPublicKey. */
  publicKey: string;
  /** UTF-8 string. A DEK wrap passes base64(DEK), not raw bytes. */
  plaintext: string;
  /** Default 'hex', matching decryptPayload inputFormat default. */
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
  const [kemCiphertext, sharedSecret] = await kem.encap(recipientPublicKey);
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

Export from `src/index.ts` immediately after `export * as blackbox from './blackbox/index.js'`:

```ts
/**
 * On-device ML-KEM-768 key generation, encryption, and decryption.
 * These functions do not contact Blackbox.
 *
 * @public
 */
export * as local from './local/index.js';
```

Create `src/local/index.ts` with only the payload export for now:

```ts
export { encryptPayload, CIFER_BYTES, ML_KEM_768_PUBLIC_KEY_BYTES } from './encrypt.js';
export type { LocalEncryptPayloadParams, LocalEncryptPayloadResult } from './encrypt.js';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/local-encrypt.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/local/encrypt.ts src/local/index.ts src/index.ts tests/local-encrypt.test.ts
git commit -m "feat(sdk): encrypt payloads locally with a secret public key"
```

---

### Task 3: Local file zip

**Files:**
- Create: `src/local/fileZip.ts`
- Modify: `src/local/encrypt.ts` (add `encryptBuffer`)
- Modify: `src/local/index.ts`
- Test: `tests/local-file.test.ts`

**Interfaces:**
- Consumes: `encryptUtf8` is string-only. Add this sibling in `encrypt.ts`:

```ts
export function encryptBuffer(publicKey: string, data: Uint8Array): Promise<{ cifer: Uint8Array; ciphertext: Uint8Array }>;
```

`encryptUtf8` calls `encryptBuffer(publicKey, new TextEncoder().encode(plaintext))`.

- Produces:

```ts
export const DEFAULT_FILE_CHUNK_SIZE = 64 * 1024 * 1024;

export interface BlackboxFileMetadata {
  cifers: string[];
  chunkCount: number;
  originalHash: string;
  originalName: string;
  originalExtension: string;
  originalSize: number;
  timestamp: number;
}

export interface LocalEncryptFileParams {
  publicKey: string;
  bytes: Uint8Array;
  originalName: string;
  chunkSize?: number;
  timestamp?: number;
}

export interface LocalEncryptFileResult {
  zip: Uint8Array;
  metadata: BlackboxFileMetadata;
}

export function encryptFile(params: LocalEncryptFileParams): Promise<LocalEncryptFileResult>;
```

- [ ] **Step 1: Write the failing file test**

Create `tests/local-file.test.ts`:

```ts
import { createDecipheriv, hkdfSync } from 'node:crypto';
import { unzipSync } from 'fflate';
import { MlKem768 } from 'mlkem';
import { describe, expect, it } from 'vitest';
import { EncryptionError } from '../src/internal/errors/index.js';
import { encryptFile } from '../src/local/fileZip.js';

async function decryptChunk(privateKeyB64: string, ciferB64: string, chunk: Uint8Array): Promise<Buffer> {
  const ciferBuf = Buffer.from(ciferB64, 'base64');
  const kem = new MlKem768();
  const shared = await kem.decap(ciferBuf.subarray(0, 1088), Buffer.from(privateKeyB64, 'base64'));
  const derived = Buffer.from(hkdfSync('sha256', Buffer.from(shared), '', 'cifer-aes-gcm-key-iv', 44));
  const decipher = createDecipheriv('aes-256-gcm', derived.subarray(0, 32), derived.subarray(32, 44));
  decipher.setAuthTag(ciferBuf.subarray(1088));
  return Buffer.concat([decipher.update(chunk), decipher.final()]);
}

describe('local file encrypt', () => {
  it('builds a zip Blackbox chunk decrypt can open', async () => {
    const kem = new MlKem768();
    const [pk, sk] = await kem.generateKeyPair();
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7]);
    const result = await encryptFile({
      publicKey: Buffer.from(pk).toString('base64'),
      bytes,
      originalName: 'photo.jpg',
      chunkSize: 4,
      timestamp: 1_700_000_000_000,
    });

    const entries = unzipSync(result.zip);
    const metadata = JSON.parse(new TextDecoder().decode(entries['metadata.json'])) as {
      cifers: string[];
      chunkCount: number;
      originalHash: string;
      originalExtension: string;
      originalSize: number;
    };
    expect(metadata.chunkCount).toBe(2);
    expect(metadata.cifers).toHaveLength(2);
    expect(metadata.cifers[0].startsWith('0x')).toBe(false);
    expect(metadata.originalExtension).toBe('jpg');
    expect(metadata.originalSize).toBe(7);
    expect(metadata.originalHash.startsWith('sha256:')).toBe(true);
    expect('secretId' in metadata).toBe(false);
    expect('chainId' in metadata).toBe(false);

    const privateKey = Buffer.from(sk).toString('base64');
    const part0 = await decryptChunk(privateKey, metadata.cifers[0], entries['chunk_0.enc']);
    const part1 = await decryptChunk(privateKey, metadata.cifers[1], entries['chunk_1.enc']);
    expect(Buffer.concat([part0, part1])).toEqual(Buffer.from(bytes));
  });

  it('rejects an empty file', async () => {
    const kem = new MlKem768();
    const [pk] = await kem.generateKeyPair();
    await expect(
      encryptFile({
        publicKey: Buffer.from(pk).toString('base64'),
        bytes: new Uint8Array(),
        originalName: 'empty.bin',
      }),
    ).rejects.toBeInstanceOf(EncryptionError);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/local-file.test.ts`
Expected: FAIL, `fileZip.js` missing.

- [ ] **Step 3: Implement buffer encrypt and the zip**

In `src/local/encrypt.ts`, change `encryptUtf8` so the AES step takes `Uint8Array`, and add:

```ts
export async function encryptBuffer(
  publicKey: string,
  data: Uint8Array,
): Promise<{ cifer: Uint8Array; ciphertext: Uint8Array }> {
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
  const [kemCiphertext, sharedSecret] = await kem.encap(recipientPublicKey);
  const { aesKey, iv } = deriveAesKeyAndIv(sharedSecret);
  const sealed = gcm(aesKey, iv).encrypt(data);
  const tagOffset = sealed.length - AUTH_TAG_BYTES;
  const cifer = new Uint8Array(CIFER_BYTES);
  cifer.set(kemCiphertext, 0);
  cifer.set(sealed.subarray(tagOffset), KEM_CIPHERTEXT_BYTES);
  return { cifer, ciphertext: sealed.subarray(0, tagOffset) };
}
```

`encryptUtf8` becomes `return encryptBuffer(publicKey, new TextEncoder().encode(plaintext))`.

Create `src/local/fileZip.ts`:

```ts
import { zipSync, strToU8 } from 'fflate';
import { sha256 } from '@noble/hashes/sha2.js';
import { EncryptionError } from '../internal/errors/index.js';
import { bytesToBase64, bytesToPrefixedHex } from './encoding.js';
import { encryptBuffer } from './encrypt.js';

export const DEFAULT_FILE_CHUNK_SIZE = 64 * 1024 * 1024;

export interface BlackboxFileMetadata {
  cifers: string[];
  chunkCount: number;
  originalHash: string;
  originalName: string;
  originalExtension: string;
  originalSize: number;
  timestamp: number;
}

export interface LocalEncryptFileParams {
  publicKey: string;
  bytes: Uint8Array;
  originalName: string;
  chunkSize?: number;
  timestamp?: number;
}

export interface LocalEncryptFileResult {
  zip: Uint8Array;
  metadata: BlackboxFileMetadata;
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return 'unknown';
  return name.slice(dot + 1);
}

export async function encryptFile(params: LocalEncryptFileParams): Promise<LocalEncryptFileResult> {
  if (params.bytes.length === 0) {
    throw new EncryptionError('Empty files are not decryptable by blackbox file decrypt');
  }
  const chunkSize = params.chunkSize ?? DEFAULT_FILE_CHUNK_SIZE;
  if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
    throw new EncryptionError('chunkSize must be a positive integer');
  }

  const chunkCount = Math.ceil(params.bytes.length / chunkSize);
  const cifers: string[] = [];
  const files: Record<string, Uint8Array> = {};
  for (let i = 0; i < chunkCount; i += 1) {
    const start = i * chunkSize;
    const chunk = params.bytes.subarray(start, Math.min(start + chunkSize, params.bytes.length));
    const encrypted = await encryptBuffer(params.publicKey, chunk);
    cifers.push(bytesToBase64(encrypted.cifer));
    files[`chunk_${i}.enc`] = encrypted.ciphertext;
  }

  const digest = sha256(params.bytes);
  const metadata: BlackboxFileMetadata = {
    cifers,
    chunkCount,
    originalHash: `sha256:${bytesToPrefixedHex(digest).slice(2)}`,
    originalName: params.originalName,
    originalExtension: extensionOf(params.originalName),
    originalSize: params.bytes.length,
    timestamp: params.timestamp ?? Date.now(),
  };
  files['metadata.json'] = strToU8(JSON.stringify(metadata, null, 2));
  return { zip: zipSync(files, { level: 9 }), metadata };
}
```

Add to `src/local/index.ts`:

```ts
export { encryptFile, DEFAULT_FILE_CHUNK_SIZE } from './fileZip.js';
export type { BlackboxFileMetadata, LocalEncryptFileParams, LocalEncryptFileResult } from './fileZip.js';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/local-file.test.ts tests/local-encrypt.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/local/encrypt.ts src/local/fileZip.ts src/local/index.ts tests/local-file.test.ts
git commit -m "feat(sdk): encrypt files locally into the Blackbox chunk zip"
```

---

### Task 4: Accept a zip that has no secret id

Local `encryptFile` does not receive `secretId` or `chainId`, so `metadata.json` omits both. Blackbox's uploaded-zip decrypt currently returns 400 `Invalid metadata: missing secretId or originalHash` when `secretId` is absent (`CIFER-blackbox/app/src/api/controller.ts` around the `metadata.secretId` check). The decrypt request already carries `secretId` and `chainId` in the signed data. Keep the mismatch check when the zip includes those fields. Accept the zip when they are absent.

**Files:**
- Create: `CIFER-blackbox/app/src/utils/fileMetadataGuard.ts`
- Modify: `CIFER-blackbox/app/src/api/controller.ts` (both zip metadata checks: uploaded decrypt and decrypt-existing)
- Modify: `CIFER-blackbox/docs/web2-error-cases.md` (uploaded-zip metadata error row)
- Test: `CIFER-blackbox/app/src/utils/fileMetadataGuard.test.ts`

**Interfaces:**
- Consumes: parsed `metadata.json` from an uploaded chunk zip. `secretId` and `chainId` may be absent.
- Produces:

```ts
export function assertChunkedFileMetadata(
  metadata: {
    cifers?: string[];
    originalHash?: string;
    secretId?: number | null;
    chainId?: number | null;
  },
  secretId: number,
  chainId: number,
): string | null;
```

Returns an error string for `res.status(400)`, or `null` when the zip may be decrypted with the request's `secretId` and `chainId`.

- [ ] **Step 1: Write the failing guard test**

Blackbox tests use `node:test` and `node:assert/strict`, run through `tsx`. Vitest is not installed in `CIFER-blackbox/app`.

Create `CIFER-blackbox/app/src/utils/fileMetadataGuard.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertChunkedFileMetadata } from './fileMetadataGuard';

const base = {
  cifers: ['abc'],
  chunkCount: 1,
  originalHash: 'sha256:aa',
  originalName: 'photo.jpg',
  originalExtension: 'jpg',
  originalSize: 4,
  timestamp: 1,
};

describe('assertChunkedFileMetadata', () => {
  it('accepts a local zip that has no secretId or chainId', () => {
    assert.equal(assertChunkedFileMetadata(base, 42, -1), null);
  });

  it('rejects a zip labeled with a different secretId', () => {
    assert.equal(
      assertChunkedFileMetadata({ ...base, secretId: 7 }, 42, -1),
      'Secret ID mismatch: file encrypted with secretId 7, but requesting decrypt with secretId 42',
    );
  });

  it('rejects a zip labeled with a different chainId', () => {
    assert.equal(
      assertChunkedFileMetadata({ ...base, chainId: 1 }, 42, -1),
      'Chain ID mismatch: file encrypted on chain 1, but requesting decrypt on chain -1',
    );
  });

  it('still requires originalHash and cifers', () => {
    assert.equal(
      assertChunkedFileMetadata({ ...base, originalHash: '' }, 42, -1),
      'Invalid metadata: missing originalHash',
    );
    assert.equal(
      assertChunkedFileMetadata({ ...base, cifers: [] }, 42, -1),
      'Invalid metadata: missing cifers field',
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run from `CIFER-blackbox/app`: `node --import tsx --test src/utils/fileMetadataGuard.test.ts`
Expected: FAIL, cannot find module `./fileMetadataGuard`.

- [ ] **Step 3: Implement the guard and use it in both decrypt paths**

Create `CIFER-blackbox/app/src/utils/fileMetadataGuard.ts`:

```ts
export function assertChunkedFileMetadata(
  metadata: {
    cifers?: string[];
    originalHash?: string;
    secretId?: number | null;
    chainId?: number | null;
  },
  secretId: number,
  chainId: number,
): string | null {
  if (!metadata.cifers || !Array.isArray(metadata.cifers) || metadata.cifers.length === 0) {
    return 'Invalid metadata: missing cifers field';
  }
  if (!metadata.originalHash) {
    return 'Invalid metadata: missing originalHash';
  }
  if (metadata.secretId != null && metadata.secretId !== secretId) {
    return `Secret ID mismatch: file encrypted with secretId ${metadata.secretId}, but requesting decrypt with secretId ${secretId}`;
  }
  if (metadata.chainId != null && metadata.chainId !== chainId) {
    return `Chain ID mismatch: file encrypted on chain ${metadata.chainId}, but requesting decrypt on chain ${chainId}`;
  }
  return null;
}
```

In `controller.ts`, replace both inline metadata checks (the uploaded-zip block that currently requires `metadata.secretId`, and the decrypt-existing block, including each path's `secretId` and `chainId` mismatch checks) with:

```ts
const metadataError = assertChunkedFileMetadata(metadata, secretId, chainId);
if (metadataError) {
  res.status(400).json({ error: metadataError });
  return;
}
```

`FileJobMetadata.cifers` is optional. The inline `if (!metadata.cifers ...)` narrowed it. This helper does not, and Blackbox `tsconfig` has `strict: true`, so leaving `metadata.cifers.length` fails `tsc` with `metadata.cifers` possibly undefined. At both sites, change the chunk line to:

```ts
const chunkCount = metadata.chunkCount || metadata.cifers!.length;
```

Leave the rest of the chunk-file extraction as it is. Import `assertChunkedFileMetadata` next to the existing `fileHelpers` import.

In `CIFER-blackbox/docs/web2-error-cases.md`, under `POST /decrypt-file`, replace the `Invalid metadata: missing secretId or originalHash` row with `Invalid metadata: missing originalHash`, described as "Metadata is missing `originalHash`." Under `POST /decrypt-existing-file`, add that same error after the missing-cifers row, described as "Stored metadata is missing `originalHash`." Leave the `VEIL/docs/web2-error-cases.md` copy for a VEIL change.

- [ ] **Step 4: Run the test to verify it passes**

Run from `CIFER-blackbox/app`: `node --import tsx --test src/utils/fileMetadataGuard.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add app/src/utils/fileMetadataGuard.ts app/src/utils/fileMetadataGuard.test.ts app/src/api/controller.ts docs/web2-error-cases.md
git commit -m "fix(blackbox): decrypt local file zips that omit secret id"
```

Run the commit from `CIFER-blackbox`.

---

### Task 5: ML-KEM-768 keypair

**Files:**
- Create: `src/local/keys.ts`
- Modify: `src/local/index.ts`
- Test: `tests/local-keys.test.ts`

**Interfaces:**
- Consumes: `bytesToBase64` from `encoding.ts`, `EncryptionError`, `MlKem768` from `mlkem@2.5.0`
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

Do not redefine `ML_KEM_768_PUBLIC_KEY_BYTES`. Import it from `./encrypt.js`. `generateKeyPair` does not call Blackbox and does not accept a seed.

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
export { generateKeyPair, ML_KEM_768_PRIVATE_KEY_BYTES } from './keys.js';
export type { MlKem768KeyPair } from './keys.js';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/local-keys.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
git add src/local/keys.ts src/local/index.ts tests/local-keys.test.ts
git commit -m "feat(sdk): generate a local ML-KEM-768 keypair"
```

---

### Task 6: Local payload decrypt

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

`@noble/ciphers` `gcm(key, iv).decrypt` expects ciphertext with the 16-byte tag appended. `encryptPayload` stores that tag at the end of `cifer` and stores the tag-stripped ciphertext in `encryptedMessage`. Rebuild `ciphertext || authTag` before `decrypt`. A wrong private key makes AES-GCM fail. Throw `DecryptionError` with message `Decryption failed` for both `decap` failure and AES-GCM failure. Do not put key bytes or the shared secret in the error message.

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
import { gcm } from '@noble/ciphers/aes.js';
import { MlKem768 } from 'mlkem';
import type { OutputFormat } from '../types/common.js';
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
  inputFormat?: OutputFormat;
}

export interface LocalDecryptPayloadResult {
  plaintext: string;
}

function decodeField(value: string, inputFormat: OutputFormat): Uint8Array {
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

Run: `npx vitest run tests/local-decrypt.test.ts tests/local-encrypt.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/local/encoding.ts src/local/decrypt.ts src/local/index.ts tests/local-decrypt.test.ts
git commit -m "feat(sdk): decrypt payloads locally with an ML-KEM private key"
```

---

### Task 7: Local file decrypt

**Files:**
- Modify: `src/local/fileZip.ts`
- Modify: `src/local/index.ts`
- Test: `tests/local-file.test.ts`

**Interfaces:**
- Consumes: `decryptBuffer`, `encryptFile`, `generateKeyPair`, `BlackboxFileMetadata`, `unzipSync` from `fflate`
- Produces:

```ts
export interface LocalDecryptFileParams {
  /** Base64 ML-KEM-768 private key. Raw length 2400. */
  privateKey: string;
  /** Zip bytes returned by encryptFile. */
  zip: Uint8Array;
}

export interface LocalDecryptFileResult {
  bytes: Uint8Array;
  metadata: BlackboxFileMetadata;
}

export function decryptFile(params: LocalDecryptFileParams): Promise<LocalDecryptFileResult>;
```

`cifers` in the zip are base64, one per `chunk_N.enc`. Concatenate the decrypted chunks in index order. Compare `sha256:` plus lowercase hex of the plaintext with `metadata.originalHash`, using the same `bytesToPrefixedHex(sha256(bytes)).slice(2)` form as `encryptFile`. Compare `bytes.length` with `metadata.originalSize`. Throw `DecryptionError` on mismatch. Do not require `secretId` or `chainId`.

- [ ] **Step 1: Write the failing file-decrypt tests**

Add these imports to `tests/local-file.test.ts`:

```ts
import { unzipSync, zipSync } from 'fflate';
import { decryptFile } from '../src/local/fileZip.js';
import { generateKeyPair } from '../src/local/keys.js';
import { DecryptionError } from '../src/internal/errors/index.js';
```

`unzipSync` may already be imported. Keep a single `fflate` import. Append:

```ts
describe('local file decrypt', () => {
  it('opens an encryptFile zip with the matching private key', async () => {
    const { publicKey, privateKey } = await generateKeyPair();
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7]);
    const encrypted = await encryptFile({
      publicKey,
      bytes,
      originalName: 'photo.jpg',
      chunkSize: 4,
      timestamp: 1_700_000_000_000,
    });
    const opened = await decryptFile({ privateKey, zip: encrypted.zip });
    expect(opened.bytes).toEqual(bytes);
    expect(opened.metadata.originalName).toBe('photo.jpg');
    expect(opened.metadata.chunkCount).toBe(2);
    expect(opened.metadata.originalHash).toBe(encrypted.metadata.originalHash);
  });

  it('rejects a different private key', async () => {
    const alice = await generateKeyPair();
    const bob = await generateKeyPair();
    const encrypted = await encryptFile({
      publicKey: alice.publicKey,
      bytes: new Uint8Array([1, 2, 3]),
      originalName: 'a.bin',
    });
    await expect(decryptFile({ privateKey: bob.privateKey, zip: encrypted.zip })).rejects.toBeInstanceOf(DecryptionError);
  });

  it('rejects a zip that is missing a chunk', async () => {
    const { publicKey, privateKey } = await generateKeyPair();
    const encrypted = await encryptFile({
      publicKey,
      bytes: new Uint8Array([1, 2, 3, 4, 5]),
      originalName: 'a.bin',
      chunkSize: 2,
    });
    const entries = unzipSync(encrypted.zip);
    delete entries['chunk_0.enc'];
    await expect(decryptFile({ privateKey, zip: zipSync(entries) })).rejects.toBeInstanceOf(DecryptionError);
  });

  it('rejects a zip whose originalHash does not match the plaintext', async () => {
    const { publicKey, privateKey } = await generateKeyPair();
    const encrypted = await encryptFile({
      publicKey,
      bytes: new Uint8Array([9, 8, 7]),
      originalName: 'note.txt',
      timestamp: 5,
    });
    const entries = unzipSync(encrypted.zip);
    const metadata = JSON.parse(new TextDecoder().decode(entries['metadata.json'])) as { originalHash: string };
    metadata.originalHash = 'sha256:' + 'ab'.repeat(32);
    entries['metadata.json'] = new TextEncoder().encode(JSON.stringify(metadata, null, 2));
    await expect(decryptFile({ privateKey, zip: zipSync(entries) })).rejects.toBeInstanceOf(DecryptionError);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/local-file.test.ts`
Expected: FAIL, `decryptFile` is not exported.

- [ ] **Step 3: Implement decryptFile**

In `src/local/fileZip.ts`, replace the imports with:

```ts
import { unzipSync, zipSync, strToU8 } from 'fflate';
import { sha256 } from '@noble/hashes/sha2.js';
import { EncryptionError, DecryptionError } from '../internal/errors/index.js';
import { base64ToBytes, bytesToBase64, bytesToPrefixedHex } from './encoding.js';
import { decryptBuffer } from './decrypt.js';
import { encryptBuffer } from './encrypt.js';
```

Append the params, result, and function after `encryptFile`:

```ts
export interface LocalDecryptFileParams {
  /** Base64 ML-KEM-768 private key. Raw length 2400. */
  privateKey: string;
  /** Zip bytes returned by encryptFile. */
  zip: Uint8Array;
}

export interface LocalDecryptFileResult {
  bytes: Uint8Array;
  metadata: BlackboxFileMetadata;
}

export async function decryptFile(params: LocalDecryptFileParams): Promise<LocalDecryptFileResult> {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(params.zip);
  } catch (err) {
    throw new DecryptionError('Invalid ZIP', err instanceof Error ? err : undefined);
  }
  const metadataBytes = entries['metadata.json'];
  if (!metadataBytes) {
    throw new DecryptionError('Invalid ZIP format: must contain metadata.json');
  }
  let metadata: BlackboxFileMetadata;
  try {
    metadata = JSON.parse(new TextDecoder().decode(metadataBytes)) as BlackboxFileMetadata;
  } catch (err) {
    throw new DecryptionError('Invalid metadata.json', err instanceof Error ? err : undefined);
  }
  if (!Array.isArray(metadata.cifers) || metadata.cifers.length === 0) {
    throw new DecryptionError('Invalid metadata: missing cifers field');
  }
  if (metadata.chunkCount !== metadata.cifers.length) {
    throw new DecryptionError(`Chunk count mismatch: chunkCount ${metadata.chunkCount} vs ${metadata.cifers.length} cifers`);
  }
  const parts: Uint8Array[] = [];
  for (let i = 0; i < metadata.cifers.length; i += 1) {
    const chunk = entries[`chunk_${i}.enc`];
    if (!chunk) {
      throw new DecryptionError(`Invalid ZIP format: missing chunk_${i}.enc`);
    }
    let cifer: Uint8Array;
    try {
      cifer = base64ToBytes(metadata.cifers[i]!);
    } catch (err) {
      throw new DecryptionError('Invalid CIFER: not valid base64', err instanceof Error ? err : undefined);
    }
    parts.push(await decryptBuffer(params.privateKey, cifer, chunk));
  }
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  if (bytes.length !== metadata.originalSize) {
    throw new DecryptionError(`Size mismatch: decrypted ${bytes.length} bytes, metadata originalSize ${metadata.originalSize}`);
  }
  const digest = sha256(bytes);
  const originalHash = `sha256:${bytesToPrefixedHex(digest).slice(2)}`;
  if (originalHash !== metadata.originalHash) {
    throw new DecryptionError('File hash does not match originalHash');
  }
  return { bytes, metadata };
}
```

Replace `src/local/index.ts` with the full barrel:

```ts
export { encryptPayload, CIFER_BYTES, ML_KEM_768_PUBLIC_KEY_BYTES } from './encrypt.js';
export type { LocalEncryptPayloadParams, LocalEncryptPayloadResult } from './encrypt.js';
export { encryptFile, decryptFile, DEFAULT_FILE_CHUNK_SIZE } from './fileZip.js';
export type {
  BlackboxFileMetadata,
  LocalEncryptFileParams,
  LocalEncryptFileResult,
  LocalDecryptFileParams,
  LocalDecryptFileResult,
} from './fileZip.js';
export { generateKeyPair, ML_KEM_768_PRIVATE_KEY_BYTES } from './keys.js';
export type { MlKem768KeyPair } from './keys.js';
export { decryptPayload } from './decrypt.js';
export type { LocalDecryptPayloadParams, LocalDecryptPayloadResult } from './decrypt.js';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/local-file.test.ts tests/local-decrypt.test.ts tests/local-keys.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/local/fileZip.ts src/local/index.ts tests/local-file.test.ts
git commit -m "feat(sdk): decrypt file zips locally with an ML-KEM private key"
```

---

### Task 8: Docs and API report

**Files:**
- Create: `docs-site/docs/guides/web2/local-encryption.md`
- Modify: `docs-site/sidebars.js` (insert `'guides/web2/local-encryption'` after `'guides/web2/text-encryption'`)
- Modify: `docs-site/docs/guides/web2/text-encryption.md` (add one paragraph after the Encrypt section pointing at the local guide)
- Modify: `etc/cifer-sdk.api.md` by running the extractor

**Interfaces:**
- Consumes: `local.generateKeyPair`, `local.encryptPayload`, `local.decryptPayload`, `local.encryptFile`, `local.decryptFile`, existing `fetchSecretPublicKey`

- [ ] **Step 1: Write the guide**

Create `docs-site/docs/guides/web2/local-encryption.md`:

```md
---
sidebar_position: 4
---

# Local Encryption

Generate an ML-KEM-768 keypair on the device, or encrypt with a public key you already have. Decrypt with the private key on the device. Blackbox can also open ciphertext produced here. The plaintext is not uploaded.

`generateKeyPair`, `encryptPayload`, `decryptPayload`, `encryptFile`, and `decryptFile` do not take `secretId` or `chainId`. They do not fetch or register a key. `blackbox.payload.encryptPayload` still sends the plaintext to Blackbox. `blackbox.payload.decryptPayload` still asks Blackbox to decrypt.

## Keypair

```typescript
import { blackbox, local } from 'cifer-sdk';

const { publicKey, privateKey } = await local.generateKeyPair();
```

`publicKey` is base64 and decodes to 1184 bytes. `privateKey` is base64 and decodes to 2400 bytes. This pair is not stored on Blackbox.

To encrypt for an existing Blackbox secret, load that public key with `fetchSecretPublicKey` and pass the string in. The private key for that secret stays on Blackbox, so local `decryptPayload` cannot open it.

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

`opened.plaintext` is the original string. The default format is hex. Local `decryptPayload` defaults to hex, so omit `inputFormat` when `encryptPayload` used the default. To store base64, pass `outputFormat: 'base64'` and pass `inputFormat: 'base64'` to local `decryptPayload`.

The same `{ cifer, encryptedMessage }` opens on Blackbox when the public key came from `fetchSecretPublicKey`:

```typescript
const { publicKey: secretPublicKey } = await blackbox.publicKey.fetchSecretPublicKey({
  chainId: -1,
  secretId: 42,
  blackboxUrl,
});

const forBlackbox = await local.encryptPayload({
  publicKey: secretPublicKey,
  plaintext: 'My secret message',
});

const decrypted = await client.payload.decryptPayload({
  secretId: 42,
  cifer: forBlackbox.cifer,
  encryptedMessage: forBlackbox.encryptedMessage,
});
```

Remote `decryptPayload` also defaults to hex. A 32-byte data key is wrapped as a string: `plaintext` is `base64(dek)`, and decrypt returns that same base64 string.

## File

```typescript
const file = await local.encryptFile({
  publicKey,
  bytes,
  originalName: 'photo.jpg',
});

const restored = await local.decryptFile({
  privateKey,
  zip: file.zip,
});
```

`restored.bytes` is the original file. `file.zip` is the Blackbox chunk archive (`chunk_0.enc`, `metadata.json`, ...). `metadata.json` has no `secretId` and no `chainId`. `metadata.cifers` are base64. Upload that zip to the existing file decrypt job when the public key came from `fetchSecretPublicKey`. The job already names the secret.

Keep `publicKey` cached and call `local.encryptPayload({ publicKey, plaintext })` when the device is offline.
```

In `docs-site/docs/guides/web2/text-encryption.md`, after the first encrypt example, add:

```md
To encrypt on the device and still decrypt on Blackbox, use [Local Encryption](/docs/guides/web2/local-encryption). `encryptPayload` on this page uploads the plaintext.
```

In `docs-site/sidebars.js`, after `'guides/web2/text-encryption'`, add `'guides/web2/local-encryption'`.

- [ ] **Step 2: Refresh the API report and typecheck**

Run: `npm run build:types && npm run docs:api-report && npm test`
Expected: type emit succeeds, `etc/cifer-sdk.api.md` lists `local`, tests PASS.

- [ ] **Step 3: Commit**

```bash
git add docs-site/docs/guides/web2/local-encryption.md docs-site/docs/guides/web2/text-encryption.md docs-site/sidebars.js etc/cifer-sdk.api.md
git commit -m "docs(sdk): document local ML-KEM key generation and decryption"
```

---

### Task 9: One-zip file vault

**Files:**
- Create: `src/fileVault/source.ts`
- Create: `src/fileVault/vault.ts`
- Create: `src/fileVault/index.ts`
- Modify: `src/index.ts`
- Test: `tests/file-vault.test.ts`
- Create: `docs-site/docs/guides/web2/file-vault.md`
- Modify: `docs-site/sidebars.js`
- Modify: `etc/cifer-sdk.api.md` by re-running the extractor

**Interfaces:**
- Consumes: `local.generateKeyPair`, `local.encryptFile`, `local.decryptFile`, `bytesToBase64`, `base64ToBytes`, `ML_KEM_768_PRIVATE_KEY_BYTES`, `fetchSecretPublicKey`, `blackbox.files.decryptFile`, `pollUntilComplete`, `download`
- Produces:

```ts
export type FileSource = Uint8Array | ArrayBuffer | Blob;

export interface SealFileParams {
  file: FileSource;
  /** Required when file is bytes, an ArrayBuffer, or a Blob with no name. File.name is used when this is omitted. */
  originalName?: string;
  secretId: bigint | number;
  chainId: number;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

export interface VaultFile {
  bytes: Uint8Array;
  blob: Blob;
}

export interface OpenFileParams {
  file: FileSource;
  secretId: bigint | number;
  chainId: number;
  /** Web2 session, or any object whose signer is a SignerAdapter. */
  session: { signer: SignerAdapter };
  readClient: ReadClient;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

export interface OpenedFile {
  bytes: Uint8Array;
  blob: Blob;
  originalName: string;
}

export function sealFile(params: SealFileParams): Promise<VaultFile>;
export function openFile(params: OpenFileParams): Promise<OpenedFile>;
```

`Uint8Array` includes a Node `Buffer`. `Blob` includes a browser or Node `File`. The SDK reads a `Blob` with `arrayBuffer()`. It does not read a React Native `file://` URI.

`sealFile` returns one zip:

```text
data.enc     local.encryptFile zip of the user bytes, key is the fresh ML-KEM public key
key.enc      local.encryptFile zip of the raw 2400-byte private key, key is the secret public key
vault.json   { "version": 1, "originalName": "<name>" }
```

`originalName` on the inner data zip is the caller's file name. The private-key zip uses `originalName: 'private-key.bin'`. `vault.json` is `JSON.stringify(manifest, null, 2)`. The plaintext private key stays in memory for the call. Fill that `Uint8Array` with `0` before returning. Do not log it. Do not write it to disk.

`openFile` extracts those three entries. It uploads `key.enc` as a `Blob` to `blackbox.files.decryptFile`, polls until the job status is `completed`, and downloads the plaintext private key. That download must be 2400 bytes. It then calls `local.decryptFile` on `data.enc`. The returned `originalName` is `vault.json`'s `originalName`, and it must match `metadata.originalName` from the data zip. Fill the downloaded private-key bytes with `0` before returning.

- [ ] **Step 1: Write the failing vault test**

Create `tests/file-vault.test.ts`:

```ts
import { unzipSync, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EncryptionError, DecryptionError } from '../src/internal/errors/index.js';
import { base64ToBytes } from '../src/local/encoding.js';
import { generateKeyPair } from '../src/local/keys.js';
import * as keys from '../src/local/keys.js';
import { openFile, sealFile } from '../src/fileVault/vault.js';

const decryptFile = vi.fn();
const pollUntilComplete = vi.fn();
const download = vi.fn();

vi.mock('../src/blackbox/files.js', () => ({
  decryptFile: (...args: unknown[]) => decryptFile(...args),
}));

vi.mock('../src/blackbox/jobs.js', () => ({
  pollUntilComplete: (...args: unknown[]) => pollUntilComplete(...args),
  download: (...args: unknown[]) => download(...args),
}));

const session = { signer: { getAddress: async () => '0x0000000000000000000000000000000000000001' } };
const readClient = { getBlockNumber: async () => 1n };

afterEach(() => {
  vi.restoreAllMocks();
  decryptFile.mockReset();
  pollUntilComplete.mockReset();
  download.mockReset();
});

describe('file vault', () => {
  it('seals bytes or a Blob into one zip and opens that zip', async () => {
    const secret = await generateKeyPair();
    const filePair = await generateKeyPair();
    vi.spyOn(keys, 'generateKeyPair').mockResolvedValue(filePair);
    const fetchPublicKey = vi.fn(async () => new Response(JSON.stringify({
      success: true,
      chainId: -1,
      secretId: 42,
      publicKey: secret.publicKey,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    const plain = new Uint8Array([1, 2, 3, 4, 5, 6, 7]);
    const sealed = await sealFile({
      file: plain,
      originalName: 'photo.jpg',
      secretId: 42,
      chainId: -1,
      blackboxUrl: 'https://blackbox.test',
      fetch: fetchPublicKey as unknown as typeof fetch,
    });

    const outer = unzipSync(sealed.bytes);
    expect(Object.keys(outer).sort()).toEqual(['data.enc', 'key.enc', 'vault.json']);
    expect(JSON.parse(new TextDecoder().decode(outer['vault.json']))).toMatchObject({
      version: 1,
      originalName: 'photo.jpg',
    });
    expect(sealed.blob).toBeInstanceOf(Blob);
    expect(new Uint8Array(await sealed.blob.arrayBuffer())).toEqual(sealed.bytes);

    decryptFile.mockResolvedValue({ jobId: 'job-1', message: 'started' });
    pollUntilComplete.mockResolvedValue({ status: 'completed', progress: 100 });
    download.mockResolvedValue(new Blob([base64ToBytes(filePair.privateKey)]));

    const opened = await openFile({
      file: sealed.blob,
      secretId: 42,
      chainId: -1,
      session: session as never,
      readClient: readClient as never,
      blackboxUrl: 'https://blackbox.test',
    });

    expect(opened.bytes).toEqual(plain);
    expect(opened.originalName).toBe('photo.jpg');
    expect(decryptFile).toHaveBeenCalledOnce();
    expect(decryptFile.mock.calls[0]?.[0]).toMatchObject({
      secretId: 42,
      chainId: -1,
    });
    expect(decryptFile.mock.calls[0]?.[0].file).toBeInstanceOf(Blob);
  });

  it('uses File.name and rejects a nameless Blob', async () => {
    const secret = await generateKeyPair();
    const fetchPublicKey = vi.fn(async () => new Response(JSON.stringify({
      success: true,
      chainId: 1,
      secretId: 7,
      publicKey: secret.publicKey,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const bytes = new Uint8Array([9, 8, 7]);
    await expect(sealFile({
      file: new Blob([bytes]),
      secretId: 7,
      chainId: 1,
      blackboxUrl: 'https://blackbox.test',
      fetch: fetchPublicKey as unknown as typeof fetch,
    })).rejects.toBeInstanceOf(EncryptionError);

    if (typeof File === 'function') {
      const sealed = await sealFile({
        file: new File([bytes], 'notes.txt'),
        secretId: 7,
        chainId: 1,
        blackboxUrl: 'https://blackbox.test',
        fetch: fetchPublicKey as unknown as typeof fetch,
      });
      const manifest = JSON.parse(new TextDecoder().decode(unzipSync(sealed.bytes)['vault.json']));
      expect(manifest.originalName).toBe('notes.txt');
    }
  });

  it('rejects a vault that is missing key.enc', async () => {
    const vault = zipSync({
      'data.enc': new Uint8Array([1, 2, 3]),
      'vault.json': new TextEncoder().encode(JSON.stringify({ version: 1, originalName: 'a.bin' })),
    });
    await expect(openFile({
      file: vault,
      secretId: 42,
      chainId: -1,
      session: session as never,
      readClient: readClient as never,
      blackboxUrl: 'https://blackbox.test',
    })).rejects.toBeInstanceOf(DecryptionError);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/file-vault.test.ts`
Expected: FAIL, cannot find `../src/fileVault/vault.js`.

- [ ] **Step 3: Implement the vault**

Create `src/fileVault/source.ts`:

```ts
export type FileSource = Uint8Array | ArrayBuffer | Blob;

export async function readFileSource(source: FileSource): Promise<Uint8Array> {
  if (source instanceof Uint8Array) return source;
  if (source instanceof ArrayBuffer) return new Uint8Array(source);
  return new Uint8Array(await source.arrayBuffer());
}

export function fileSourceName(source: FileSource): string | undefined {
  if (typeof Blob !== 'undefined' && source instanceof Blob && 'name' in source) {
    const name = (source as { name?: unknown }).name;
    if (typeof name === 'string' && name.length > 0) return name;
  }
  return undefined;
}
```

Create `src/fileVault/vault.ts`:

```ts
import { strToU8, unzipSync, zipSync } from 'fflate';
import type { ReadClient, SignerAdapter } from '../types/adapters.js';
import { EncryptionError, DecryptionError } from '../internal/errors/index.js';
import { fetchSecretPublicKey } from '../blackbox/publicKey.js';
import { decryptFile as decryptRemoteFile } from '../blackbox/files.js';
import { download, pollUntilComplete } from '../blackbox/jobs.js';
import { base64ToBytes, bytesToBase64 } from '../local/encoding.js';
import { decryptFile as decryptLocalFile, encryptFile } from '../local/fileZip.js';
import { generateKeyPair, ML_KEM_768_PRIVATE_KEY_BYTES } from '../local/keys.js';
import { fileSourceName, readFileSource, type FileSource } from './source.js';

export type { FileSource };

export const VAULT_VERSION = 1;
export const VAULT_DATA_ENTRY = 'data.enc';
export const VAULT_KEY_ENTRY = 'key.enc';
export const VAULT_MANIFEST = 'vault.json';
const PRIVATE_KEY_NAME = 'private-key.bin';

export interface SealFileParams {
  file: FileSource;
  originalName?: string;
  secretId: bigint | number;
  chainId: number;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

export interface VaultFile {
  bytes: Uint8Array;
  blob: Blob;
}

export interface OpenFileParams {
  file: FileSource;
  secretId: bigint | number;
  chainId: number;
  session: { signer: SignerAdapter };
  readClient: ReadClient;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

export interface OpenedFile {
  bytes: Uint8Array;
  blob: Blob;
  originalName: string;
}

interface VaultManifest {
  version: number;
  originalName: string;
}

function toBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as Uint8Array<ArrayBuffer>]);
}

function toVaultFile(bytes: Uint8Array): VaultFile {
  return { bytes, blob: toBlob(bytes) };
}

export async function sealFile(params: SealFileParams): Promise<VaultFile> {
  const bytes = await readFileSource(params.file);
  if (bytes.length === 0) {
    throw new EncryptionError('Empty files are not decryptable by blackbox file decrypt');
  }
  const originalName = params.originalName ?? fileSourceName(params.file);
  if (!originalName) {
    throw new EncryptionError('originalName is required when file has no name');
  }

  const secret = await fetchSecretPublicKey({
    chainId: params.chainId,
    secretId: params.secretId,
    blackboxUrl: params.blackboxUrl,
    fetch: params.fetch,
  });
  const pair = await generateKeyPair();
  const privateKeyBytes = base64ToBytes(pair.privateKey);
  try {
    const data = await encryptFile({
      publicKey: pair.publicKey,
      bytes,
      originalName,
    });
    const key = await encryptFile({
      publicKey: secret.publicKey,
      bytes: privateKeyBytes,
      originalName: PRIVATE_KEY_NAME,
    });
    const manifest: VaultManifest = { version: VAULT_VERSION, originalName };
    const vault = zipSync({
      [VAULT_DATA_ENTRY]: data.zip,
      [VAULT_KEY_ENTRY]: key.zip,
      [VAULT_MANIFEST]: strToU8(JSON.stringify(manifest, null, 2)),
    }, { level: 9 });
    return toVaultFile(vault);
  } finally {
    privateKeyBytes.fill(0);
  }
}

export async function openFile(params: OpenFileParams): Promise<OpenedFile> {
  const vaultBytes = await readFileSource(params.file);
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(vaultBytes);
  } catch (err) {
    throw new DecryptionError('Invalid vault zip', err instanceof Error ? err : undefined);
  }
  const dataZip = entries[VAULT_DATA_ENTRY];
  const keyZip = entries[VAULT_KEY_ENTRY];
  const manifestBytes = entries[VAULT_MANIFEST];
  if (!dataZip || !keyZip || !manifestBytes) {
    throw new DecryptionError('Invalid vault zip: missing data.enc, key.enc, or vault.json');
  }
  let manifest: VaultManifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as VaultManifest;
  } catch (err) {
    throw new DecryptionError('Invalid vault.json', err instanceof Error ? err : undefined);
  }
  if (manifest.version !== VAULT_VERSION || typeof manifest.originalName !== 'string' || manifest.originalName.length === 0) {
    throw new DecryptionError('Invalid vault.json');
  }

  const job = await decryptRemoteFile({
    chainId: params.chainId,
    secretId: params.secretId,
    file: toBlob(keyZip),
    signer: params.session.signer,
    readClient: params.readClient,
    blackboxUrl: params.blackboxUrl,
    fetch: params.fetch,
  });
  const finished = await pollUntilComplete(job.jobId, params.blackboxUrl, { fetch: params.fetch });
  if (finished.status !== 'completed') {
    throw new DecryptionError(`File decryption job ${finished.status}`);
  }
  const downloaded = await download(job.jobId, {
    blackboxUrl: params.blackboxUrl,
    chainId: params.chainId,
    secretId: params.secretId,
    signer: params.session.signer,
    readClient: params.readClient,
    fetch: params.fetch,
  });
  const privateKeyBytes = new Uint8Array(await downloaded.arrayBuffer());
  try {
    if (privateKeyBytes.length !== ML_KEM_768_PRIVATE_KEY_BYTES) {
      throw new DecryptionError(`Private key must be ${ML_KEM_768_PRIVATE_KEY_BYTES} bytes, got ${privateKeyBytes.length}`);
    }
    const opened = await decryptLocalFile({
      privateKey: bytesToBase64(privateKeyBytes),
      zip: dataZip,
    });
    if (opened.metadata.originalName !== manifest.originalName) {
      throw new DecryptionError('Vault originalName does not match the data file');
    }
    return { bytes: opened.bytes, blob: toBlob(opened.bytes), originalName: manifest.originalName };
  } finally {
    privateKeyBytes.fill(0);
  }
}
```

Create `src/fileVault/index.ts`:

```ts
export { sealFile, openFile, VAULT_VERSION } from './vault.js';
export type { FileSource, OpenedFile, OpenFileParams, SealFileParams, VaultFile } from './vault.js';
```

`FileSource` resolves through the `export type { FileSource };` already in `vault.ts`.

In `src/index.ts`, immediately after `export * as local from './local/index.js'`, add:

```ts
/**
 * One-zip file encryption. The data file stays on the device.
 * Blackbox only decrypts the wrapped ML-KEM private key.
 *
 * @public
 */
export * as fileVault from './fileVault/index.js';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/file-vault.test.ts tests/local-file.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the guide**

Create `docs-site/docs/guides/web2/file-vault.md`:

```md
---
sidebar_position: 5
---

# File Vault

`fileVault.sealFile` encrypts a file on the device to a fresh ML-KEM-768 key, then encrypts that private key to a Blackbox secret. It returns one zip. `fileVault.openFile` takes that zip back.

Pass a `Uint8Array`, an `ArrayBuffer`, a `Blob`, or a `File`. A Node `Buffer` is a `Uint8Array`. `File.name` is the stored name. Pass `originalName` for bytes or a `Blob` that has no name. Read a React Native `file://` URI in the app, then pass the bytes.

```typescript
import { fileVault } from 'cifer-sdk';

const sealed = await fileVault.sealFile({
  file,
  originalName: 'photo.jpg',
  secretId: 42,
  chainId: -1,
  blackboxUrl,
});

const opened = await fileVault.openFile({
  file: sealed.bytes,
  secretId: 42,
  chainId: -1,
  session,
  readClient,
  blackboxUrl,
});
```

`sealed.bytes` and `sealed.blob` are the same zip. Store one of them. The zip contains `data.enc`, `key.enc`, and `vault.json`. Blackbox decrypts `key.enc`. The user file is decrypted locally. `opened.bytes` is the original file and `opened.originalName` is the name from `vault.json`.
```

In `docs-site/sidebars.js`, after `'guides/web2/local-encryption'`, add `'guides/web2/file-vault'`.

- [ ] **Step 6: Refresh the API report and typecheck**

Run: `npm run build:types && npm run docs:api-report && npm test`
Expected: type emit succeeds, `etc/cifer-sdk.api.md` lists `fileVault`, tests PASS.

- [ ] **Step 7: Commit**

```bash
git add src/fileVault/source.ts src/fileVault/vault.ts src/fileVault/index.ts src/index.ts tests/file-vault.test.ts docs-site/docs/guides/web2/file-vault.md docs-site/sidebars.js etc/cifer-sdk.api.md
git commit -m "feat(sdk): seal a file and its ML-KEM key into one vault zip"
```

---

## Self-review

- Spec coverage: payload wire format is Task 2. File zip without `secretId` or `chainId` is Task 3. Blackbox acceptance of that zip is Task 4. `mlkem` exact `2.5.0` is Task 1. `generateKeyPair` is Task 5. `decryptPayload` is Task 6. `decryptFile` is Task 7. Local docs are Task 8. `fileVault.sealFile` / `openFile`, one zip, and `File`/`Blob`/bytes input are Task 9. Hex default so remote `decryptPayload` opens the payload is Task 2. Base64 DEK wrap is Task 2. Empty-file rejection is Task 3. Callers who already have a Blackbox secret load its public key with `fetchSecretPublicKey`, except `fileVault.sealFile`, which fetches it. VEIL CCE1 migration, React Native `file://` reads, and a `web2.fileVault` chainId wrapper are out of scope.
- Placeholder scan: no TBD.
- Type consistency: `generateKeyPair()` returns `{ publicKey, privateKey }`, both base64, raw lengths 1184 and 2400. `encryptPayload({ publicKey, plaintext, outputFormat })` returns `{ cifer, encryptedMessage, outputFormat }`. `decryptPayload({ privateKey, cifer, encryptedMessage, inputFormat })` returns `{ plaintext }`. `inputFormat` default `'hex'` matches `outputFormat` default `'hex'`. `encryptFile({ publicKey, bytes, originalName, chunkSize, timestamp })` returns `{ zip, metadata }`. `decryptFile({ privateKey, zip })` returns `{ bytes, metadata }`. `sealFile({ file, originalName, secretId, chainId, blackboxUrl })` returns `{ bytes, blob }`. `openFile({ file, secretId, chainId, session, readClient, blackboxUrl })` returns `{ bytes, blob, originalName }`. `file` is `Uint8Array | ArrayBuffer | Blob`. `session` is `{ signer: SignerAdapter }`. Vault entries are `data.enc`, `key.enc`, and `vault.json` with `version: 1`. File `cifers` stay base64. `BlackboxFileMetadata` has no `secretId` and no `chainId`. Encrypt throws `EncryptionError`. Decrypt throws `DecryptionError`. `decryptBuffer` and `prefixedHexToBytes` are not on the public barrel.
