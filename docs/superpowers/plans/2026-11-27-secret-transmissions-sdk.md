# Secret Transmissions SDK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Web2 client for the implemented Blackbox secret-transmission routes, without examples or the docs site.

**Architecture:** A new `web2.transmission` module signs the eight-part transmission string the same way `web2.permit` signs a transfer, posts the compact payload string, and returns Blackbox JSON. HTTP 200 with `success: false` is a result. `web2.createClient()` wraps the same functions with the stored session.

**Tech Stack:** TypeScript, Vitest, `@noble/hashes/sha256`, the existing `signDataString` helper, API Extractor for `etc/cifer-sdk.api.md`.

**Spec:** `CIFER-sdk/docs/superpowers/specs/2026-11-27-secret-transmissions-sdk-design.md`

## Global Constraints

- Web2 only. Signed chain id is `-1`. No Web3 and no `keyManagement` changes.
- Call only the Blackbox user routes. Do not call node routes, admin routes, or the audit log.
- Do not modify `examples/`, `docs-site/`, `skill.md`, `operational-guide.md`, or the changelog.
- Do not refactor `permit.ts`. Do not bump `package.json` version.
- `requestId` is a lowercase UUIDv4. Generate it when omitted.
- Change signature: `-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_<action>_<payloadDigest>`.
- `secretId` in the signature matches `/^[1-9]\d*$/` and `Number.isSafeInteger`. Reject `0`.
- Payload is the compact `JSON.stringify` string, with the key order in the spec. POST that string in `payload`.
- Read signature matches `listSecrets`: `-1_<principalId>_<sessionAddress>_<timestamp>`, sent as `data` and `signature` query params.
- HTTP 200 `{ success: false }` is returned. Non-OK HTTP throws `BlackboxError`. Local input errors throw `Web2AuthError` and do not call fetch.
- Tests use Vitest and a mocked `fetch`. No live cluster.
- Do not log signatures, payloads, session material, or private keys.

---

## File map

- Create: `CIFER-sdk/src/web2/transmission.ts` — signing, POST, GET.
- Modify: `CIFER-sdk/src/types/web2.ts` — public param and result types.
- Modify: `CIFER-sdk/src/web2/index.ts` — `export * as transmission`.
- Modify: `CIFER-sdk/src/web2/client.ts` — stored-session wrappers.
- Create: `CIFER-sdk/tests/web2-transmission.test.ts`.
- Modify: `CIFER-sdk/etc/cifer-sdk.api.md` — regenerated, not hand-edited.

Run every command from `CIFER-sdk/`.

### Task 1: Setup transmission

**Files:**
- Create: `CIFER-sdk/tests/web2-transmission.test.ts`
- Create: `CIFER-sdk/src/web2/transmission.ts`
- Modify: `CIFER-sdk/src/types/web2.ts` (append after `RequestPermitResult`)
- Modify: `CIFER-sdk/src/web2/index.ts`

**Interfaces:**
- Consumes: `Web2Session`, `signDataString`, `WEB2_CHAIN_ID`, `Web2AuthError`, `BlackboxError`.
- Produces: `SetupTransmissionParams`, `TransmissionChangeResult`, `setupTransmission(params: SetupTransmissionParams): Promise<TransmissionChangeResult>`.

- [ ] **Step 1: Write the failing setup tests**

Create `tests/web2-transmission.test.ts`:

