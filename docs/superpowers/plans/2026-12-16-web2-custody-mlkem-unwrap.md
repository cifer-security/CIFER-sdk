# Web2 Custody Key ML-KEM Unwrap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `web2.auth.v2.login`, `verifyEmail`, and `resetPassword` generate an ephemeral ML-KEM-768 key, send `mlkemPublicKey`, decrypt Blackbox's wrap, and return the same hex Ed25519 seed they return today.

**Architecture:** A private helper in `src/web2/authV2.ts` calls `local.generateKeyPair` after the existing local checks, posts `mlkemPublicKey` with the current JSON body, and on `200` calls `local.decryptPayload` with `inputFormat: 'base64'`. The ML-KEM private key is a local variable. `CustodyKeyResult.privateKey` stays a 64-character lowercase hex seed. Register, resend, forgot-password, and delete-account are unchanged.

**Tech Stack:** TypeScript ESM, Vitest, existing `local.generateKeyPair`, `local.encryptPayload`, and `local.decryptPayload`. Repo root: `/Users/mohsinriaz/Mohsin/Development/Netick/L2/cifer/CIFER-sdk`.

## Global Constraints

- `CustodyKeyResult` stays as it is. `privateKey` is the lowercase 64-character Ed25519 seed. `publicKey` is the lowercase 64-character Ed25519 point.
- `login`, `verifyEmail`, and `resetPassword` keep their parameter types. Callers do not pass an ML-KEM key and do not call `local.decryptPayload`.
- The SDK does not return an `Ed25519Signer`.
- The SDK does not write the seed, the ML-KEM private key, or the wrap to disk, `localStorage`, `indexedDB`, or a module variable.
- After the checks these functions already make, and only when a request is about to be sent, the function calls `local.generateKeyPair()` and adds `mlkemPublicKey` (base64, 1184 raw bytes) to the JSON body.
- That field is sent on every network call of `POST /web2/v2/auth/login`, `POST /web2/v2/auth/verify-email`, and `POST /web2/v2/auth/reset-password`, including a later `401` or `503`.
- A call that throws before `fetch` does not generate a keypair.
- Each call generates a new keypair. The ML-KEM private key is used only to decrypt that response, then dropped.
- `register`, `resendOtp`, `forgotPassword`, and `deleteAccount` do not send `mlkemPublicKey`.
- On `200`, open `privateKey.cifer` and `privateKey.encryptedMessage` with `local.decryptPayload`, `inputFormat: 'base64'`.
- The plaintext must match `^[0-9a-f]{64}$`. That string is `CustodyKeyResult.privateKey`.
- A `200` body whose `privateKey` is a string is invalid.
- A non-2xx response throws `Web2AuthError` with the blackbox `error` string and does not decrypt.
- A missing wrap, a `DecryptionError`, a non-hex plaintext, a bad `principalId`, a bad `publicKey`, or a bad `nodeRegistrationStatus` throws `Web2AuthError` with the message `Custody key response is invalid`.
- That message does not contain the seed, the ML-KEM key, `cifer`, or `encryptedMessage`.
- Passwords, OTPs, provider tokens, the seed, the ML-KEM private key, and `mlkemPublicKey` are not logged.
- No change to `local.generateKeyPair`, `local.encryptPayload`, or `local.decryptPayload`. No Ed25519 dependency. No package version bump.

## File structure

- Create: `tests/helpers/wrappedCustodyResponse.ts` — test fetch helper that wraps a known seed to the `mlkemPublicKey` the SDK just sent
- Modify: `src/web2/authV2.ts` — generate, send, and decrypt inside login, verify-email, and reset-password
- Modify: `src/types/web2.ts` — `CustodyKeyResult` comment
- Modify: `tests/web2-auth-v2-login.test.ts`
- Modify: `tests/web2-auth-v2-register.test.ts`
- Modify: `tests/web2-auth-v2-reset.test.ts`
- Modify: `tests/web2-auth-v2-delete.test.ts`
- Modify: `docs-site/docs/changelog.md`

---

### Task 1: Login sends `mlkemPublicKey` and returns the hex seed

**Files:**
- Create: `tests/helpers/wrappedCustodyResponse.ts`
- Modify: `tests/web2-auth-v2-login.test.ts`
- Modify: `src/web2/authV2.ts`

