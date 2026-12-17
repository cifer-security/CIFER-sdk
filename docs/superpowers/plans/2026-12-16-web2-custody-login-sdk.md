# Web2 custody login SDK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `web2.auth.v2` so an existing email-and-password account can log in and receive the custody private key, without changing the current auth, session, encryption, or job calls.

**Architecture:** New functions live in `src/web2/authV2.ts` and are re-exported as `web2.auth.v2`. They post to `/web2/v2/auth/...` and return the blackbox JSON. The app keeps the private key and passes an `Ed25519Signer` into the existing `createManagedSession`.

**Tech Stack:** TypeScript, Vitest, the existing `withApplicationKey` fetch wrapper and `Web2AuthError`.

## Global Constraints

- Old `web2.auth` functions keep their current URLs, request bodies, and return types.
- `createManagedSession`, encryption, decryption, and jobs are not edited.
- The SDK returns `privateKey` to the caller and does not write it to disk, `localStorage`, `indexedDB`, or a module variable, and does not log it.
- `publicKey` and `privateKey` must match `^[0-9a-f]{64}$`. Any other custody body throws `Web2AuthError` with `Custody key response is invalid`, and that message does not contain the key.
- A non-2xx response throws `Web2AuthError` whose message is the blackbox `error` string.
- The SDK does not call `POST /web2/auth/register-key` and does not call `POST /web2/session` from these functions.
- No Ed25519 library and no signer helper are added.
- No package version bump and no docs-site rebuild.

---

### Task 1: Custody key result and password login

**Files:**
- Create: `src/web2/authV2.ts`
- Modify: `src/types/web2.ts` (append the interfaces below)
- Test: `tests/web2-auth-v2-login.test.ts`

**Interfaces:**
- Consumes: `withApplicationKey` from `src/internal/applicationKey.js`, `Web2AuthError` from `src/internal/errors/index.js`
- Produces: `CustodyKeyResult`, `V2PasswordLoginParams`, `V2SocialLoginParams`, `V2LoginParams`, and `login(params: V2LoginParams): Promise<CustodyKeyResult>`. Social requests throw `method must be password or social` until Task 2 replaces `login`.

- [ ] **Step 1: Write the failing test**

Create `tests/web2-auth-v2-login.test.ts`:

```typescript
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { login } from '../src/web2/authV2.js';
import { Web2AuthError } from '../src/internal/errors/index.js';

const publicKey = 'ab'.repeat(32);
const privateKey = 'cd'.repeat(32);

describe('web2.auth.v2.login password', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the custody key for an existing email and password', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey,
          privateKey,
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 }
      )
    );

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
        body: JSON.stringify({
          method: 'password',
          email: 'person@example.com',
          password: 'existing-password',
        }),
      })
    );
  });

  it('returns the key when node registration failed', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey,
          privateKey,
          nodeRegistrationStatus: 'failed',
        }),
        { status: 200 }
      )
    );

    const result = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.nodeRegistrationStatus).toBe('failed');
    expect(result.privateKey).toBe(privateKey);
  });

  it('throws Web2AuthError when the password is rejected', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Invalid email or password' }), { status: 401 })
    );

    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: 'wrong-password',
        blackboxUrl: 'http://localhost:3010',
      })
    ).rejects.toEqual(expect.objectContaining({
      name: 'Web2AuthError',
      message: 'Invalid email or password',
    }));
  });

  it('throws before fetch when the custody key is not 64 lowercase hex chars', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey: 'AB'.repeat(32),
          privateKey,
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 }
      )
    );

    const error = await login({
      method: 'password',
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Web2AuthError);
    expect((error as Web2AuthError).message).toBe('Custody key response is invalid');
    expect((error as Web2AuthError).message).not.toContain('AB');
  });

  it('does not call fetch for a missing password', async () => {
    await expect(
      login({
        method: 'password',
        email: 'person@example.com',
        password: '',
        blackboxUrl: 'http://localhost:3010',
      })
    ).rejects.toEqual(expect.objectContaining({ message: 'password is required' }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not persist the key from this module', () => {
    const source = readFileSync(new URL('../src/web2/authV2.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/localStorage|indexedDB|writeFile|createWriteStream/);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-auth-v2-login.test.ts`
