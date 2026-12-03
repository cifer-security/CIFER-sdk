# SDK Local Encryption Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a local encryption capability to `cifer-sdk` that encrypts payloads and files with a secret's ML-KEM-768 public key using the same wire format as CIFER Blackbox, so Blackbox `decryptPayload` and file decrypt can open the result.

**Architecture:** New `blackbox.local` namespace runs ML-KEM-768 encapsulation plus HKDF-SHA256 plus AES-256-GCM on the caller. Plaintext never goes to Blackbox. `encryptPayload` and `encryptFile` take the base64 public key the caller already loaded with `fetchSecretPublicKey`. They do not take `secretId` or `chainId`, and they do not fetch the key. Decryption of the ML-KEM private key stays on Blackbox. The SDK does not expose a local ML-KEM decrypt.

**Tech Stack:** TypeScript ESM + CJS dual build, Vitest, `mlkem@^2.7.0`, `@noble/ciphers@^1.3.0`, existing `@noble/hashes@^1.4.0`, `fflate@^0.8.2`. Repo root: `/Users/mohsinriaz/Mohsin/Development/Netick/L2/cifer/CIFER-sdk`.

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
- Public key must decode to exactly 1184 bytes. Otherwise throw `EncryptionError`.
- Do not log plaintext, public keys, shared secrets, AES keys, or IVs.
- Do not add a public function that decapsulates with an ML-KEM private key.
- Do not change `blackbox.payload.encryptPayload`. That function still POSTs plaintext to `/encrypt-payload`.
- Node engine stays `>=18`. Use `@noble/ciphers` 1.x. Do not bump `@noble/hashes` to 2.x.
- HKDF golden vector, IKM = 32 bytes of `0x11`: key `4a6e49943df9e345e233929093a0241a251f2a17056108d13b3405de5640045e`, IV `6133c008b1ae1b0ae049a593`.

## Out of scope

VEIL media bulk stays CCE1 (`bulk.bin` plus a wrap of `base64(DEK)`). Blackbox file decrypt does not open CCE1. VEIL keeps calling `decryptPayload` on the wrap. A later VEIL change can replace `VEIL/src/services/crypto/mlkem.ts` `postQuantumEncrypt` with `blackbox.local.encryptPayload({ outputFormat: 'base64' })`. That migration is not part of this plan.

## File structure

- Create: `src/blackbox/local/encoding.ts` — base64 and `0x` hex, no Node `Buffer` requirement
- Create: `src/blackbox/local/derive.ts` — HKDF key and IV
- Create: `src/blackbox/local/encrypt.ts` — string and buffer hybrid encrypt
- Create: `src/blackbox/local/fileZip.ts` — Blackbox chunk zip
- Create: `src/blackbox/local/index.ts` — public barrel
- Create: `tests/blackbox-local-encrypt.test.ts`
- Create: `tests/blackbox-local-file.test.ts`
- Create: `docs-site/docs/guides/web2/local-encryption.md`
- Modify: `package.json` dependencies
- Modify: `src/blackbox/index.ts`
- Modify: `CIFER-blackbox/app/src/api/controller.ts` uploaded-zip metadata check
- Modify: `docs-site/sidebars.js`
- Modify: `etc/cifer-sdk.api.md` via `npm run docs:api-report`

---

### Task 1: Encoding and HKDF

**Files:**
- Modify: `package.json` dependencies
- Create: `src/blackbox/local/encoding.ts`
- Create: `src/blackbox/local/derive.ts`
- Test: `tests/blackbox-local-encrypt.test.ts`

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
"mlkem": "^2.7.0"
```

Run: `npm install`
Expected: lockfile updates, install exits 0.

- [ ] **Step 2: Write the failing HKDF test**

Create `tests/blackbox-local-encrypt.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { deriveAesKeyAndIv } from '../src/blackbox/local/derive.js';
import { bytesToBase64, bytesToPrefixedHex, base64ToBytes } from '../src/blackbox/local/encoding.js';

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

Run: `npx vitest run tests/blackbox-local-encrypt.test.ts`
Expected: FAIL, cannot find `../src/blackbox/local/derive.js`.

- [ ] **Step 4: Implement encoding and HKDF**

Create `src/blackbox/local/encoding.ts`:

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

Create `src/blackbox/local/derive.ts`:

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

Run: `npx vitest run tests/blackbox-local-encrypt.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/blackbox/local/encoding.ts src/blackbox/local/derive.ts tests/blackbox-local-encrypt.test.ts
git commit -m "feat(sdk): add Blackbox-compatible HKDF and byte encoding"
```

---

### Task 2: Local payload encrypt

**Files:**
- Create: `src/blackbox/local/encrypt.ts`
- Modify: `tests/blackbox-local-encrypt.test.ts`
- Modify: `src/blackbox/index.ts`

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