**Interfaces:**
- Consumes: `local.generateKeyPair(): Promise<{ publicKey: string; privateKey: string }>`, `local.decryptPayload({ privateKey, cifer, encryptedMessage, inputFormat }): Promise<{ plaintext: string }>`, `local.encryptPayload({ publicKey, plaintext, outputFormat }): Promise<{ cifer: string; encryptedMessage: string; outputFormat: 'hex' | 'base64' }>`
- Produces:
  - `postForCustodyKey(endpoint: string, blackboxUrl: string, jsonBody: Record<string, string>, fetchImpl: typeof fetch | undefined): Promise<CustodyKeyResult>`
  - `openCustodyResponse(body: unknown, mlkemPrivateKey: string): Promise<CustodyKeyResult>`
  - Both stay unexported. `CustodyKeyResult.privateKey` is the hex seed.

- [ ] **Step 1: Write the failing login tests**

Create `tests/helpers/wrappedCustodyResponse.ts`:

```ts
import { encryptPayload } from '../../src/local/encrypt.js';

export async function wrappedCustodyResponse(
  init: RequestInit | undefined,
  fields: {
    principalId: string;
    publicKey: string;
    seed: string;
    nodeRegistrationStatus: 'complete' | 'partial' | 'failed' | 'pending';
  },
): Promise<Response> {
  const sent = JSON.parse(String(init?.body)) as { mlkemPublicKey?: string };
  if (typeof sent.mlkemPublicKey !== 'string') {
    throw new Error('mlkemPublicKey missing');
  }
  const wrapped = await encryptPayload({
    publicKey: sent.mlkemPublicKey,
    plaintext: fields.seed,
    outputFormat: 'base64',
  });
  return new Response(
    JSON.stringify({
      principalId: fields.principalId,
      publicKey: fields.publicKey,
      privateKey: {
        cifer: wrapped.cifer,
        encryptedMessage: wrapped.encryptedMessage,
      },
      nodeRegistrationStatus: fields.nodeRegistrationStatus,
    }),
    { status: 200 },
  );
}
```

Replace `tests/web2-auth-v2-login.test.ts` with:

```ts
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { login } from '../src/web2/authV2.js';
import { Web2AuthError } from '../src/internal/errors/index.js';
import { base64ToBytes } from '../src/local/encoding.js';
import { wrappedCustodyResponse } from './helpers/wrappedCustodyResponse.js';

const publicKey = 'ab'.repeat(32);
const privateKey = 'cd'.repeat(32);

function mockCustody(
  nodeRegistrationStatus: 'complete' | 'partial' | 'failed' | 'pending',
  principalId = 'p-old',
  seed = privateKey,
) {
  vi.mocked(fetch).mockImplementation(async (_url, init) =>
    wrappedCustodyResponse(init, {
      principalId,
      publicKey,
      seed,
      nodeRegistrationStatus,
    }),
  );
}

function sentBody(): Record<string, string> {
  return JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, string>;
}

describe('web2.auth.v2.login password', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the custody key for an existing email and password', async () => {
    mockCustody('complete');

    const result = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010/',
    });

    expect(result).toEqual({
      principalId: 'p-old',
      publicKey,
      privateKey,
      nodeRegistrationStatus: 'complete',
    });
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/login',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const body = sentBody();
    expect(body).toMatchObject({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
    });
    expect(base64ToBytes(body.mlkemPublicKey)).toHaveLength(1184);
  });

  it('returns the key when node registration failed', async () => {
    mockCustody('failed');

    const result = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.nodeRegistrationStatus).toBe('failed');
    expect(result.privateKey).toBe(privateKey);
  });

  it('returns the key when node registration is pending', async () => {
    mockCustody('pending');

    const result = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.nodeRegistrationStatus).toBe('pending');
    expect(result.privateKey).toBe(privateKey);
  });

  it('sends a new mlkemPublicKey on each login', async () => {
    mockCustody('complete');

    await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });
    await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });

    const first = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as { mlkemPublicKey: string };
    const second = JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body)) as { mlkemPublicKey: string };
    expect(first.mlkemPublicKey).not.toBe(second.mlkemPublicKey);
  });

  it('throws Web2AuthError when the password is rejected', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Invalid email or password' }), { status: 401 }),
    );

    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: 'wrong-password',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      name: 'Web2AuthError',
      message: 'Invalid email or password',
    }));
    expect(base64ToBytes(sentBody().mlkemPublicKey)).toHaveLength(1184);
  });

  it('rejects a wrap that does not decrypt', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey,
          privateKey: { cifer: 'aaaa', encryptedMessage: 'bbbb' },
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 },
      ),
    );

    const error = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Web2AuthError);
    expect((error as Web2AuthError).message).toBe('Custody key response is invalid');
    expect((error as Web2AuthError).message).not.toContain('aaaa');
  });

  it('rejects a string privateKey', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey,
          privateKey,
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 },
      ),
    );

    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: 'existing-password',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      message: 'Custody key response is invalid',
    }));
  });

  it('rejects a decrypted value that is not 64 lowercase hex', async () => {
    mockCustody('complete', 'p-old', 'not-a-seed');

    const error = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Web2AuthError);
    expect((error as Web2AuthError).message).toBe('Custody key response is invalid');
    expect((error as Web2AuthError).message).not.toContain('not-a-seed');
  });

  it('does not call fetch for a missing password', async () => {
    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: '',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({ message: 'password is required' }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not persist or log the key from this module', () => {
    const source = readFileSync(new URL('../src/web2/authV2.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/localStorage|indexedDB|writeFile|createWriteStream/);
    expect(source).not.toMatch(/console\.(log|debug|info|warn|error)/);
  });
});

describe('web2.auth.v2.login social', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the provider token and omits email when it was not passed', async () => {
    mockCustody('partial', 'p-social');

    const result = await login({
      method: 'social',
      provider: 'google',
      token: 'provider-token',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.principalId).toBe('p-social');
    expect(result.privateKey).toBe(privateKey);
    expect(result.nodeRegistrationStatus).toBe('partial');
    const body = sentBody();
    expect(body).toMatchObject({
      method: 'social',
      provider: 'google',
      token: 'provider-token',
    });
    expect(body).not.toHaveProperty('email');
    expect(base64ToBytes(body.mlkemPublicKey)).toHaveLength(1184);
  });

  it('includes email when the caller passed it', async () => {
    mockCustody('complete', 'p-social');

    await login({
      method: 'social',
      provider: 'apple',
      token: 'apple-token',
      email: 'person@example.com',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(sentBody().email).toBe('person@example.com');
  });

  it('rejects an unknown provider before fetch', async () => {
    await expect(
      login({
        method: 'social',
        provider: 'github' as 'google',
        token: 't',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      message: 'provider must be google, facebook, or apple',
    }));
    expect(fetch).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the login tests to verify they fail**

Run: `npx vitest run tests/web2-auth-v2-login.test.ts`

Expected: FAIL. `returns the custody key for an existing email and password` throws `mlkemPublicKey missing`. `rejects a string privateKey` does not throw, because the current code still accepts a hex string. `rejects a wrap that does not decrypt` can pass already: a non-string `privateKey` is already invalid.

- [ ] **Step 3: Decrypt inside login**

In `src/web2/authV2.ts`, add these imports beside the existing ones:

```ts
import { generateKeyPair } from '../local/keys.js';
import { decryptPayload } from '../local/decrypt.js';
import { DecryptionError } from '../internal/errors/index.js';
```

Keep the existing `Web2AuthError` import. `DecryptionError` and `Web2AuthError` both come from `../internal/errors/index.js`, so use one import:

```ts
import { DecryptionError, Web2AuthError } from '../internal/errors/index.js';
```

Add `openCustodyResponse` and `postForCustodyKey` beside the existing `readCustodyKey`. Do not delete `readCustodyKey` in this task. `verifyEmail` and `resetPassword` still call it until Task 2.

```ts
function isWrap(value: unknown): value is { cifer: string; encryptedMessage: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.cifer === 'string' && typeof record.encryptedMessage === 'string';
}

