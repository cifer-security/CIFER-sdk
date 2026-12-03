# Application Key SDK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a developer pass `applicationKey` to `createCiferSdk` so later Blackbox calls send `x-application-key`, while a caller who omits it sends the same requests as today.

**Architecture:** `createCiferSdk` and `createCiferSdkSync` store the trimmed key and the Blackbox origin for the process. A fetch wrapper adds the header only when both are set and the request origin is that Blackbox. Chain RPC calls use a different origin, so they stay unchanged. Stateless `web2.*` functions read the process key, which is how `web2.auth.register` picks it up after `createCiferSdk`.

**Tech Stack:** TypeScript, Vitest (`npm test` from `CIFER-sdk`).

## Global Constraints

- This plan ships after the Blackbox plan. Current applications keep working if this SDK change is not installed.
- Omitting `applicationKey`, or passing a blank value, clears the process key and adds no header.
- The header name is `x-application-key`. The SDK does not check whether Blackbox will accept the key.
- Do not add the header on `src/internal/adapters/rpc-read-client.ts` or on any request whose origin is not the Blackbox origin stored by `createCiferSdk`.
- Do not edit VEIL, Vault, or `examples/`.

---

### Task 1: Process key and fetch wrapper

**Files:**
- Create: `src/internal/applicationKey.ts`
- Create: `tests/applicationKey.test.ts`
- Modify: `src/types/config.ts` (`CiferSdkConfig`)
- Modify: `src/index.ts` (`createCiferSdk`, `createCiferSdkSync`)

**Interfaces:**
- Consumes: nothing
- Produces:
  - `configureApplicationKey(input: { applicationKey?: string; blackboxUrl?: string }): void`
  - `resetApplicationKeyForTests(): void`
  - `withApplicationKey(fetchImpl: typeof fetch): typeof fetch`

- [ ] **Step 1: Write the failing test**

Create `tests/applicationKey.test.ts`:

```typescript
import { afterEach, describe, expect, it } from 'vitest';
import { configureApplicationKey, resetApplicationKeyForTests, withApplicationKey } from '../src/internal/applicationKey.js';

const BLACKBOX = 'https://blackbox.example.test:3010';
const KEY = 'ck_' + 'ab'.repeat(32);

afterEach(() => {
  resetApplicationKeyForTests();
});

describe('application key header', () => {
  it('adds the header only to the configured Blackbox origin', async () => {
    configureApplicationKey({ applicationKey: `  ${KEY}  `, blackboxUrl: BLACKBOX });
    const seen: Array<{ url: string; header: string | null }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const headers = new Headers(init?.headers);
      seen.push({ url, header: headers.get('x-application-key') });
      return new Response('{}', { status: 200 });
    };
    const wrapped = withApplicationKey(fetchImpl);
    await wrapped(`${BLACKBOX}/healthz`, { method: 'GET', headers: { Accept: 'application/json' } });
    await wrapped('https://rpc.example.test', { method: 'POST' });
    expect(seen).toEqual([
      { url: `${BLACKBOX}/healthz`, header: KEY },
      { url: 'https://rpc.example.test', header: null },
    ]);
  });

  it('sends no header when the key is cleared', async () => {
    configureApplicationKey({ applicationKey: KEY, blackboxUrl: BLACKBOX });
    configureApplicationKey({ applicationKey: '   ', blackboxUrl: BLACKBOX });
    let header: string | null = 'unset';
    const wrapped = withApplicationKey(async (_input, init) => {
      header = new Headers(init?.headers).get('x-application-key');
      return new Response('{}', { status: 200 });
    });
    await wrapped(`${BLACKBOX}/web2/auth/register`, { method: 'POST' });
    expect(header).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/applicationKey.test.ts`

Expected: FAIL because `src/internal/applicationKey.ts` does not exist.

- [ ] **Step 3: Implement the wrapper and set it before discovery**

Create `src/internal/applicationKey.ts`:

