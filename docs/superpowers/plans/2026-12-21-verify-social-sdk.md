# Verify Social Token — SDK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `web2.auth.v2.verifySocial` so apps can check a stored social provider token without signing in or receiving a custody key.

**Architecture:** The helper posts `{ provider, token }` to `POST /web2/v2/auth/verify-social` with the same `x-application-key` wrapper as the other v2 auth calls. Success returns `{ valid: true, principalId }`. Failure throws `Web2AuthError`. `web2.auth.verifyCredentials` stays the password check. Token TTL and refresh stay on the app.

**Tech Stack:** TypeScript, existing `authV2.ts` fetch helpers, Vitest.

Spec: `CIFER-blackbox/docs/superpowers/specs/2026-12-21-verify-social-design.md` version 1.0.

Start this plan only after `CIFER-blackbox/docs/superpowers/plans/2026-12-21-verify-social-blackbox.md` is implemented. The SDK tests mock `fetch`; they do not need a live Blackbox.

## Global Constraints

- Function: `web2.auth.v2.verifySocial({ provider, token, blackboxUrl, fetch? })`.
- `provider` is `'google' | 'facebook' | 'apple'`. `token` is a non-empty string.
- Request: `POST {blackboxUrl}/web2/v2/auth/verify-social` with JSON `{ provider, token }`. Do not send `email`, `mlkemPublicKey`, or a refresh token.
- Success: `{ valid: true, principalId: string }`.
- Non-OK responses throw `Web2AuthError`, the same pattern as `web2.auth.verifyCredentials`.
- Reject an unknown provider or empty token in the SDK before `fetch`, with the same messages Blackbox uses: `provider must be google, facebook, or apple` and `token is required`.
- Do not add `verifySocial` to `web2.auth` v1.
- Do not change `web2.auth.verifyCredentials` or `web2.auth.v2.login`.
- Document the helper in `CHANGELOG.md` under `## [Unreleased]`, then sync the docs site. Also update `skill.md`, `scripts/generate-llm-txt.js`, and `docs-site/docs/guides/web2/authentication.md`.
- Changelog and docs must say: apps store `provider` and `token`; reuse the token while it is unexpired; Blackbox only checks the token the app sends; Google ID tokens last about 1 hour, Apple identity tokens about 10 minutes, Facebook mobile access tokens often about 60 days.
- Package version stays `0.6.6` in this plan. Do not bump the version.
- VEIL and other apps are out of scope.
- Work in `CIFER-sdk` on the current checkout. Do not create a git worktree. Commit only the files named in the task. Do not stage `docs/superpowers/plans/2026-12-17-sdk-0.6.5-v1-auth-deprecation.md` unless the user asks.

---

### Task 1: verifySocial helper and tests

**Files:**
- Modify: `CIFER-sdk/src/types/web2.ts`
- Modify: `CIFER-sdk/src/web2/authV2.ts`
- Create: `CIFER-sdk/tests/web2-auth-v2-verify-social.test.ts`
- Modify: `CIFER-sdk/tests/web2-auth-v1-routes.test.ts`

**Interfaces:**
- Consumes: `withApplicationKey`, `Web2AuthError`, `normalizeUrl`, `handleErrorResponse` already in `authV2.ts`
- Produces:
  - `V2VerifySocialParams { provider: 'google' | 'facebook' | 'apple'; token: string; blackboxUrl: string; fetch?: typeof fetch }`
  - `V2VerifySocialResult { valid: true; principalId: string }`
  - `verifySocial(params: V2VerifySocialParams): Promise<V2VerifySocialResult>`

- [ ] **Step 1: Write the failing test**

Create `tests/web2-auth-v2-verify-social.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { verifySocial } from '../src/web2/authV2.js';
import { Web2AuthError } from '../src/internal/errors/index.js';

function sentBody(): Record<string, string> {
  return JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, string>;
}

describe('web2.auth.v2.verifySocial', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts provider and token and returns valid plus principalId', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ valid: true, principalId: 'p-social' }), { status: 200 }),
    );

    const result = await verifySocial({
      provider: 'google',
      token: 'provider-token',
      blackboxUrl: 'http://localhost:3010/',
    });

    expect(result).toEqual({ valid: true, principalId: 'p-social' });
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('http://localhost:3010/web2/v2/auth/verify-social');
    expect(sentBody()).toEqual({ provider: 'google', token: 'provider-token' });
    expect(sentBody()).not.toHaveProperty('email');
    expect(sentBody()).not.toHaveProperty('mlkemPublicKey');
  });

  it('rejects an unknown provider before fetch', async () => {
    await expect(
      verifySocial({
        provider: 'github' as 'google',
        token: 't',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      message: 'provider must be google, facebook, or apple',
    }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects an empty token before fetch', async () => {
    await expect(
      verifySocial({
        provider: 'apple',
        token: '',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toEqual(expect.objectContaining({
      message: 'token is required',
    }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('throws Web2AuthError when Blackbox rejects the token', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ error: 'Invalid sign-in token.' }), { status: 401 }),
    );

    await expect(
      verifySocial({
        provider: 'facebook',
        token: 'expired',
        blackboxUrl: 'http://localhost:3010',
      }),
    ).rejects.toBeInstanceOf(Web2AuthError);
  });
});
```