Expected: FAIL because `../src/web2/authV2.js` cannot be resolved.

- [ ] **Step 3: Add the types and password login**

Append to `src/types/web2.ts`:

```typescript
/**
 * Custody Ed25519 key returned by v2 verify, login, and reset.
 *
 * `privateKey` is the raw 32-byte seed as lowercase hex. The caller stores it.
 * The SDK does not.
 *
 * @public
 */
export interface CustodyKeyResult {
  /** Principal UUID */
  principalId: string;
  /** Raw 32-byte public key, lowercase hex */
  publicKey: string;
  /** Raw 32-byte seed, lowercase hex */
  privateKey: string;
  /** Quorum status, or the device status when login deliberately skips registration */
  nodeRegistrationStatus: 'complete' | 'partial' | 'failed' | 'pending';
}

/**
 * Password login for a new or existing account.
 *
 * @public
 */
export interface V2PasswordLoginParams {
  /** Selects the password handler */
  method: 'password';
  /** Account email */
  email: string;
  /** Account password */
  password: string;
  /** Blackbox URL */
  blackboxUrl: string;
  /** Custom fetch implementation */
  fetch?: typeof fetch;
}

/**
 * Social login. `email` is sent only when the caller provides it.
 *
 * @public
 */
export interface V2SocialLoginParams {
  /** Selects the social handler */
  method: 'social';
  /** Sign-in provider */
  provider: 'google' | 'facebook' | 'apple';
  /** Provider token */
  token: string;
  /** Optional email checked against the token or the stored account */
  email?: string;
  /** Blackbox URL */
  blackboxUrl: string;
  /** Custom fetch implementation */
  fetch?: typeof fetch;
}

/**
 * v2 login parameters.
 *
 * @public
 */
export type V2LoginParams = V2PasswordLoginParams | V2SocialLoginParams;
```

Create `src/web2/authV2.ts`:

```typescript
/**
 * @module web2/auth/v2
 * @description Web2 v2 auth. Returns the custody key to the caller.
 * Does not store that key and does not open a session.
 */

import type { CustodyKeyResult, V2LoginParams } from '../types/web2.js';
import { withApplicationKey } from '../internal/applicationKey.js';
import { Web2AuthError } from '../internal/errors/index.js';

const HEX_64 = /^[0-9a-f]{64}$/;

function normalizeUrl(blackboxUrl: string): string {
  return blackboxUrl.replace(/\/$/, '');
}

async function handleErrorResponse(response: Response, endpoint: string): Promise<never> {
  const body = await response.json().catch(() => ({})) as Record<string, unknown>;
  const message =
    (typeof body.error === 'string' && body.error) ||
    (typeof body.message === 'string' && body.message) ||
    `Request to ${endpoint} failed with status ${response.status}`;
  throw new Web2AuthError(message);
}

function readCustodyKey(body: unknown): CustodyKeyResult {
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
    typeof privateKey !== 'string' ||
    !HEX_64.test(privateKey) ||
    !statusOk
  ) {
    throw new Web2AuthError('Custody key response is invalid');
  }
  return { principalId, publicKey, privateKey, nodeRegistrationStatus };
}

/**
 * Log in with a password or a social token.
 *
 * Password login of an existing verified account returns the custody private key.
 * The caller stores that key and builds an {@link Ed25519Signer} for
 * `web2.session.createManagedSession`.
 *
 * @param params - Login parameters
 * @returns The custody key
 */
export async function login(params: V2LoginParams): Promise<CustodyKeyResult> {
  if (params.method !== 'password') {
    throw new Web2AuthError('method must be password or social');
  }
  if (typeof params.email !== 'string' || !params.email.includes('@')) {
    throw new Web2AuthError('Valid email is required');
  }
  if (typeof params.password !== 'string' || params.password.length === 0) {
    throw new Web2AuthError('password is required');
  }

  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      method: 'password',
      email: params.email,
      password: params.password,
    }),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/login');
  }
  return readCustodyKey(await response.json());
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/web2-auth-v2-login.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/types/web2.ts src/web2/authV2.ts tests/web2-auth-v2-login.test.ts
git commit -m "$(cat <<'EOF'
feat: return the custody key from v2 password login

EOF
)"
```

---

### Task 2: Social login