```typescript
let applicationKey: string | undefined;
let blackboxOrigin: string | undefined;

export function configureApplicationKey(input: { applicationKey?: string; blackboxUrl?: string }): void {
  if ('applicationKey' in input) {
    const trimmed = input.applicationKey?.trim() ?? '';
    applicationKey = trimmed.length > 0 ? trimmed : undefined;
  }
  if (input.blackboxUrl !== undefined) {
    const trimmed = input.blackboxUrl.trim();
    blackboxOrigin = trimmed.length > 0 ? new URL(trimmed).origin : undefined;
  }
}

export function resetApplicationKeyForTests(): void {
  applicationKey = undefined;
  blackboxOrigin = undefined;
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

export function withApplicationKey(fetchImpl: typeof fetch): typeof fetch {
  return (input, init) => {
    if (!applicationKey || !blackboxOrigin) return fetchImpl(input, init);
    let origin: string;
    try {
      origin = new URL(requestUrl(input)).origin;
    } catch {
      return fetchImpl(input, init);
    }
    if (origin !== blackboxOrigin) return fetchImpl(input, init);
    const headers = new Headers(init?.headers);
    headers.set('x-application-key', applicationKey);
    return fetchImpl(input, { ...init, headers });
  };
}
```

Add this field to `CiferSdkConfig` in `src/types/config.ts`, after `blackboxUrl`:

```typescript
  /**
   * Public application key for the organization making Blackbox calls.
   *
   * @remarks
   * When set, Blackbox requests send it as `x-application-key`.
   * When omitted, those requests send no application header.
   */
  applicationKey?: string;
```

In `createCiferSdk`, before `const fetchFn = ...`:

```typescript
configureApplicationKey({ applicationKey: config.applicationKey, blackboxUrl: config.blackboxUrl });
const fetchFn = withApplicationKey(config.fetch ?? globalThis.fetch.bind(globalThis));
```

Remove the old `const fetchFn = config.fetch ?? globalThis.fetch.bind(globalThis);` line so discovery uses the wrapped fetch.

At the start of `createCiferSdkSync`:

```typescript
configureApplicationKey({ applicationKey: config.applicationKey, blackboxUrl: config.blackboxUrl });
```

Import `configureApplicationKey` and `withApplicationKey` from `./internal/applicationKey.js`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/applicationKey.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/internal/applicationKey.ts tests/applicationKey.test.ts src/types/config.ts src/index.ts
git commit -m "$(cat <<'EOF'
Store an optional application key for later Blackbox calls.

EOF
)"
```

---

### Task 2: Send the header from the existing Blackbox calls

**Files:**
- Modify each Blackbox fetch listed below
- Create: `tests/applicationKey.register.test.ts`

**Interfaces:**
- Consumes: `withApplicationKey` from Task 1
- Produces: no new exports. `web2.auth.register` sends the header when a key is configured.

- [ ] **Step 1: Write the failing register test**

Create `tests/applicationKey.register.test.ts`:

```typescript
import { afterEach, describe, expect, it } from 'vitest';
import * as web2 from '../src/web2/index.js';
import { configureApplicationKey, resetApplicationKeyForTests } from '../src/internal/applicationKey.js';

const BLACKBOX = 'https://blackbox.example.test:3010';
const KEY = 'ck_' + 'cd'.repeat(32);

afterEach(() => {
  resetApplicationKeyForTests();
});

describe('web2.auth.register application key', () => {
  it('sends the key that createCiferSdk stored', async () => {
    configureApplicationKey({ applicationKey: KEY, blackboxUrl: BLACKBOX });
    let header: string | null = null;
    const fetchImpl: typeof fetch = async (_input, init) => {
      header = new Headers(init?.headers).get('x-application-key');
      return new Response(JSON.stringify({ principalId: 'p-1', message: 'OTP sent to email' }), { status: 201 });
    };
    await web2.auth.register({ email: 'person@example.com', password: 'password123', blackboxUrl: BLACKBOX, fetch: fetchImpl });
    expect(header).toBe(KEY);
  });

  it('sends no key when the process key is clear', async () => {
    resetApplicationKeyForTests();
    let header: string | null = 'unset';
    const fetchImpl: typeof fetch = async (_input, init) => {
      header = new Headers(init?.headers).get('x-application-key');
      return new Response(JSON.stringify({ principalId: 'p-1', message: 'OTP sent to email' }), { status: 201 });
    };
    await web2.auth.register({ email: 'person@example.com', password: 'password123', blackboxUrl: BLACKBOX, fetch: fetchImpl });
    expect(header).toBeNull();
  });
});
```

`src/web2/index.ts` exports `auth`, so `import * as web2` makes `web2.auth.register` the same function the public `web2` namespace calls.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/applicationKey.register.test.ts`