```typescript
import { describe, it, expect, vi, afterEach } from 'vitest';
import { sha256 } from '@noble/hashes/sha256';
import type { Address, Hex } from '../src/types/common.js';
import type { Web2Session } from '../src/types/web2.js';
import { Web2AuthError } from '../src/internal/errors/index.js';

const ADDRESS = '0x1234567890123456789012345678901234567890' as Address;
const REQUEST_ID = '11111111-1111-4111-8111-111111111111';
const NOW = 1_700_000_000_000;

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function digestOf(payload: Record<string, unknown>): { payloadStr: string; digest: string } {
  const payloadStr = JSON.stringify(payload);
  return { payloadStr, digest: hex(sha256(new TextEncoder().encode(payloadStr))) };
}

function createSession(): Web2Session {
  return {
    principalId: 'owner-principal',
    sessionAddress: ADDRESS,
    expiresAt: new Date(NOW + 900_000).toISOString(),
    signer: {
      getAddress: vi.fn().mockResolvedValue(ADDRESS),
      signMessage: vi.fn().mockResolvedValue(('0x' + 'ab'.repeat(65)) as Hex),
    },
    isManaged: true,
    renew: vi.fn().mockResolvedValue(undefined),
    ensureValid: vi.fn().mockResolvedValue(undefined),
  };
}

function mockFetch(body: unknown, status = 200): ReturnType<typeof vi.fn> {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('setupTransmission', () => {
  it('signs the eight-part transmission string and posts the compact at_block payload', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const session = createSession();
    const fetchFn = mockFetch({
      success: true,
      transmissionId: 'tx-1',
      changeId: 'ch-1',
      secretId: 7,
      outcome: 'pending',
    });
    const { setupTransmission } = await import('../src/web2/transmission.js');
    const payload = {
      blockNumber: 100,
      protocol: 'at_block' as const,
      recipientPrincipalId: 'recipient-1',
    };
    const { payloadStr, digest } = digestOf(payload);

    const result = await setupTransmission({
      ...payload,
      session,
      secretId: 7,
      requestId: REQUEST_ID,
      blackboxUrl: 'http://localhost:3010/',
      fetch: fetchFn as unknown as typeof fetch,
    });

    expect(session.ensureValid).toHaveBeenCalledOnce();
    expect(result.success).toBe(true);
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:3010/web2/transmission/setup');
    const body = JSON.parse(String(init.body)) as {
      requestId: string;
      data: string;
      signature: string;
      payload: string;
    };
    expect(body.requestId).toBe(REQUEST_ID);
    expect(body.payload).toBe(payloadStr);
    expect(JSON.parse(body.payload)).toEqual(payload);
    expect(body.data).toBe(
      `-1_7_${ADDRESS}_${NOW}_transmission_${REQUEST_ID}_setup_${digest}`,
    );
    expect(body.signature).toBe('0x' + 'ab'.repeat(65));
    expect(init.method).toBe('POST');
  });

  it('omits blockNumber from an on_consent payload', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const fetchFn = mockFetch({ success: true, transmissionId: 'tx', changeId: 'ch', secretId: 7, outcome: 'pending' });
    const { setupTransmission } = await import('../src/web2/transmission.js');
    await setupTransmission({
      protocol: 'on_consent',
      recipientPrincipalId: 'recipient-1',
      consentees: ['c-1', 'c-2'],
      threshold: 2,
      session: createSession(),
      secretId: 7n,
      requestId: REQUEST_ID,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    });
    const body = JSON.parse(String((fetchFn.mock.calls[0] as [string, RequestInit])[1].body)) as { payload: string };
    expect(JSON.parse(body.payload)).toEqual({
      consentees: ['c-1', 'c-2'],
      protocol: 'on_consent',
      recipientPrincipalId: 'recipient-1',
      threshold: 2,
    });
  });

  it('returns HTTP 200 success false without throwing', async () => {
    const fetchFn = mockFetch({
      success: false,
      transmissionId: 'tx-1',
      changeId: 'ch-1',
      secretId: 7,
      error: 'Transmission was not stored by all five nodes',
    });
    const { setupTransmission } = await import('../src/web2/transmission.js');
    const result = await setupTransmission({
      protocol: 'at_block',
      blockNumber: 100,
      recipientPrincipalId: 'recipient-1',
      session: createSession(),
      secretId: 7,
      requestId: REQUEST_ID,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    });
    expect(result.success).toBe(false);
    expect(result.error).toBe('Transmission was not stored by all five nodes');
  });

  it('throws BlackboxError on HTTP 409', async () => {
    const fetchFn = mockFetch({ error: 'previous attempt is still clearing' }, 409);
    const { setupTransmission } = await import('../src/web2/transmission.js');
    await expect(setupTransmission({
      protocol: 'at_block',
      blockNumber: 100,
      recipientPrincipalId: 'recipient-1',
      session: createSession(),
      secretId: 7,
      requestId: REQUEST_ID,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    })).rejects.toMatchObject({
      name: 'BlackboxError',
      message: 'previous attempt is still clearing',
      statusCode: 409,
      endpoint: '/web2/transmission/setup',
    });
    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it('rejects a bad requestId, a zero secret, and a duplicate consentee before fetch', async () => {
    const fetchFn = mockFetch({});
    const session = createSession();
    const { setupTransmission } = await import('../src/web2/transmission.js');
    const base = {
      protocol: 'on_consent' as const,
      recipientPrincipalId: 'recipient-1',
      consentees: ['c-1', 'c-1'],
      threshold: 1,
      session,
      secretId: 0,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    };
    await expect(setupTransmission({ ...base, secretId: 7, requestId: 'nope' })).rejects.toBeInstanceOf(Web2AuthError);
    await expect(setupTransmission({ ...base, requestId: REQUEST_ID })).rejects.toBeInstanceOf(Web2AuthError);
    await expect(setupTransmission({
      ...base,
      secretId: 7,
      requestId: REQUEST_ID,
    })).rejects.toThrow('consentees must be distinct');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 1b: Cover generated ids and the remaining local rejects**

Append this test inside `describe('setupTransmission')`:

```typescript
  it('generates one requestId and puts that same id in the signature', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const fetchFn = mockFetch({ success: true, transmissionId: 'tx', changeId: 'ch', secretId: 7, outcome: 'pending' });
    const { setupTransmission } = await import('../src/web2/transmission.js');
    await setupTransmission({
      protocol: 'on_consent_at_block',
      blockNumber: 100,
      recipientPrincipalId: 'recipient-1',
      consentees: ['c-2', 'c-1'],
      threshold: 1,
      session: createSession(),
      secretId: 7,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    });
    const body = JSON.parse(String((fetchFn.mock.calls[0] as [string, RequestInit])[1].body)) as {
      requestId: string;
      data: string;
      payload: string;
    };
    expect(body.requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(body.data).toContain(`_transmission_${body.requestId}_setup_`);
    expect(JSON.parse(body.payload)).toEqual({
      blockNumber: 100,
      consentees: ['c-2', 'c-1'],
      protocol: 'on_consent_at_block',
      recipientPrincipalId: 'recipient-1',
      threshold: 1,
    });
  });

  it('rejects the owner as recipient, 16 consentees, and a zero threshold before fetch', async () => {
    const fetchFn = mockFetch({});
    const session = createSession();
    const { setupTransmission } = await import('../src/web2/transmission.js');
    await expect(setupTransmission({
      protocol: 'at_block',
      blockNumber: 100,
      recipientPrincipalId: session.principalId,
      session,
      secretId: 7,
      requestId: REQUEST_ID,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    })).rejects.toThrow('recipientPrincipalId must be a principal other than the owner');
    await expect(setupTransmission({
      protocol: 'on_consent',
      recipientPrincipalId: 'recipient-1',
      consentees: Array.from({ length: 16 }, (_, i) => `c-${i}`),
      threshold: 1,
      session,
      secretId: 7,
      requestId: REQUEST_ID,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    })).rejects.toThrow('consentees must be 1 to 15 principals');
    await expect(setupTransmission({
      protocol: 'on_consent',
      recipientPrincipalId: 'recipient-1',
      consentees: ['c-1'],
      threshold: 0,
      session,
      secretId: 7,
      requestId: REQUEST_ID,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    })).rejects.toThrow('threshold must be an integer from 1 through the consentee count');
    expect(fetchFn).not.toHaveBeenCalled();
  });
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-transmission.test.ts`

Expected: FAIL because `../src/web2/transmission.js` does not export `setupTransmission`.

- [ ] **Step 3: Add the setup types**

Append this to `src/types/web2.ts` after `RequestPermitResult`:

```typescript
// ============================================================================
// Transmission Types
// ============================================================================

/**
 * Transmission protocol selected at setup.
 *
 * @public
 */
export type TransmissionProtocol = 'at_block' | 'on_consent' | 'on_consent_at_block';