**Files:**
- Modify: `src/web2/authV2.ts` (`login`)
- Modify: `tests/web2-auth-v2-login.test.ts`

**Interfaces:**
- Consumes: `login` and `V2SocialLoginParams` from Task 1
- Produces: `login` accepts `method: "social"` and posts `{ method, provider, token }` plus `email` when the caller set it

- [ ] **Step 1: Write the failing test**

Append inside `tests/web2-auth-v2-login.test.ts`:

```typescript
describe('web2.auth.v2.login social', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the provider token and omits email when it was not passed', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-social',
          publicKey: 'ab'.repeat(32),
          privateKey: 'cd'.repeat(32),
          nodeRegistrationStatus: 'partial',
        }),
        { status: 200 }
      )
    );

    const result = await login({
      method: 'social',
      provider: 'google',
      token: 'provider-token',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.principalId).toBe('p-social');
    expect(result.nodeRegistrationStatus).toBe('partial');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/login',
      expect.objectContaining({
        body: JSON.stringify({
          method: 'social',
          provider: 'google',
          token: 'provider-token',
        }),
      })
    );
  });

  it('includes email when the caller passed it', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-social',
          publicKey: 'ab'.repeat(32),
          privateKey: 'cd'.repeat(32),
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 }
      )
    );

    await login({
      method: 'social',
      provider: 'apple',
      token: 'apple-token',
      email: 'person@example.com',
      blackboxUrl: 'http://localhost:3010',
    });

    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string) as {
      email?: string;
    };
    expect(body.email).toBe('person@example.com');
  });

  it('rejects an unknown provider before fetch', async () => {
    await expect(
      login({
        method: 'social',
        provider: 'github' as 'google',
        token: 't',
        blackboxUrl: 'http://localhost:3010',
      })
    ).rejects.toEqual(expect.objectContaining({
      message: 'provider must be google, facebook, or apple',
    }));
    expect(fetch).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-auth-v2-login.test.ts`
Expected: FAIL because social login throws `method must be password or social`.

- [ ] **Step 3: Accept social login**

Replace `login` in `src/web2/authV2.ts` with:

```typescript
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

  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/login');
  }
  return readCustodyKey(await response.json());
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/web2-auth-v2-login.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/web2/authV2.ts tests/web2-auth-v2-login.test.ts
git commit -m "$(cat <<'EOF'
feat: return the custody key from v2 social login

EOF
)"
```

---

### Task 3: v2 register, resend, and verify-email

**Files:**
- Modify: `src/types/web2.ts`
- Modify: `src/web2/authV2.ts`
- Test: `tests/web2-auth-v2-register.test.ts`

**Interfaces:**
- Consumes: `readCustodyKey`, `normalizeUrl`, `handleErrorResponse` from Task 1
- Produces:
  - `V2RegisterParams` and `register(params): Promise<{ principalId: string; message: string }>`
  - `V2ResendOtpParams` and `resendOtp(params): Promise<{ message: string }>`
  - `V2VerifyEmailParams` and `verifyEmail(params): Promise<CustodyKeyResult>`

- [ ] **Step 1: Write the failing test**

Create `tests/web2-auth-v2-register.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { register, resendOtp, verifyEmail } from '../src/web2/authV2.js';

const publicKey = 'ab'.repeat(32);
const privateKey = 'cd'.repeat(32);

describe('web2.auth.v2 register and verify', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('register posts email and password and returns no key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ principalId: 'p-new', message: 'OTP sent to email' }),
        { status: 201 }
      )
    );

    const result = await register({
      email: 'person@example.com',
      password: 'at-least-8',
      blackboxUrl: 'http://localhost:3010/',
    });

    expect(result).toEqual({ principalId: 'p-new', message: 'OTP sent to email' });
    expect(result).not.toHaveProperty('privateKey');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/register',
      expect.objectContaining({
        body: JSON.stringify({ email: 'person@example.com', password: 'at-least-8' }),
      })
    );
  });

  it('resendOtp posts the email', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: 'If an account with this email exists and is not yet verified, a new OTP has been sent.',
        }),
        { status: 200 }
      )
    );

    const result = await resendOtp({
      email: 'person@example.com',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.message).toContain('not yet verified');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/resend-otp',
      expect.objectContaining({
        body: JSON.stringify({ email: 'person@example.com' }),
      })
    );
  });

  it('verifyEmail returns the custody key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-new',
          publicKey,
          privateKey,
          nodeRegistrationStatus: 'partial',
        }),
        { status: 200 }
      )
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
        body: JSON.stringify({ email: 'person@example.com', otp: '123456' }),
      })
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-auth-v2-register.test.ts`
Expected: FAIL because `register` is not exported.