Expected: FAIL because the register fetch does not send `x-application-key`. The clear-key case already passes. The configured-key case fails.

- [ ] **Step 3: Wrap every Blackbox fetch**

Replace each assignment below with `withApplicationKey(...)` around the same fetch value. Add `import { withApplicationKey } from '../internal/applicationKey.js';` or the correct relative path from that file.

| File | Current line | Replacement |
| --- | --- | --- |
| `src/web2/base-block.ts` | `const fetchFn = params.fetch ?? globalThis.fetch.bind(globalThis);` | `const fetchFn = withApplicationKey(params.fetch ?? globalThis.fetch.bind(globalThis));` |
| `src/web2/transmission.ts` | `const fetchFn = args.fetch ?? fetch;` | `const fetchFn = withApplicationKey(args.fetch ?? fetch);` |
| `src/web2/transmission.ts` | `fetchFn: params.fetch ?? fetch,` | `fetchFn: withApplicationKey(params.fetch ?? fetch),` |
| `src/web2/session.ts` | `const useFetch = fetchFn ?? fetch;` | `const useFetch = withApplicationKey(fetchFn ?? fetch);` |
| `src/web2/session.ts` | `const fetchFn = params.fetch ?? fetch;` | `const fetchFn = withApplicationKey(params.fetch ?? fetch);` |
| `src/web2/secret.ts` | both `const fetchFn = params.fetch ?? fetch;` | wrap each the same way |
| `src/web2/principal.ts` | `const fetchFn = options?.fetch ?? fetch;` | `const fetchFn = withApplicationKey(options?.fetch ?? fetch);` |
| `src/web2/permit.ts` | `const fetchFn = params.fetch ?? fetch;` | wrap it |
| `src/web2/delegate.ts` | `const fetchFn = params.fetch ?? fetch;` | wrap it |
| `src/web2/auth.ts` | every `params.fetch ?? fetch` and `options?.fetch ?? fetch` | wrap each |
| `src/blackbox/publicKey.ts` | both `params.fetch ?? fetch` | wrap each |
| `src/blackbox/payload.ts` | both `params.fetch ?? fetch` | wrap each |
| `src/blackbox/jobs.ts` | `options?.fetch ?? fetch` and every `params.fetch ?? fetch` | wrap each |
| `src/blackbox/files.ts` | every `params.fetch ?? fetch` | wrap each |
| `src/internal/config/discovery.ts` | `const fetchFn = options?.fetch ?? globalThis.fetch.bind(globalThis);` | `const fetchFn = withApplicationKey(options?.fetch ?? globalThis.fetch.bind(globalThis));` |

`src/web2/blackbox/*` calls into `src/blackbox/*`, so those files get the header from the wrappers above. Do not wrap `src/internal/adapters/rpc-read-client.ts`.

`session.ts` line `const fetchFn = params.fetch;` stays a pass-through into `callCreateSession`, which wraps `fetchFn ?? fetch`. Do not wrap that line a second time.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/applicationKey.test.ts tests/applicationKey.register.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/web2 src/blackbox src/internal/config/discovery.ts tests/applicationKey.register.test.ts
git commit -m "$(cat <<'EOF'
Send the configured application key on Blackbox requests.

EOF
)"
```

---

### Task 3: Suite

- [ ] **Step 1: Run the SDK tests**

Run: `npm test`

Expected: PASS. A failure in an existing fetch test means a wrapper changed a request that is not going to the configured Blackbox origin. Fix the wrapper so an unset key, or a different origin, returns the original fetch unchanged. Do not change those tests to expect a header.

- [ ] **Step 2: Commit only if Step 1 required a fix**

```bash
git add src/internal/applicationKey.ts
git commit -m "$(cat <<'EOF'
Keep the application header off requests that are not for this Blackbox.

EOF
)"
```