async function openCustodyResponse(body: unknown, mlkemPrivateKey: string): Promise<CustodyKeyResult> {
  if (!body || typeof body !== 'object') {
    throw new Web2AuthError('Custody key response is invalid');
  }
  const record = body as Record<string, unknown>;
  const { principalId, publicKey, privateKey, nodeRegistrationStatus } = record;
  const statusOk =
    nodeRegistrationStatus === 'complete' ||
    nodeRegistrationStatus === 'partial' ||
    nodeRegistrationStatus === 'failed' ||
    nodeRegistrationStatus === 'pending';
  if (
    typeof principalId !== 'string' ||
    principalId.length === 0 ||
    typeof publicKey !== 'string' ||
    !HEX_64.test(publicKey) ||
    !isWrap(privateKey) ||
    !statusOk
  ) {
    throw new Web2AuthError('Custody key response is invalid');
  }
  let plaintext: string;
  try {
    const opened = await decryptPayload({
      privateKey: mlkemPrivateKey,
      cifer: privateKey.cifer,
      encryptedMessage: privateKey.encryptedMessage,
      inputFormat: 'base64',
    });
    plaintext = opened.plaintext;
  } catch (err) {
    if (err instanceof DecryptionError) {
      throw new Web2AuthError('Custody key response is invalid');
    }
    throw err;
  }
  if (!HEX_64.test(plaintext)) {
    throw new Web2AuthError('Custody key response is invalid');
  }
  return {
    principalId,
    publicKey,
    privateKey: plaintext,
    nodeRegistrationStatus: nodeRegistrationStatus as CustodyKeyResult['nodeRegistrationStatus'],
  };
}