In `tests/web2-auth-v1-routes.test.ts`, add this assertion next to the existing `auth.v2.login` check:

```ts
    expect(auth.v2.verifySocial).toEqual(expect.any(Function));
```

- [ ] **Step 2: Run test to verify it fails**

From `CIFER-sdk`:

```bash
npx vitest run tests/web2-auth-v2-verify-social.test.ts tests/web2-auth-v1-routes.test.ts
```

Expected: FAIL because `verifySocial` is not exported.

- [ ] **Step 3: Write minimal implementation**

Add to `src/types/web2.ts` after `V2SocialLoginParams`:

```ts
/**
 * Check a stored social provider token without signing in.
 *
 * @public
 */
export interface V2VerifySocialParams {
  /** Sign-in provider */
  provider: 'google' | 'facebook' | 'apple';
  /** Provider token the app stored at login or last refresh */
  token: string;
  /** Blackbox URL */
  blackboxUrl: string;
  /** Custom fetch implementation */
  fetch?: typeof fetch;
}

/**
 * Result of checking a social provider token.
 *
 * @public
 */
export interface V2VerifySocialResult {
  /** Always `true` on success (errors throw {@link Web2AuthError}) */
  valid: true;
  /** The principal UUID */
  principalId: string;
}
```

In `src/web2/authV2.ts`, import the new types and add:

```ts
/**
 * Check that a stored social token is still authentic and that the linked
 * CIFER account is still active.
 *
 * This does **not** create a session and does **not** return a custody key.
 * The app stores `provider` and `token`, reuses the token while it is
 * unexpired, and obtains a new provider token only after expiry.
 *
 * @param params - Provider, token, and Blackbox URL
 * @returns `{ valid: true, principalId }`
 * @throws {@link Web2AuthError} on invalid input or a rejected token
 */
export async function verifySocial(
  params: V2VerifySocialParams
): Promise<V2VerifySocialResult> {
  if (params.provider !== 'google' && params.provider !== 'facebook' && params.provider !== 'apple') {
    throw new Web2AuthError('provider must be google, facebook, or apple');
  }
  if (typeof params.token !== 'string' || params.token.length === 0) {
    throw new Web2AuthError('token is required');
  }

  const fetchFn = withApplicationKey(params.fetch ?? fetch);
  const endpoint = '/web2/v2/auth/verify-social';
  const response = await fetchFn(`${normalizeUrl(params.blackboxUrl)}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: params.provider,
      token: params.token,
    }),
  });
  if (!response.ok) {
    await handleErrorResponse(response, endpoint);
  }
  const body = (await response.json()) as { valid: true; principalId: string };
  return { valid: true, principalId: body.principalId };
}
```

`auth.ts` already does `export * as v2 from './authV2.js'`, so `web2.auth.v2.verifySocial` appears with no further export change.

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run tests/web2-auth-v2-verify-social.test.ts tests/web2-auth-v1-routes.test.ts tests/web2-auth-v2-login.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/types/web2.ts src/web2/authV2.ts tests/web2-auth-v2-verify-social.test.ts tests/web2-auth-v1-routes.test.ts
git commit -m "$(cat <<'EOF'
Add web2.auth.v2.verifySocial for stored provider tokens.

EOF
)"
```

---

### Task 2: Docs and changelog

**Files:**
- Modify: `CIFER-sdk/CHANGELOG.md`
- Modify: `CIFER-sdk/skill.md`
- Modify: `CIFER-sdk/scripts/generate-llm-txt.js`
- Modify: `CIFER-sdk/docs-site/docs/guides/web2/authentication.md`
- Modify: `CIFER-sdk/tests/docs-0.6.5-release.test.ts`
- Generated: `CIFER-sdk/docs-site/docs/changelog.md`, `CIFER-sdk/docs-site/static/llm.txt`, typedoc output from `docs:build`

**Interfaces:**
- Consumes: `web2.auth.v2.verifySocial` from Task 1
- Produces: Unreleased changelog entry and docs that name `verifySocial`

- [ ] **Step 1: Write the failing docs test**

In `tests/docs-0.6.5-release.test.ts`, add:

```ts
describe('verifySocial docs', () => {
  it('documents the v2 social token check', () => {
    const notes = read('CHANGELOG.md');
    const unreleased = notes.slice(notes.indexOf('## [Unreleased]'), notes.indexOf('## [0.6.6]'));
    expect(unreleased).toContain('web2.auth.v2.verifySocial');
    expect(unreleased).toContain('POST /web2/v2/auth/verify-social');

    const skill = read('skill.md');
    expect(skill).toContain('web2.auth.v2.verifySocial');

    const guide = read('docs-site/docs/guides/web2/authentication.md');
    expect(guide).toContain('web2.auth.v2.verifySocial');
  });
});
```

Also extend the llm.txt test so it expects `web2.auth.v2.verifySocial`.

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run tests/docs-0.6.5-release.test.ts
```

Expected: FAIL, `verifySocial` is missing from the docs.

- [ ] **Step 3: Update the docs**

Under `## [Unreleased]` in `CHANGELOG.md`, add:

```md
### Added

- **`web2.auth.v2.verifySocial()`** — Check a stored social provider token without signing in. `POST /web2/v2/auth/verify-social` with `{ provider, token }`. Success returns `{ valid: true, principalId }`. The call does not create a session and does not return a custody key. Invalid input or a rejected token throws `Web2AuthError`. Apps store `provider` and `token`, reuse the token while it is unexpired, and obtain a new provider token only after expiry. Blackbox only checks the token the app sends. Usual lifetimes: Google ID token about 1 hour, Apple identity token about 10 minutes, Facebook mobile access token often about 60 days. Password unlock stays on `web2.auth.verifyCredentials` until the March 2027 v1 removal.
```

In `skill.md`, after the social login example in the v2 namespace section, add:

```ts
const socialStillValid = await web2.auth.v2.verifySocial({
  provider: 'google',
  token: storedProviderToken,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// { valid: true, principalId }. No session and no custody key.
```

Replace the sentence `v2 has no separate key-registration call, no credential-check call, and no node-retry call.` with `v2 has no separate key-registration call and no node-retry call. Social unlock uses `web2.auth.v2.verifySocial`. Password unlock still uses `web2.auth.verifyCredentials` until the March 2027 removal.`

In `scripts/generate-llm-txt.js`, in section 7.1, replace `no credential-check call` with a `verifySocial` entry after the social login block:

```
verifySocial(params): Promise<{ valid: true, principalId: string }>
  POST /web2/v2/auth/verify-social
  Parameters: provider, token, blackboxUrl, fetch?
  provider is 'google', 'facebook', or 'apple'.
  Does not create a session and does not return a custody key.
  Apps store provider and token, reuse the token while it is unexpired,
  and obtain a new provider token only after expiry.

  Example:
    const result = await web2.auth.v2.verifySocial({
      provider: 'google',
      token: storedProviderToken,
      blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
    });
```

In `docs-site/docs/guides/web2/authentication.md`, after the social login example, add:

```md
Social unlock after inactivity uses `web2.auth.v2.verifySocial`. Store `provider` and `token`. Reuse the token while it is unexpired. Blackbox only checks the token you send.

```typescript
const checked = await web2.auth.v2.verifySocial({
  provider: 'google',
  token: storedProviderToken,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```
```

Change the v1 table row for `web2.auth.verifyCredentials` to:

```md
| `web2.auth.verifyCredentials` | password: keep v1 until March 2027. Social unlock: `web2.auth.v2.verifySocial` |
```

Then rebuild docs from `CIFER-sdk`:

```bash
npm run docs:build
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run tests/docs-0.6.5-release.test.ts tests/web2-auth-v2-verify-social.test.ts
npm test
```

Expected: PASS. `docs:build` succeeds.

- [ ] **Step 5: Commit**

```bash
git add CHANGELOG.md skill.md scripts/generate-llm-txt.js docs-site/docs/guides/web2/authentication.md docs-site/docs/changelog.md docs-site/static/llm.txt tests/docs-0.6.5-release.test.ts
git commit -m "$(cat <<'EOF'
Document web2.auth.v2.verifySocial for social unlock checks.

EOF
)"
```

If `docs:build` also rewrites typedoc markdown under `docs-site/docs/api/`, add those generated files to the same commit.

---

### Task 3: Full SDK suite

**Files:**
- Test: `CIFER-sdk/tests/**/*.test.ts`

- [ ] **Step 1: Run the full suite and type build**

```bash
npm test
npm run build
```

Expected: all tests pass and the package builds.

- [ ] **Step 2: Commit only if Task 3 required a fix**

If the suite or build needed a fix, commit only the files that fix required. If nothing changed, do not create an empty commit.