Append to `tests/blackbox-local-encrypt.test.ts`:

```ts
import { createDecipheriv, hkdfSync } from 'node:crypto';
import { MlKem768 } from 'mlkem';
import { EncryptionError } from '../src/internal/errors/index.js';
import { encryptPayload } from '../src/blackbox/local/encrypt.js';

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

Run: `npx vitest run tests/blackbox-local-encrypt.test.ts`
Expected: FAIL, `encryptPayload` is not exported.

- [ ] **Step 3: Implement payload encrypt**

Create `src/blackbox/local/encrypt.ts`:

```ts
import { gcm } from '@noble/ciphers/aes.js';
import { MlKem768 } from 'mlkem';
import type { OutputFormat } from '../../types/common.js';
import { EncryptionError } from '../../internal/errors/index.js';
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

Export from `src/blackbox/index.ts` after the public-key export:

```ts
export * as local from './local/index.js';
```

Create `src/blackbox/local/index.ts` with only the payload export for now:

```ts
export { encryptPayload, CIFER_BYTES, ML_KEM_768_PUBLIC_KEY_BYTES } from './encrypt.js';
export type { LocalEncryptPayloadParams, LocalEncryptPayloadResult } from './encrypt.js';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/blackbox-local-encrypt.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/blackbox/local/encrypt.ts src/blackbox/local/index.ts src/blackbox/index.ts tests/blackbox-local-encrypt.test.ts
git commit -m "feat(sdk): encrypt payloads locally with a secret public key"
```

---

### Task 3: Local file zip

**Files:**
- Create: `src/blackbox/local/fileZip.ts`
- Modify: `src/blackbox/local/encrypt.ts` (add `encryptBuffer`)
- Modify: `src/blackbox/local/index.ts`
- Test: `tests/blackbox-local-file.test.ts`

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

Create `tests/blackbox-local-file.test.ts`:

```ts
import { createDecipheriv, hkdfSync } from 'node:crypto';
import { unzipSync } from 'fflate';
import { MlKem768 } from 'mlkem';
import { describe, expect, it } from 'vitest';
import { EncryptionError } from '../src/internal/errors/index.js';
import { encryptFile } from '../src/blackbox/local/fileZip.js';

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

Run: `npx vitest run tests/blackbox-local-file.test.ts`
Expected: FAIL, `fileZip.js` missing.

- [ ] **Step 3: Implement buffer encrypt and the zip**

In `src/blackbox/local/encrypt.ts`, change `encryptUtf8` so the AES step takes `Uint8Array`, and add:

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

Create `src/blackbox/local/fileZip.ts`:

```ts
import { zipSync, strToU8 } from 'fflate';
import { sha256 } from '@noble/hashes/sha2.js';
import { EncryptionError } from '../../internal/errors/index.js';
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

Add to `src/blackbox/local/index.ts`:

```ts
export { encryptFile, DEFAULT_FILE_CHUNK_SIZE } from './fileZip.js';
export type { BlackboxFileMetadata, LocalEncryptFileParams, LocalEncryptFileResult } from './fileZip.js';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/blackbox-local-file.test.ts tests/blackbox-local-encrypt.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/blackbox/local/encrypt.ts src/blackbox/local/fileZip.ts src/blackbox/local/index.ts tests/blackbox-local-file.test.ts
git commit -m "feat(sdk): encrypt files locally into the Blackbox chunk zip"
```

---

### Task 4: Accept a zip that has no secret id

Local `encryptFile` does not receive `secretId` or `chainId`, so `metadata.json` omits both. Blackbox's uploaded-zip decrypt currently returns 400 `Invalid metadata: missing secretId or originalHash` when `secretId` is absent (`CIFER-blackbox/app/src/api/controller.ts` around the `metadata.secretId` check). The decrypt request already carries `secretId` and `chainId` in the signed data. Keep the mismatch check when the zip includes those fields. Accept the zip when they are absent.

**Files:**
- Create: `CIFER-blackbox/app/src/utils/fileMetadataGuard.ts`
- Modify: `CIFER-blackbox/app/src/api/controller.ts` (both zip metadata checks: uploaded decrypt and decrypt-existing)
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