/**
 * Body Blackbox returns for setup, cancel, approve, and withdraw.
 * HTTP 200 with `success: false` is a finished failure, not an exception.
 *
 * @public
 */
export interface TransmissionChangeResult {
  /** Whether all five nodes stored the change. */
  success: boolean;
  /** Transmission id assigned by Blackbox. */
  transmissionId: string;
  /** Change id assigned by Blackbox. */
  changeId: string;
  /** Secret the change applies to. */
  secretId: number;
  /** Present when `success` is true. */
  outcome?: 'pending' | 'cancelled';
  /** Present when `success` is false. */
  error?: string;
}

interface TransmissionCallBase {
  /** Active Web2 session. */
  session: Web2Session;
  /** Positive safe integer secret id. */
  secretId: number | bigint;
  /**
   * Optional lowercase UUIDv4. Omit to generate one.
   * Reuse the same value only to read the stored result of the same body.
   */
  requestId?: string;
  /** Blackbox URL. */
  blackboxUrl: string;
  /** Custom fetch implementation. */
  fetch?: typeof fetch;
}

/**
 * Setup an AtBlock transmission.
 *
 * @public
 */
export interface SetupAtBlockTransmissionParams extends TransmissionCallBase {
  /** Protocol discriminator. */
  protocol: 'at_block';
  /** Existing principal that will receive the secret. Not the owner. */
  recipientPrincipalId: string;
  /** Base block that must be reached. Blackbox requires it to be in the future. */
  blockNumber: number;
}

/**
 * Setup an OnConsent transmission.
 *
 * @public
 */
export interface SetupOnConsentTransmissionParams extends TransmissionCallBase {
  /** Protocol discriminator. */
  protocol: 'on_consent';
  /** Existing principal that will receive the secret. Not the owner. */
  recipientPrincipalId: string;
  /** One to fifteen distinct principal ids. The owner cannot be one of them. */
  consentees: string[];
  /** Integer from 1 through `consentees.length`. */
  threshold: number;
}

/**
 * Setup an OnConsentAtBlock transmission.
 *
 * @public
 */
export interface SetupOnConsentAtBlockTransmissionParams extends TransmissionCallBase {
  /** Protocol discriminator. */
  protocol: 'on_consent_at_block';
  /** Existing principal that will receive the secret. Not the owner. */
  recipientPrincipalId: string;
  /** Base block that must be reached. Blackbox requires it to be in the future. */
  blockNumber: number;
  /** One to fifteen distinct principal ids. The owner cannot be one of them. */
  consentees: string[];
  /** Integer from 1 through `consentees.length`. */
  threshold: number;
}

/**
 * Setup parameters, discriminated by `protocol`.
 *
 * @public
 */
export type SetupTransmissionParams =
  | SetupAtBlockTransmissionParams
  | SetupOnConsentTransmissionParams
  | SetupOnConsentAtBlockTransmissionParams;
```

- [ ] **Step 4: Write `setupTransmission`**

Create `src/web2/transmission.ts`:

```typescript
/**
 * @module web2/transmission
 * @description Web2 secret transmissions. The session signs. Blackbox coordinates the nodes.
 */

import { sha256 } from '@noble/hashes/sha256';
import { WEB2_CHAIN_ID } from '../types/common.js';
import type {
  SetupTransmissionParams,
  TransmissionChangeResult,
  Web2Session,
} from '../types/web2.js';
import { signDataString } from '../internal/auth/signer.js';
import { BlackboxError, Web2AuthError } from '../internal/errors/index.js';

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const PRINCIPAL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;

type TransmissionAction = 'setup' | 'cancel' | 'approve' | 'withdraw';

function normalizeUrl(blackboxUrl: string): string {
  return blackboxUrl.replace(/\/$/, '');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sha256Hex(value: string): string {
  return bytesToHex(sha256(new TextEncoder().encode(value)));
}

function generateRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytesToHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function resolveRequestId(requestId: string | undefined): string {
  if (requestId !== undefined) {
    if (!UUID_V4_PATTERN.test(requestId)) {
      throw new Web2AuthError('requestId must be a lowercase UUIDv4');
    }
    return requestId;
  }
  return generateRequestId();
}

function canonicalSecretId(secretId: number | bigint): string {
  if (typeof secretId === 'bigint') {
    if (secretId < 1n || secretId > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Web2AuthError('secretId must be a positive safe integer');
    }
    return secretId.toString();
  }
  if (!Number.isSafeInteger(secretId) || secretId < 1) {
    throw new Web2AuthError('secretId must be a positive safe integer');
  }
  return String(secretId);
}

function assertPrincipalId(value: string, label: string): void {
  if (!PRINCIPAL_ID_PATTERN.test(value)) {
    throw new Web2AuthError(`${label} must be a principal id`);
  }
}

function assertSetup(params: SetupTransmissionParams): void {
  assertPrincipalId(params.recipientPrincipalId, 'recipientPrincipalId');
  if (params.recipientPrincipalId === params.session.principalId) {
    throw new Web2AuthError('recipientPrincipalId must be a principal other than the owner');
  }
  if (params.protocol === 'at_block') {
    if (!Number.isSafeInteger(params.blockNumber) || params.blockNumber < 0) {
      throw new Web2AuthError('blockNumber must be a non-negative safe integer');
    }
    return;
  }
  const { consentees, threshold } = params;
  if (consentees.length < 1 || consentees.length > 15) {
    throw new Web2AuthError('consentees must be 1 to 15 principals');
  }
  if (new Set(consentees).size !== consentees.length) {
    throw new Web2AuthError('consentees must be distinct');
  }
  for (const consentee of consentees) {
    assertPrincipalId(consentee, 'consentee');
    if (consentee === params.session.principalId) {
      throw new Web2AuthError('The owner cannot be a consentee');
    }
  }
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > consentees.length) {
    throw new Web2AuthError('threshold must be an integer from 1 through the consentee count');
  }
  if (params.protocol === 'on_consent_at_block') {
    if (!Number.isSafeInteger(params.blockNumber) || params.blockNumber < 0) {
      throw new Web2AuthError('blockNumber must be a non-negative safe integer');
    }
  }
}

