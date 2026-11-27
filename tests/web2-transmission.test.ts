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
});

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