Create `CIFER-blackbox/app/src/utils/fileMetadataGuard.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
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
    expect(assertChunkedFileMetadata(base, 42, -1)).toBeNull();
  });

  it('rejects a zip labeled with a different secretId', () => {
    expect(assertChunkedFileMetadata({ ...base, secretId: 7 }, 42, -1)).toBe(
      'Secret ID mismatch: file encrypted with secretId 7, but requesting decrypt with secretId 42',
    );
  });

  it('rejects a zip labeled with a different chainId', () => {
    expect(assertChunkedFileMetadata({ ...base, chainId: 1 }, 42, -1)).toBe(
      'Chain ID mismatch: file encrypted on chain 1, but requesting decrypt on chain -1',
    );
  });

  it('still requires originalHash and cifers', () => {
    expect(assertChunkedFileMetadata({ ...base, originalHash: '' }, 42, -1)).toBe(
      'Invalid metadata: missing originalHash',
    );
    expect(assertChunkedFileMetadata({ ...base, cifers: [] }, 42, -1)).toBe(
      'Invalid metadata: missing cifers field',
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run from `CIFER-blackbox/app`: `npx vitest run src/utils/fileMetadataGuard.test.ts`
Expected: FAIL, `fileMetadataGuard` is not defined.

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

In `controller.ts`, replace both inline metadata checks (the uploaded-zip block that currently requires `metadata.secretId`, and the decrypt-existing block) with:

```ts
const metadataError = assertChunkedFileMetadata(metadata, secretId, chainId);
if (metadataError) {
  res.status(400).json({ error: metadataError });
  return;
}
```

Leave the chunk-file extraction that follows each check as it is. Import `assertChunkedFileMetadata` next to the existing `fileHelpers` import.

- [ ] **Step 4: Run the test to verify it passes**

Run from `CIFER-blackbox/app`: `npx vitest run src/utils/fileMetadataGuard.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add app/src/utils/fileMetadataGuard.ts app/src/utils/fileMetadataGuard.test.ts app/src/api/controller.ts
git commit -m "fix(blackbox): decrypt local file zips that omit secret id"
```

Run the commit from `CIFER-blackbox`.

---

### Task 5: Docs and API report

**Files:**
- Create: `docs-site/docs/guides/web2/local-encryption.md`
- Modify: `docs-site/sidebars.js` (insert `'guides/web2/local-encryption'` after `'guides/web2/text-encryption'`)
- Modify: `docs-site/docs/guides/web2/text-encryption.md` (add one paragraph after the Encrypt section pointing at the local guide)
- Modify: `etc/cifer-sdk.api.md` by running the extractor

**Interfaces:**
- Consumes: `blackbox.local.encryptPayload`, `blackbox.local.encryptFile`, existing `fetchSecretPublicKey`

- [ ] **Step 1: Write the guide**

Create `docs-site/docs/guides/web2/local-encryption.md`:

```md
---
sidebar_position: 4
---

# Local Encryption

Encrypt on the device with the secret's ML-KEM public key. Blackbox decrypts the result. The plaintext is not uploaded.

Load the public key with `fetchSecretPublicKey`. Pass that string into `blackbox.local`. These functions do not take `secretId` or `chainId`.

`blackbox.payload.encryptPayload` still sends the plaintext to Blackbox.

## Payload

```typescript
import { blackbox } from 'cifer-sdk';

const { publicKey } = await blackbox.publicKey.fetchSecretPublicKey({
  chainId: -1,
  secretId: 42,
  blackboxUrl,
});

const encrypted = await blackbox.local.encryptPayload({
  publicKey,
  plaintext: 'My secret message',
});

const decrypted = await client.payload.decryptPayload({
  secretId: 42,
  cifer: encrypted.cifer,
  encryptedMessage: encrypted.encryptedMessage,
});
```

The default format is hex. `decryptPayload` defaults to hex, so omit `inputFormat`. To store base64, pass `outputFormat: 'base64'` and pass `inputFormat: 'base64'` to `decryptPayload`.

A 32-byte data key is wrapped as a string: `plaintext` is `base64(dek)`, and `decryptPayload` returns that same base64 string.

## File

```typescript
const file = await blackbox.local.encryptFile({
  publicKey,
  bytes,
  originalName: 'photo.jpg',
});
```

`file.zip` is the Blackbox chunk archive (`chunk_0.enc`, `metadata.json`, ...). `metadata.json` has no `secretId` and no `chainId`. Upload that zip to the existing file decrypt job, which already names the secret. `metadata.cifers` are base64.

Keep `publicKey` cached and call `blackbox.local.encryptPayload({ publicKey, plaintext })` when the device is offline.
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
git commit -m "docs(sdk): document local public-key encryption"
```

---

## Self-review

- Spec coverage: payload wire format is Task 2. File zip without `secretId` or `chainId` is Task 3. Blackbox acceptance of that zip is Task 4. Hex default so `decryptPayload` opens the payload is Task 2. Base64 DEK wrap is Task 2. Empty-file rejection is Task 3. Docs are Task 5. Callers load the key with the existing `fetchSecretPublicKey`. VEIL CCE1 migration is explicitly out of scope.
- Placeholder scan: no TBD.
- Type consistency: `encryptPayload({ publicKey, plaintext, outputFormat })` and `encryptFile({ publicKey, bytes, originalName, chunkSize, timestamp })` are the only local encrypt functions. `outputFormat` default `'hex'`. File `cifers` stay base64. `BlackboxFileMetadata` has no `secretId` and no `chainId`.