async function postForCustodyKey(
  endpoint: string,
  blackboxUrl: string,
  jsonBody: Record<string, string>,
  fetchImpl: typeof fetch | undefined,
): Promise<CustodyKeyResult> {
  const kem = await generateKeyPair();
  const fetchFn = withApplicationKey(fetchImpl ?? fetch);
  const response = await fetchFn(`${normalizeUrl(blackboxUrl)}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...jsonBody, mlkemPublicKey: kem.publicKey }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, endpoint);
  }
  return openCustodyResponse(await response.json(), kem.privateKey);
}
```

Replace `login` with:

```ts
/**
 * Log in with a password or a social token.
 *
 * The SDK generates an ephemeral ML-KEM-768 key, sends `mlkemPublicKey`, and
 * decrypts the custody seed. The returned `privateKey` is lowercase hex.
 * The caller stores that seed and builds an {@link Ed25519Signer} for
 * `web2.session.createManagedSession`.
 *
 * @param params - Login parameters
 * @returns The custody key
 */
export async function login(params: V2LoginParams): Promise<CustodyKeyResult> {
  let body: Record<string, string>;
  if (params.method === 'password') {
    if (typeof params.email !== 'string' || !params.email.includes('@')) {
      throw new Web2AuthError('Valid email is required');
    }
    if (typeof params.password !== 'string' || params.password.length === 0) {
      throw new Web2AuthError('password is required');
    }
    body = { method: 'password', email: params.email, password: params.password };
  } else if (params.method === 'social') {
    if (params.provider !== 'google' && params.provider !== 'facebook' && params.provider !== 'apple') {
      throw new Web2AuthError('provider must be google, facebook, or apple');
    }
    if (typeof params.token !== 'string' || params.token.length === 0) {
      throw new Web2AuthError('token is required');
    }
    body = { method: 'social', provider: params.provider, token: params.token };
    if (params.email !== undefined) {
      body.email = params.email;
    }
  } else {
    throw new Web2AuthError('method must be password or social');
  }

  return postForCustodyKey('/web2/v2/auth/login', params.blackboxUrl, body, params.fetch);
}
```

Do not change `verifyEmail` or `resetPassword` in this task.

- [ ] **Step 4: Run the login tests to verify they pass**

Run: `npx vitest run tests/web2-auth-v2-login.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add tests/helpers/wrappedCustodyResponse.ts tests/web2-auth-v2-login.test.ts src/web2/authV2.ts
git commit -m "$(cat <<'EOF'
feat: unwrap the custody seed on v2 login

EOF
)"
```

---

### Task 2: Verify-email and reset-password use the same unwrap

**Files:**
- Modify: `tests/web2-auth-v2-register.test.ts`
- Modify: `tests/web2-auth-v2-reset.test.ts`
- Modify: `src/web2/authV2.ts`

**Interfaces:**
- Consumes: `postForCustodyKey(endpoint: string, blackboxUrl: string, jsonBody: Record<string, string>, fetchImpl: typeof fetch | undefined): Promise<CustodyKeyResult>` from Task 1
- Produces: `verifyEmail(params: V2VerifyEmailParams): Promise<CustodyKeyResult>` and `resetPassword(params: V2ResetPasswordParams): Promise<CustodyKeyResult>`, both returning the hex seed

- [ ] **Step 1: Write the failing verify and reset tests**

In `tests/web2-auth-v2-register.test.ts`, add these imports:

```ts
import { base64ToBytes } from '../src/local/encoding.js';
import { wrappedCustodyResponse } from './helpers/wrappedCustodyResponse.js';
```

Replace the `verifyEmail returns the custody key` test with:

```ts
  it('verifyEmail returns the custody key', async () => {
    vi.mocked(fetch).mockImplementation(async (_url, init) =>
      wrappedCustodyResponse(init, {
        principalId: 'p-new',
        publicKey,
        seed: privateKey,
        nodeRegistrationStatus: 'partial',
      }),
    );

    const result = await verifyEmail({
      email: 'person@example.com',
      otp: '123456',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.privateKey).toBe(privateKey);
    expect(result.nodeRegistrationStatus).toBe('partial');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/verify-email',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, string>;
    expect(body).toMatchObject({ email: 'person@example.com', otp: '123456' });
    expect(base64ToBytes(body.mlkemPublicKey)).toHaveLength(1184);
  });
```

In `tests/web2-auth-v2-reset.test.ts`, add these imports:

```ts
import { base64ToBytes } from '../src/local/encoding.js';
import { wrappedCustodyResponse } from './helpers/wrappedCustodyResponse.js';
```

Replace the `resetPassword returns the replacement key` test with:

```ts
  it('resetPassword returns the replacement key', async () => {
    const seed = 'ef'.repeat(32);
    vi.mocked(fetch).mockImplementation(async (_url, init) =>
      wrappedCustodyResponse(init, {
        principalId: 'p-old',
        publicKey: 'ab'.repeat(32),
        seed,
        nodeRegistrationStatus: 'complete',
      }),
    );

    const result = await resetPassword({
      email: 'person@example.com',
      otp: '123456',
      newPassword: 'new-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.privateKey).toBe(seed);
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, string>;
    expect(body).toMatchObject({
      email: 'person@example.com',
      otp: '123456',
      newPassword: 'new-password',
    });
    expect(base64ToBytes(body.mlkemPublicKey)).toHaveLength(1184);
  });
```

Replace the `resetPassword throws on 503 and returns no key` test with:

```ts
  it('resetPassword throws on 503 and returns no key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: 'Password reset could not be completed. Try again.' }),
        { status: 503 },
      ),
    );

    await expect(
      resetPassword({
        email: 'person@example.com',
        otp: '123456',
        newPassword: 'new-password',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      name: 'Web2AuthError',
      message: 'Password reset could not be completed. Try again.',
    }));
    const requestBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(base64ToBytes(requestBody.mlkemPublicKey as string)).toHaveLength(1184);
    expect(requestBody).not.toHaveProperty('privateKey');
  });
```

- [ ] **Step 2: Run the verify and reset tests to verify they fail**

Run: `npx vitest run tests/web2-auth-v2-register.test.ts tests/web2-auth-v2-reset.test.ts`

Expected: FAIL. `verifyEmail returns the custody key` and `resetPassword returns the replacement key` throw `mlkemPublicKey missing`. `resetPassword throws on 503 and returns no key` fails because the request has no `mlkemPublicKey`.

- [ ] **Step 3: Route verify and reset through `postForCustodyKey`**

In `src/web2/authV2.ts`, delete `readCustodyKey`. Replace `verifyEmail` and `resetPassword` with:

```ts
/**
 * Verify a v2 registration OTP.
 *
 * The SDK generates an ephemeral ML-KEM-768 key, sends `mlkemPublicKey`, and
 * decrypts the custody seed. The returned `privateKey` is lowercase hex.
 */
export async function verifyEmail(params: V2VerifyEmailParams): Promise<CustodyKeyResult> {
  return postForCustodyKey(
    '/web2/v2/auth/verify-email',
    params.blackboxUrl,
    { email: params.email, otp: params.otp },
    params.fetch,
  );
}
```

```ts
/**
 * Reset a v2 password.
 *
 * On 200 the returned `privateKey` is the replacement hex seed. The SDK
 * generates an ephemeral ML-KEM-768 key, sends `mlkemPublicKey`, and decrypts
 * that seed. A 503 throws `Web2AuthError` and returns no seed.
 */
export async function resetPassword(params: V2ResetPasswordParams): Promise<CustodyKeyResult> {
  return postForCustodyKey(
    '/web2/v2/auth/reset-password',
    params.blackboxUrl,
    { email: params.email, otp: params.otp, newPassword: params.newPassword },
    params.fetch,
  );
}
```

`register`, `resendOtp`, `forgotPassword`, and `deleteAccount` stay as they are.

- [ ] **Step 4: Run the verify, reset, and login tests**

Run: `npx vitest run tests/web2-auth-v2-login.test.ts tests/web2-auth-v2-register.test.ts tests/web2-auth-v2-reset.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add tests/web2-auth-v2-register.test.ts tests/web2-auth-v2-reset.test.ts src/web2/authV2.ts
git commit -m "$(cat <<'EOF'
feat: unwrap the custody seed on v2 verify and reset

EOF
)"
```

---

### Task 3: Unchanged routes omit the key, and the docs say the SDK decrypts

**Files:**
- Modify: `tests/web2-auth-v2-register.test.ts`
- Modify: `tests/web2-auth-v2-reset.test.ts`
- Modify: `tests/web2-auth-v2-delete.test.ts`
- Modify: `src/types/web2.ts:977-993`
- Modify: `docs-site/docs/changelog.md`

**Interfaces:**
- Consumes: the three unwrapped functions from Task 2. Their public types do not change.
- Produces: `CustodyKeyResult` comment text, and the Unreleased changelog entry.

- [ ] **Step 1: Lock the routes that must not send `mlkemPublicKey`**

In the `register posts email and password and returns no key` test, after the existing `toHaveBeenCalledWith` assertion, add:

```ts
    const registerBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(registerBody).not.toHaveProperty('mlkemPublicKey');
```

In the `resendOtp posts the email` test, after the existing `toHaveBeenCalledWith` assertion, add:

```ts
    const resendBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(resendBody).not.toHaveProperty('mlkemPublicKey');
```

In the `forgotPassword returns the message and no key` test, after the existing `toHaveBeenCalledWith` assertion, add:

```ts
    const forgotBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(forgotBody).not.toHaveProperty('mlkemPublicKey');
```

In `tests/web2-auth-v2-delete.test.ts`, inside `signs the four-part session string and does not send the custody key`, after the existing `toHaveBeenCalledWith` assertion, add:

```ts
    const deleteBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(deleteBody).not.toHaveProperty('mlkemPublicKey');
```

- [ ] **Step 2: Run those tests**

Run: `npx vitest run tests/web2-auth-v2-register.test.ts tests/web2-auth-v2-reset.test.ts tests/web2-auth-v2-delete.test.ts`

Expected: PASS

- [ ] **Step 3: Update the result comment and the changelog**

Replace the `CustodyKeyResult` comment in `src/types/web2.ts` with:

```ts
/**
 * Custody Ed25519 key returned by v2 verify, login, and reset.
 *
 * Blackbox wraps the seed as `privateKey.cifer` and `privateKey.encryptedMessage`.
 * `login`, `verifyEmail`, and `resetPassword` generate an ephemeral ML-KEM-768
 * key, send `mlkemPublicKey`, and decrypt that wrap.
 * `privateKey` on this result is the raw 32-byte seed as lowercase hex.
 * The caller stores it. The SDK does not.
 *
 * @public
 */
```

In `docs-site/docs/changelog.md`, under `## [Unreleased]`, after the existing `### Added` list, add:

```md
### Changed

- **`web2.auth.v2` login, verifyEmail, and resetPassword** — each call generates an ephemeral ML-KEM-768 key, sends `mlkemPublicKey`, and decrypts Blackbox's `{ cifer, encryptedMessage }` wrap. The returned `privateKey` is still the lowercase 64-character Ed25519 seed.
```

- [ ] **Step 4: Run the v2 auth tests once more**

Run: `npx vitest run tests/web2-auth-v2-login.test.ts tests/web2-auth-v2-register.test.ts tests/web2-auth-v2-reset.test.ts tests/web2-auth-v2-delete.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add tests/web2-auth-v2-register.test.ts tests/web2-auth-v2-reset.test.ts tests/web2-auth-v2-delete.test.ts src/types/web2.ts docs-site/docs/changelog.md
git commit -m "$(cat <<'EOF'
docs: describe the SDK custody-key unwrap

EOF
)"
```