function setupPayload(params: SetupTransmissionParams): Record<string, unknown> {
  if (params.protocol === 'at_block') {
    return {
      blockNumber: params.blockNumber,
      protocol: params.protocol,
      recipientPrincipalId: params.recipientPrincipalId,
    };
  }
  if (params.protocol === 'on_consent') {
    return {
      consentees: params.consentees,
      protocol: params.protocol,
      recipientPrincipalId: params.recipientPrincipalId,
      threshold: params.threshold,
    };
  }
  return {
    blockNumber: params.blockNumber,
    consentees: params.consentees,
    protocol: params.protocol,
    recipientPrincipalId: params.recipientPrincipalId,
    threshold: params.threshold,
  };
}

async function postChange(args: {
  action: TransmissionAction;
  session: Web2Session;
  secretId: number | bigint;
  payload: Record<string, unknown>;
  requestId: string | undefined;
  blackboxUrl: string;
  fetch: typeof fetch | undefined;
}): Promise<TransmissionChangeResult> {
  const requestId = resolveRequestId(args.requestId);
  const secretIdPart = canonicalSecretId(args.secretId);
  await args.session.ensureValid();
  const sessionAddress = await args.session.signer.getAddress();
  const timestamp = Date.now();
  const payloadStr = JSON.stringify(args.payload);
  const payloadDigest = sha256Hex(payloadStr);
  const dataString = `${WEB2_CHAIN_ID}_${secretIdPart}_${sessionAddress}_${timestamp}_transmission_${requestId}_${args.action}_${payloadDigest}`;
  const signed = await signDataString(dataString, args.session.signer);
  const endpoint = `/web2/transmission/${args.action}`;
  const fetchFn = args.fetch ?? fetch;
  const response = await fetchFn(`${normalizeUrl(args.blackboxUrl)}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestId,
      data: signed.data,
      signature: signed.signature,
      payload: payloadStr,
    }),
  });
  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const msg =
      (typeof errorBody.error === 'string' && errorBody.error) ||
      (typeof errorBody.message === 'string' && errorBody.message) ||
      `Transmission ${args.action} failed with status ${response.status}`;
    throw new BlackboxError(msg, { statusCode: response.status, endpoint });
  }
  return (await response.json()) as TransmissionChangeResult;
}

/**
 * Set up one transmission on a Web2 secret.
 *
 * The signed string is
 * `-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_setup_<payloadDigest>`.
 * There is no email step. A live owner session is enough.
 *
 * @param params - Protocol, recipient, and the condition fields for that protocol.
 * @returns The Blackbox decision. Check `success`. A false result is not pending.
 */
export async function setupTransmission(
  params: SetupTransmissionParams,
): Promise<TransmissionChangeResult> {
  resolveRequestId(params.requestId);
  canonicalSecretId(params.secretId);
  assertSetup(params);
  return postChange({
    action: 'setup',
    session: params.session,
    secretId: params.secretId,
    payload: setupPayload(params),
    requestId: params.requestId,
    blackboxUrl: params.blackboxUrl,
    fetch: params.fetch,
  });
}
```

`resolveRequestId` and `canonicalSecretId` run before `assertSetup` so a bad id fails before party checks. `postChange` runs them again. That second call is the same pure check.

Export the module from `src/web2/index.ts`:

```typescript
export * as transmission from './transmission.js';
```

Place it after the `permit` export. In the file's top comment, add "transmission setup and reads" to the sentence that lists secret/delegate/permit operations.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run tests/web2-transmission.test.ts`

Expected: PASS, 7 tests.

- [ ] **Step 6: Commit**

```bash
git add src/types/web2.ts src/web2/transmission.ts src/web2/index.ts tests/web2-transmission.test.ts
git commit -m "$(cat <<'EOF'
feat: sign Web2 transmission setup from the session

EOF
)"
```

### Task 2: Cancel, approve, and withdraw

**Files:**
- Modify: `CIFER-sdk/src/types/web2.ts`
- Modify: `CIFER-sdk/src/web2/transmission.ts`
- Modify: `CIFER-sdk/tests/web2-transmission.test.ts`

**Interfaces:**
- Consumes: `postChange` from Task 1.
- Produces: `TransmissionFollowUpParams`, `cancelTransmission`, `approveTransmission`, `withdrawTransmission`, each `(params: TransmissionFollowUpParams) => Promise<TransmissionChangeResult>`.

- [ ] **Step 1: Write the failing follow-up tests**

Append to `tests/web2-transmission.test.ts`:

```typescript
describe('transmission follow-ups', () => {
  it('cancel signs action cancel and a payload of only transmissionId', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const fetchFn = mockFetch({
      success: true,
      transmissionId: 'tx-1',
      changeId: 'ch-2',
      secretId: 7,
      outcome: 'cancelled',
    });
    const { cancelTransmission } = await import('../src/web2/transmission.js');
    const result = await cancelTransmission({
      session: createSession(),
      secretId: 7,
      transmissionId: 'tx-1',
      requestId: REQUEST_ID,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    });
    expect(result.outcome).toBe('cancelled');
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:3010/web2/transmission/cancel');
    const body = JSON.parse(String(init.body)) as { data: string; payload: string };
    expect(JSON.parse(body.payload)).toEqual({ transmissionId: 'tx-1' });
    const { digest } = digestOf({ transmissionId: 'tx-1' });
    expect(body.data).toBe(
      `-1_7_${ADDRESS}_${NOW}_transmission_${REQUEST_ID}_cancel_${digest}`,
    );
  });

  it('approve and withdraw use their own paths', async () => {
    const fetchFn = mockFetch({ success: true, transmissionId: 'tx-1', changeId: 'ch', secretId: 7, outcome: 'pending' });
    const { approveTransmission, withdrawTransmission } = await import('../src/web2/transmission.js');
    const params = {
      session: createSession(),
      secretId: 7,
      transmissionId: 'tx-1',
      requestId: REQUEST_ID,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    };
    await approveTransmission(params);
    await withdrawTransmission(params);
    const urls = fetchFn.mock.calls.map((call) => (call as [string])[0]);
    expect(urls).toEqual([
      'http://localhost:3010/web2/transmission/approve',
      'http://localhost:3010/web2/transmission/withdraw',
    ]);
  });

  it('rejects an empty transmissionId before fetch', async () => {
    const fetchFn = mockFetch({});
    const { cancelTransmission } = await import('../src/web2/transmission.js');
    await expect(cancelTransmission({
      session: createSession(),
      secretId: 7,
      transmissionId: '',
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    })).rejects.toThrow('transmissionId is required');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-transmission.test.ts`

Expected: FAIL because `cancelTransmission` is not exported.

- [ ] **Step 3: Add the follow-up type and functions**

Append to `src/types/web2.ts`:

```typescript
/**
 * Cancel, approve, or withdraw an existing transmission.
 *
 * @public
 */
export interface TransmissionFollowUpParams extends TransmissionCallBase {
  /** Id returned by setup. */
  transmissionId: string;
}
```

`TransmissionCallBase` is not exported. `TransmissionFollowUpParams` extends it in the same file, so the interface stays in `web2.ts` below the setup types.

Add these imports to `src/web2/transmission.ts`: `TransmissionFollowUpParams`.

Append:

```typescript
function assertTransmissionId(transmissionId: string): void {
  if (transmissionId.length === 0) {
    throw new Web2AuthError('transmissionId is required');
  }
}

async function followUp(
  action: 'cancel' | 'approve' | 'withdraw',
  params: TransmissionFollowUpParams,
): Promise<TransmissionChangeResult> {
  resolveRequestId(params.requestId);
  canonicalSecretId(params.secretId);
  assertTransmissionId(params.transmissionId);
  return postChange({
    action,
    session: params.session,
    secretId: params.secretId,
    payload: { transmissionId: params.transmissionId },
    requestId: params.requestId,
    blackboxUrl: params.blackboxUrl,
    fetch: params.fetch,
  });
}

/** Cancel a pending transmission. Requires the owner's live session. */
export function cancelTransmission(params: TransmissionFollowUpParams): Promise<TransmissionChangeResult> {
  return followUp('cancel', params);
}

/** Record this consentee's approval. Requires that consentee's live session. */
export function approveTransmission(params: TransmissionFollowUpParams): Promise<TransmissionChangeResult> {
  return followUp('approve', params);
}

/** Remove this consentee's confirmed approval. Requires that consentee's live session. */
export function withdrawTransmission(params: TransmissionFollowUpParams): Promise<TransmissionChangeResult> {
  return followUp('withdraw', params);
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/web2-transmission.test.ts`

Expected: PASS, 10 tests.

- [ ] **Step 5: Commit**

```bash
git add src/types/web2.ts src/web2/transmission.ts tests/web2-transmission.test.ts
git commit -m "$(cat <<'EOF'
feat: sign transmission cancel, approve, and withdraw

EOF
)"
```

### Task 3: Reads and usage

**Files:**
- Modify: `CIFER-sdk/src/types/web2.ts`
- Modify: `CIFER-sdk/src/web2/transmission.ts`
- Modify: `CIFER-sdk/tests/web2-transmission.test.ts`

**Interfaces:**
- Consumes: `Web2Session`, `canonicalSecretId`, `normalizeUrl`, `signDataString`.
- Produces:
  - `listTransmissions(params: TransmissionReadParams): Promise<TransmissionListResult>`
  - `getTransmission(params: TransmissionSecretReadParams): Promise<TransmissionLookupResult>`
  - `listTransmissionHistory(params: TransmissionHistoryParams): Promise<TransmissionListResult>`
  - `listConsentTransmissions(params: TransmissionReadParams): Promise<TransmissionListResult>`
  - `listIncomingTransmissions(params: TransmissionReadParams): Promise<TransmissionListResult>`
  - `getTransmissionUsage(params: TransmissionReadParams): Promise<TransmissionUsage>`

- [ ] **Step 1: Write the failing read tests**

Append to `tests/web2-transmission.test.ts`:

```typescript
describe('transmission reads', () => {
  it('lists pending transmissions with the four-part session string', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const session = createSession();
    const fetchFn = mockFetch({ transmissions: [] });
    const { listTransmissions } = await import('../src/web2/transmission.js');
    const result = await listTransmissions({
      session,
      blackboxUrl: 'http://localhost:3010/',
      fetch: fetchFn as unknown as typeof fetch,
    });
    expect(result.transmissions).toEqual([]);
    expect(session.ensureValid).toHaveBeenCalledOnce();
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe('GET');
    expect(url).toBe(
      `http://localhost:3010/web2/transmission?data=${encodeURIComponent(`-1_owner-principal_${ADDRESS}_${NOW}`)}&signature=${encodeURIComponent('0x' + 'ab'.repeat(65))}`,
    );
  });

  it('gets one secret and keeps a null transmission', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const fetchFn = mockFetch({ transmission: null });
    const { getTransmission } = await import('../src/web2/transmission.js');
    const result = await getTransmission({
      session: createSession(),
      secretId: 7,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    });
    expect(result.transmission).toBeNull();
    const url = (fetchFn.mock.calls[0] as [string])[0];
    expect(url).toContain('/web2/transmission?');
    expect(url).toContain('secretId=7');
    expect(url).not.toContain('includeHistory');
  });

  it('requests history for one secret', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const fetchFn = mockFetch({ transmissions: [] });
    const { listTransmissionHistory } = await import('../src/web2/transmission.js');
    await listTransmissionHistory({
      session: createSession(),
      secretId: 7,
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    });
    const url = (fetchFn.mock.calls[0] as [string])[0];
    expect(url).toContain('includeHistory=true');
    expect(url).toContain('secretId=7');
  });

  it('reads consent, incoming, and usage from their routes', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const usage = {
      enabled: { at_block: false, on_consent: true, on_consent_at_block: false },
      limits: { at_block: 0, on_consent: 2, on_consent_at_block: 0 },
      used: { at_block: 0, on_consent: 1, on_consent_at_block: 0 },
      period_start: 10,
      period_end: 20,
    };
    const fetchFn = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ transmissions: [{ callerApproved: false }] }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ transmissions: [] }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => usage });
    const session = createSession();
    const { listConsentTransmissions, listIncomingTransmissions, getTransmissionUsage } = await import('../src/web2/transmission.js');
    const shared = { session, blackboxUrl: 'http://localhost:3010', fetch: fetchFn as unknown as typeof fetch };
    const consent = await listConsentTransmissions(shared);
    const incoming = await listIncomingTransmissions(shared);
    const got = await getTransmissionUsage(shared);
    expect(consent.transmissions[0]?.callerApproved).toBe(false);
    expect(incoming.transmissions).toEqual([]);
    expect(got.period_start).toBe(10);
    expect(got.period_end).toBe(20);
    const urls = fetchFn.mock.calls.map((call) => (call as [string])[0]);
    expect(urls[0]).toContain('/web2/transmissions/consent?');
    expect(urls[1]).toContain('/web2/transmissions/incoming?');
    expect(urls[2]).toContain('/web2/transmission/usage?');
  });

  it('throws BlackboxError when a read is not ok', async () => {
    const fetchFn = mockFetch({ error: 'recovery in progress' }, 503);
    const { listTransmissions } = await import('../src/web2/transmission.js');
    await expect(listTransmissions({
      session: createSession(),
      blackboxUrl: 'http://localhost:3010',
      fetch: fetchFn as unknown as typeof fetch,
    })).rejects.toMatchObject({
      name: 'BlackboxError',
      message: 'recovery in progress',
      statusCode: 503,
      endpoint: '/web2/transmission',
    });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-transmission.test.ts`

Expected: FAIL because `listTransmissions` is not exported.

- [ ] **Step 3: Add the read types and functions**

Append to `src/types/web2.ts`:

```typescript
/**
 * One transmission row as Blackbox returns it on the user reads.
 *
 * @public
 */
export interface TransmissionView {
  /** Transmission id. */
  transmissionId: string;
  /** Secret id. */
  secretId: number;
  /** Principal who set the transmission up. */
  ownerPrincipalId: string;
  /** Principal who receives the secret when it executes. */
  recipientPrincipalId: string;
  /** Protocol chosen at setup. */
  protocol: TransmissionProtocol;
  /** Base block, or null when the protocol has no block. */
  blockNumber: number | null;
  /** Consentee principal ids. Empty for at_block. */
  consentees: string[];
  /** Consent threshold, or null for at_block. */
  threshold: number | null;
  /** Latest accepted action. */
  action: string;
  /** Blackbox attempt state. */
  state: string;
  /** User-facing outcome once the attempt is accepted. */
  outcome: 'pending' | 'executed' | 'cancelled' | null;
  /** Acceptance time in milliseconds, or null before acceptance. */
  acceptedAt: number | null;
  /** Creation time in milliseconds. */
  createdAt: number;
  /** Consent reads only. True when this caller already has a confirmed approval. */
  callerApproved?: boolean;
}

/**
 * List returned by the pending, history, consent, and incoming reads.
 *
 * @public
 */
export interface TransmissionListResult {
  /** Transmissions visible to this caller. Empty means none. */
  transmissions: TransmissionView[];
}

/**
 * One secret's pending transmission, or null.
 *
 * @public
 */
export interface TransmissionLookupResult {
  /** Pending transmission for the secret, or null. */
  transmission: TransmissionView | null;
}

/**
 * Enablement, limits, and usage for the caller's current cycle.
 * `period_start` and `period_end` keep Blackbox's field names.
 *
 * @public
 */
export interface TransmissionUsage {
  /** Whether an admin has enabled each protocol. */
  enabled: Record<TransmissionProtocol, boolean>;
  /** Limit for each protocol this cycle. */
  limits: Record<TransmissionProtocol, number>;
  /** Pending or executed setups accepted in this cycle. */
  used: Record<TransmissionProtocol, number>;
  /** Cycle start, milliseconds, or null when Blackbox has no window. */
  period_start: number | null;
  /** Cycle end, milliseconds, or null when Blackbox has no window. */
  period_end: number | null;
}

/**
 * Session-authenticated transmission read.
 *
 * @public
 */
export interface TransmissionReadParams {
  /** Active Web2 session. */
  session: Web2Session;
  /** Blackbox URL. */
  blackboxUrl: string;
  /** Custom fetch implementation. */
  fetch?: typeof fetch;
}

/**
 * Read the caller's pending transmission for one secret.
 *
 * @public
 */
export interface TransmissionSecretReadParams extends TransmissionReadParams {
  /** Positive safe integer secret id. */
  secretId: number | bigint;
}

/**
 * History read. `secretId` narrows it to one secret.
 *
 * @public
 */
export interface TransmissionHistoryParams extends TransmissionReadParams {
  /** Optional positive safe integer secret id. */
  secretId?: number | bigint;
}
```

Add the new types to the import in `src/web2/transmission.ts`. Append:

```typescript
async function signedRead(params: TransmissionReadParams): Promise<{
  base: string;
  fetchFn: typeof fetch;
  data: string;
  signature: string;
}> {
  await params.session.ensureValid();
  const sessionAddress = await params.session.signer.getAddress();
  const timestamp = Date.now();
  const dataString = `${WEB2_CHAIN_ID}_${params.session.principalId}_${sessionAddress}_${timestamp}`;
  const signed = await signDataString(dataString, params.session.signer);
  return {
    base: normalizeUrl(params.blackboxUrl),
    fetchFn: params.fetch ?? fetch,
    data: signed.data,
    signature: signed.signature,
  };
}

function readUrl(
  base: string,
  path: string,
  data: string,
  signature: string,
  extra?: { includeHistory?: boolean; secretId?: string },
): string {
  const query = new URLSearchParams();
  query.set('data', data);
  query.set('signature', signature);
  if (extra?.includeHistory) query.set('includeHistory', 'true');
  if (extra?.secretId !== undefined) query.set('secretId', extra.secretId);
  return `${base}${path}?${query.toString()}`;
}

async function getJson<T>(fetchFn: typeof fetch, url: string, endpoint: string): Promise<T> {
  const response = await fetchFn(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const msg =
      (typeof errorBody.error === 'string' && errorBody.error) ||
      (typeof errorBody.message === 'string' && errorBody.message) ||
      `Transmission read failed with status ${response.status}`;
    throw new BlackboxError(msg, { statusCode: response.status, endpoint });
  }
  return (await response.json()) as T;
}

/** Every pending transmission the caller set up. */
export async function listTransmissions(params: TransmissionReadParams): Promise<TransmissionListResult> {
  const read = await signedRead(params);
  return getJson(read.fetchFn, readUrl(read.base, '/web2/transmission', read.data, read.signature), '/web2/transmission');
}

/** The caller's pending transmission for one secret, or null. */
export async function getTransmission(params: TransmissionSecretReadParams): Promise<TransmissionLookupResult> {
  const secretId = canonicalSecretId(params.secretId);
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmission', read.data, read.signature, { secretId }),
    '/web2/transmission',
  );
}

/** Pending, executed, and cancelled transmissions the caller set up. */
export async function listTransmissionHistory(params: TransmissionHistoryParams): Promise<TransmissionListResult> {
  const secretId = params.secretId === undefined ? undefined : canonicalSecretId(params.secretId);
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmission', read.data, read.signature, { includeHistory: true, secretId }),
    '/web2/transmission',
  );
}