- [ ] **Step 3: Implement register, resend, and verify**

Append to `src/types/web2.ts`:

```typescript
/** @public */
export interface V2RegisterParams {
  email: string;
  password: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

/** @public */
export interface V2ResendOtpParams {
  email: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

/** @public */
export interface V2VerifyEmailParams {
  email: string;
  otp: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}
```

Append to `src/web2/authV2.ts` and add `V2RegisterParams`, `V2ResendOtpParams`, and `V2VerifyEmailParams` to the import from `../types/web2.js`:

```typescript
export async function register(
  params: V2RegisterParams
): Promise<{ principalId: string; message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email, password: params.password }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/register');
  }
  const body = (await response.json()) as { principalId: string; message: string };
  return { principalId: body.principalId, message: body.message };
}

export async function resendOtp(params: V2ResendOtpParams): Promise<{ message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/resend-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/resend-otp');
  }
  const body = (await response.json()) as { message: string };
  return { message: body.message };
}

export async function verifyEmail(params: V2VerifyEmailParams): Promise<CustodyKeyResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/verify-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email, otp: params.otp }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/verify-email');
  }
  return readCustodyKey(await response.json());
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/web2-auth-v2-register.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/types/web2.ts src/web2/authV2.ts tests/web2-auth-v2-register.test.ts
git commit -m "$(cat <<'EOF'
feat: add v2 register, resend, and verify-email

EOF
)"
```

---

### Task 4: v2 forgot-password and reset-password

**Files:**
- Modify: `src/types/web2.ts`
- Modify: `src/web2/authV2.ts`
- Test: `tests/web2-auth-v2-reset.test.ts`

**Interfaces:**
- Consumes: `readCustodyKey` from Task 1
- Produces:
  - `V2ForgotPasswordParams` and `forgotPassword(params): Promise<{ message: string }>`
  - `V2ResetPasswordParams` and `resetPassword(params): Promise<CustodyKeyResult>`

- [ ] **Step 1: Write the failing test**

Create `tests/web2-auth-v2-reset.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { forgotPassword, resetPassword } from '../src/web2/authV2.js';
import { Web2AuthError } from '../src/internal/errors/index.js';

describe('web2.auth.v2 password reset', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('forgotPassword returns the message and no key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message: 'If an account with this email exists, a password reset code has been sent.',
        }),
        { status: 200 }
      )
    );

    const result = await forgotPassword({
      email: 'person@example.com',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result).toEqual({
      message: 'If an account with this email exists, a password reset code has been sent.',
    });
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/forgot-password',
      expect.objectContaining({
        body: JSON.stringify({ email: 'person@example.com' }),
      })
    );
  });

  it('resetPassword returns the replacement key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          principalId: 'p-old',
          publicKey: 'ab'.repeat(32),
          privateKey: 'ef'.repeat(32),
          nodeRegistrationStatus: 'complete',
        }),
        { status: 200 }
      )
    );

    const result = await resetPassword({
      email: 'person@example.com',
      otp: '123456',
      newPassword: 'new-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result.privateKey).toBe('ef'.repeat(32));
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/reset-password',
      expect.objectContaining({
        body: JSON.stringify({
          email: 'person@example.com',
          otp: '123456',
          newPassword: 'new-password',
        }),
      })
    );
  });

  it('resetPassword throws on 503 and returns no key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: 'Password reset could not be completed. Try again.' }),
        { status: 503 }
      )
    );

    await expect(
      resetPassword({
        email: 'person@example.com',
        otp: '123456',
        newPassword: 'new-password',
        blackboxUrl: 'http://localhost:3010',
      })
    ).rejects.toEqual(expect.any(Web2AuthError));
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-auth-v2-reset.test.ts`
Expected: FAIL because `forgotPassword` is not exported.