/** Pending consent transmissions that name the caller, with `callerApproved`. */
export async function listConsentTransmissions(params: TransmissionReadParams): Promise<TransmissionListResult> {
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmissions/consent', read.data, read.signature),
    '/web2/transmissions/consent',
  );
}

/** Pending or executed transmissions that name the caller as recipient. */
export async function listIncomingTransmissions(params: TransmissionReadParams): Promise<TransmissionListResult> {
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmissions/incoming', read.data, read.signature),
    '/web2/transmissions/incoming',
  );
}

/** Enabled protocols, limits, used counts, and the current cycle bounds. */
export async function getTransmissionUsage(params: TransmissionReadParams): Promise<TransmissionUsage> {
  const read = await signedRead(params);
  return getJson(
    read.fetchFn,
    readUrl(read.base, '/web2/transmission/usage', read.data, read.signature),
    '/web2/transmission/usage',
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/web2-transmission.test.ts`

Expected: PASS, 15 tests.

- [ ] **Step 5: Commit**

```bash
git add src/types/web2.ts src/web2/transmission.ts tests/web2-transmission.test.ts
git commit -m "$(cat <<'EOF'
feat: read Web2 transmissions and protocol usage

EOF
)"
```

### Task 4: Stored-session client

**Files:**
- Modify: `CIFER-sdk/src/web2/client.ts`
- Modify: `CIFER-sdk/tests/web2-transmission.test.ts`

**Interfaces:**
- Consumes: every function from Tasks 1–3.
- Produces: the same function names on `Web2Client`. Session, `blackboxUrl`, and `fetch` are optional overrides. `requestId` is forwarded. A missing session throws `Web2SessionError` with the existing message from `requireSession`.

- [ ] **Step 1: Write the failing client test**

Append to `tests/web2-transmission.test.ts`:

```typescript
describe('createClient transmissions', () => {
  it('uses the stored session, strips a trailing slash, and forwards requestId', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    const session = createSession();
    const fetchFn = mockFetch({
      success: true,
      transmissionId: 'tx-1',
      changeId: 'ch-1',
      secretId: 7,
      outcome: 'pending',
    });
    const { createClient } = await import('../src/web2/client.js');
    const client = createClient({
      blackboxUrl: 'http://localhost:3010/',
      fetch: fetchFn as unknown as typeof fetch,
    });
    client.setSession(session);
    await client.setupTransmission({
      protocol: 'at_block',
      blockNumber: 100,
      recipientPrincipalId: 'recipient-1',
      secretId: 7,
      requestId: REQUEST_ID,
    });
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:3010/web2/transmission/setup');
    const body = JSON.parse(String(init.body)) as { requestId: string };
    expect(body.requestId).toBe(REQUEST_ID);
    expect(session.ensureValid).toHaveBeenCalledOnce();
  });

  it('throws Web2SessionError when no session is stored', async () => {
    const { createClient } = await import('../src/web2/client.js');
    const { Web2SessionError } = await import('../src/internal/errors/index.js');
    const client = createClient({ blackboxUrl: 'http://localhost:3010' });
    await expect(client.listTransmissions()).rejects.toBeInstanceOf(Web2SessionError);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/web2-transmission.test.ts`

Expected: FAIL because `client.setupTransmission` does not exist.

- [ ] **Step 3: Add the client methods**

Import `SetupTransmissionParams` into `src/web2/client.ts` for the setup call. Import the transmission functions as a namespace so they do not collide with the methods:

```typescript
import * as transmissionModule from './transmission.js';
```

Add this block to `Web2Client` after the permit method:

```typescript
  /**
   * Set up a transmission with the stored session.
   * Check `success` on the result. False means the setup did not become pending.
   */
  setupTransmission(
    params: Omit<SetupTransmissionParams, 'session' | 'blackboxUrl' | 'fetch'> & {
      session?: Web2Session;
      blackboxUrl?: string;
      fetch?: typeof fetch;
    },
  ): Promise<TransmissionChangeResult>;

  /** Cancel a pending transmission with the stored session. */
  cancelTransmission(
    params: Omit<TransmissionFollowUpParams, 'session' | 'blackboxUrl' | 'fetch'> & {
      session?: Web2Session;
      blackboxUrl?: string;
      fetch?: typeof fetch;
    },
  ): Promise<TransmissionChangeResult>;

  /** Approve a consent transmission with the stored session. */
  approveTransmission(
    params: Omit<TransmissionFollowUpParams, 'session' | 'blackboxUrl' | 'fetch'> & {
      session?: Web2Session;
      blackboxUrl?: string;
      fetch?: typeof fetch;
    },
  ): Promise<TransmissionChangeResult>;

  /** Withdraw a confirmed approval with the stored session. */
  withdrawTransmission(
    params: Omit<TransmissionFollowUpParams, 'session' | 'blackboxUrl' | 'fetch'> & {
      session?: Web2Session;
      blackboxUrl?: string;
      fetch?: typeof fetch;
    },
  ): Promise<TransmissionChangeResult>;

  /** List pending transmissions for the stored session. */
  listTransmissions(params?: {
    session?: Web2Session;
    blackboxUrl?: string;
    fetch?: typeof fetch;
  }): Promise<TransmissionListResult>;

  /** Read the stored session's pending transmission for one secret. */
  getTransmission(params: {
    secretId: number | bigint;
    session?: Web2Session;
    blackboxUrl?: string;
    fetch?: typeof fetch;
  }): Promise<TransmissionLookupResult>;

  /** List the stored session's pending, executed, and cancelled transmissions. */
  listTransmissionHistory(params?: {
    secretId?: number | bigint;
    session?: Web2Session;
    blackboxUrl?: string;
    fetch?: typeof fetch;
  }): Promise<TransmissionListResult>;

  /** List consent transmissions waiting on the stored session. */
  listConsentTransmissions(params?: {
    session?: Web2Session;
    blackboxUrl?: string;
    fetch?: typeof fetch;
  }): Promise<TransmissionListResult>;

  /** List transmissions that name the stored session as recipient. */
  listIncomingTransmissions(params?: {
    session?: Web2Session;
    blackboxUrl?: string;
    fetch?: typeof fetch;
  }): Promise<TransmissionListResult>;

  /** Read protocol enablement, limits, and usage for the stored session. */
  getTransmissionUsage(params?: {
    session?: Web2Session;
    blackboxUrl?: string;
    fetch?: typeof fetch;
  }): Promise<TransmissionUsage>;
```

Inside `createClient`, after `requestPermit`, add:

```typescript
    async setupTransmission(params) {
      const request: SetupTransmissionParams = {
        ...params,
        session: requireSession(params.session),
        blackboxUrl: resolveBlackboxUrl(params.blackboxUrl),
        fetch: resolveFetch(params.fetch),
      };
      return transmissionModule.setupTransmission(request);
    },

    async cancelTransmission(params) {
      return transmissionModule.cancelTransmission({
        ...params,
        session: requireSession(params.session),
        blackboxUrl: resolveBlackboxUrl(params.blackboxUrl),
        fetch: resolveFetch(params.fetch),
      });
    },

    async approveTransmission(params) {
      return transmissionModule.approveTransmission({
        ...params,
        session: requireSession(params.session),
        blackboxUrl: resolveBlackboxUrl(params.blackboxUrl),
        fetch: resolveFetch(params.fetch),
      });
    },

    async withdrawTransmission(params) {
      return transmissionModule.withdrawTransmission({
        ...params,
        session: requireSession(params.session),
        blackboxUrl: resolveBlackboxUrl(params.blackboxUrl),
        fetch: resolveFetch(params.fetch),
      });
    },

    async listTransmissions(params) {
      return transmissionModule.listTransmissions({
        session: requireSession(params?.session),
        blackboxUrl: resolveBlackboxUrl(params?.blackboxUrl),
        fetch: resolveFetch(params?.fetch),
      });
    },

    async getTransmission(params) {
      return transmissionModule.getTransmission({
        secretId: params.secretId,
        session: requireSession(params.session),
        blackboxUrl: resolveBlackboxUrl(params.blackboxUrl),
        fetch: resolveFetch(params.fetch),
      });
    },

    async listTransmissionHistory(params) {
      return transmissionModule.listTransmissionHistory({
        secretId: params?.secretId,
        session: requireSession(params?.session),
        blackboxUrl: resolveBlackboxUrl(params?.blackboxUrl),
        fetch: resolveFetch(params?.fetch),
      });
    },

    async listConsentTransmissions(params) {
      return transmissionModule.listConsentTransmissions({
        session: requireSession(params?.session),
        blackboxUrl: resolveBlackboxUrl(params?.blackboxUrl),
        fetch: resolveFetch(params?.fetch),
      });
    },

    async listIncomingTransmissions(params) {
      return transmissionModule.listIncomingTransmissions({
        session: requireSession(params?.session),
        blackboxUrl: resolveBlackboxUrl(params?.blackboxUrl),
        fetch: resolveFetch(params?.fetch),
      });
    },

    async getTransmissionUsage(params) {
      return transmissionModule.getTransmissionUsage({
        session: requireSession(params?.session),
        blackboxUrl: resolveBlackboxUrl(params?.blackboxUrl),
        fetch: resolveFetch(params?.fetch),
      });
    },
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/web2-transmission.test.ts`

Expected: PASS, 17 tests.

Also run: `npx tsc -p tsconfig.types.json --noEmit`

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/web2/client.ts tests/web2-transmission.test.ts
git commit -m "$(cat <<'EOF'
feat: expose transmissions on the Web2 client

EOF
)"
```

### Task 5: Public API report

**Files:**
- Modify: `CIFER-sdk/etc/cifer-sdk.api.md` by running API Extractor. Do not hand-edit it.

**Interfaces:**
- Consumes: the public types and functions from Tasks 1–4.
- Produces: an API report that names `setupTransmission`, `cancelTransmission`, `approveTransmission`, `withdrawTransmission`, `listTransmissions`, `getTransmission`, `listTransmissionHistory`, `listConsentTransmissions`, `listIncomingTransmissions`, `getTransmissionUsage`, `SetupTransmissionParams`, and `TransmissionUsage`.

- [ ] **Step 1: Regenerate the report**

Run: `npm run build:types && npm run docs:api-report`

Expected: both commands exit 0. Extractor warnings that already exist for other APIs may still print. A new error about a transmission export fails this step.

- [ ] **Step 2: Confirm the exports landed**

Run: `rg -n "setupTransmission|TransmissionUsage|listConsentTransmissions" etc/cifer-sdk.api.md`

Expected: each name appears at least once.

- [ ] **Step 3: Run the full SDK tests**

Run: `npm test`

Expected: PASS, including `tests/web2-transmission.test.ts`. No test file outside that list changes.

- [ ] **Step 4: Commit**

```bash
git add etc/cifer-sdk.api.md
git commit -m "$(cat <<'EOF'
chore: refresh the SDK API report for transmissions

EOF
)"
```

If the extractor changes nothing else, commit only `etc/cifer-sdk.api.md`. Do not commit `dist/` or `temp/`.