- [ ] **Step 3: Implement forgot and reset**

Append to `src/types/web2.ts`:

```typescript
/** @public */
export interface V2ForgotPasswordParams {
  email: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

/** @public */
export interface V2ResetPasswordParams {
  email: string;
  otp: string;
  newPassword: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}
```

Append to `src/web2/authV2.ts` and add `V2ForgotPasswordParams` and `V2ResetPasswordParams` to the type import:

```typescript
export async function forgotPassword(
  params: V2ForgotPasswordParams
): Promise<{ message: string }> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: params.email }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/forgot-password');
  }
  const body = (await response.json()) as { message: string };
  return { message: body.message };
}

export async function resetPassword(params: V2ResetPasswordParams): Promise<CustodyKeyResult> {
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email,
      otp: params.otp,
      newPassword: params.newPassword,
    }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/reset-password');
  }
  return readCustodyKey(await response.json());
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/web2-auth-v2-reset.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/types/web2.ts src/web2/authV2.ts tests/web2-auth-v2-reset.test.ts
git commit -m "$(cat <<'EOF'
feat: return the replacement key from v2 password reset

EOF
)"
```

---

### Task 5: v2 delete-account

**Files:**
- Modify: `src/types/web2.ts`
- Modify: `src/web2/authV2.ts`
- Test: `tests/web2-auth-v2-delete.test.ts`

**Interfaces:**
- Consumes: `Web2Session` from `src/types/web2.ts`, `signDataString` from `src/internal/auth/signer.ts`, `WEB2_CHAIN_ID` from `src/types/common.ts`
- Produces: `V2DeleteAccountParams` and `deleteAccount(params): Promise<{ success: true; message: string }>`. The signed data string is `` `${WEB2_CHAIN_ID}_${session.principalId}_${sessionAddress}_${timestamp}` ``.

- [ ] **Step 1: Write the failing test**

Create `tests/web2-auth-v2-delete.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { deleteAccount } from '../src/web2/authV2.js';
import type { Web2Session } from '../src/types/web2.js';

function session(): Web2Session {
  return {
    principalId: 'p-old',
    sessionAddress: '0xabc',
    expiresAt: '2099-01-01T00:00:00.000Z',
    isManaged: true,
    signer: {
      async getAddress() {
        return '0xabc';
      },
      async signMessage(message: string) {
        return `0xsig:${message}` as `0x${string}`;
      },
    },
    async renew() {},
    async ensureValid() {},
  };
}

describe('web2.auth.v2.deleteAccount', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('signs the four-part session string and does not send the custody key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: true, message: 'Your account has been deleted.' }),
        { status: 200 }
      )
    );

    const result = await deleteAccount({
      session: session(),
      blackboxUrl: 'http://localhost:3010',
    });

    expect(result).toEqual({ success: true, message: 'Your account has been deleted.' });
    const data = '-1_p-old_0xabc_1700000000000';
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3010/web2/v2/auth/delete-account',
      expect.objectContaining({
        body: JSON.stringify({ data, signature: `0xsig:${data}` }),
      })
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-auth-v2-delete.test.ts`
Expected: FAIL because `deleteAccount` is not exported.

- [ ] **Step 3: Implement deleteAccount**

Append to `src/types/web2.ts`:

```typescript
/** @public */
export interface V2DeleteAccountParams {
  session: Web2Session;
  blackboxUrl: string;
  fetch?: typeof fetch;
}
```

`Web2Session` is already declared in this file, so this interface can reference it.

Add `V2DeleteAccountParams` to the type import from `../types/web2.js`. Add these imports next to the existing ones:

```typescript
import { WEB2_CHAIN_ID } from '../types/common.js';
import { signDataString } from '../internal/auth/signer.js';
```

Append this function to `src/web2/authV2.ts`:

```typescript
export async function deleteAccount(
  params: V2DeleteAccountParams
): Promise<{ success: true; message: string }> {
  await params.session.ensureValid();
  const sessionAddress = await params.session.signer.getAddress();
  const data = `${WEB2_CHAIN_ID}_${params.session.principalId}_${sessionAddress}_${Date.now()}`;
  const signed = await signDataString(data, params.session.signer);
  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}/web2/v2/auth/delete-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: signed.data, signature: signed.signature }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, '/web2/v2/auth/delete-account');
  }
  const body = (await response.json()) as { success: true; message: string };
  return { success: body.success, message: body.message };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/web2-auth-v2-delete.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/types/web2.ts src/web2/authV2.ts tests/web2-auth-v2-delete.test.ts
git commit -m "$(cat <<'EOF'
feat: sign v2 account deletion with the session wallet

EOF
)"
```

---

### Task 6: Export v2 and keep the old routes

**Files:**
- Modify: `src/web2/auth.ts` (add one export and one module sentence)
- Modify: `docs-site/docs/changelog.md`
- Test: `tests/web2-auth-v1-routes.test.ts`

**Interfaces:**
- Consumes: the exports of `src/web2/authV2.ts`
- Produces: `web2.auth.v2.login`, `web2.auth.v2.register`, `web2.auth.v2.resendOtp`, `web2.auth.v2.verifyEmail`, `web2.auth.v2.forgotPassword`, `web2.auth.v2.resetPassword`, `web2.auth.v2.deleteAccount`. Existing `web2.auth.register`, `verifyEmail`, and `resetPassword` still post to `/web2/auth/...`.

- [ ] **Step 1: Write the failing test**

Create `tests/web2-auth-v1-routes.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as auth from '../src/web2/auth.js';

describe('existing web2.auth routes', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('register, verifyEmail, and resetPassword stay on /web2/auth', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ principalId: 'p-1', message: 'OTP sent to email' }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ principalId: 'p-1', emailVerified: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Password has been reset successfully' }), { status: 200 }));

    await auth.register({
      email: 'person@example.com',
      password: 'existing-password',
      blackboxUrl: 'http://localhost:3010',
    });
    await auth.verifyEmail({
      email: 'person@example.com',
      otp: '123456',
      blackboxUrl: 'http://localhost:3010',
    });
    const reset = await auth.resetPassword({
      email: 'person@example.com',
      otp: '123456',
      newPassword: 'new-password',
      blackboxUrl: 'http://localhost:3010',
    });

    expect(reset).toEqual({ message: 'Password has been reset successfully' });
    expect(vi.mocked(fetch).mock.calls.map(call => call[0])).toEqual([
      'http://localhost:3010/web2/auth/register',
      'http://localhost:3010/web2/auth/verify-email',
      'http://localhost:3010/web2/auth/reset-password',
    ]);
    expect(auth.v2.login).toEqual(expect.any(Function));
    expect(auth.v2.resetPassword).toEqual(expect.any(Function));
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-auth-v1-routes.test.ts`
Expected: FAIL because `auth.v2` is undefined. The three v1 URLs already match; the new assertion is the failure.

- [ ] **Step 3: Export the namespace and record the changelog**

At the bottom of `src/web2/auth.ts`:

```typescript
export * as v2 from './authV2.js';
```

Add this sentence to the module comment at the top of `src/web2/auth.ts`, after the existing description:

```typescript
 * v2 login, verify-email, and reset-password return a custody key through `v2`.
 * Those functions do not replace the calls above.
```

Insert this section in `docs-site/docs/changelog.md` after the Keep a Changelog paragraph and before `## [0.6.4]`:

```markdown
## [Unreleased]

### Added

- **`web2.auth.v2`** — custody-key login for an existing email and password, plus v2 register, resend, verify-email, social login, forgot-password, reset-password, and session-signed delete-account. The functions return `privateKey` to the caller. The caller stores it and passes an `Ed25519Signer` to `web2.session.createManagedSession`. The SDK does not write the key and does not open the session.
- Existing `web2.auth` and `web2.session` calls are unchanged.

---
```

- [ ] **Step 4: Run the v2 tests and the v1 route test**

Run: `npx vitest run tests/web2-auth-v2-login.test.ts tests/web2-auth-v2-register.test.ts tests/web2-auth-v2-reset.test.ts tests/web2-auth-v2-delete.test.ts tests/web2-auth-v1-routes.test.ts tests/web2-session.test.ts tests/web2-account-deletion.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/web2/auth.ts docs-site/docs/changelog.md tests/web2-auth-v1-routes.test.ts
git commit -m "$(cat <<'EOF'
feat: export web2.auth.v2 without changing the current auth routes

EOF
)"
```
