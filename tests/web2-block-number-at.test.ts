import { describe, it, expect, vi, afterEach } from 'vitest';
import { ConfigError, Web2AuthError } from '../src/internal/errors/index.js';

const HEAD_NUMBER = 10_000_000;
const HEAD_TIMESTAMP = 1_700_000_000;
const SERVER_TIME = HEAD_TIMESTAMP * 1000;
const BLACKBOX = 'http://blackbox.example';

function rpcResult(result: unknown) {
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({ jsonrpc: '2.0', id: 1, result }),
  };
}

function healthzBody(overrides?: {
  isWsLive?: boolean;
  lastKnownBlockNumber?: number;
  serverTime?: number;
  rpcUrl?: string;
  omitBase?: boolean;
}) {
  const chainStatus = overrides?.omitBase
    ? {}
    : {
        '8453': {
          lastReconciledBlock: HEAD_NUMBER - 10,
          lastKnownBlockNumber: overrides?.lastKnownBlockNumber ?? HEAD_NUMBER,
          lastSubscriptionUpdateAgoMS: 500,
          isWsLive: overrides?.isWsLive ?? true,
        },
      };
  return {
    status: 'ok',
    serverTime: overrides?.serverTime ?? SERVER_TIME,
    enclaveWalletAddress: '0x1111111111111111111111111111111111111111',
    supportedChains: [8453],
    configurations: {
      chains: [
        {
          chainId: 8453,
          rpcUrl: overrides?.rpcUrl ?? 'https://base-from-healthz.example/rpc',
          secretsControllerAddress: '0x2222222222222222222222222222222222222222',
        },
      ],
    },
    chainStatus,
  };
}

function mockTransport(options?: {
  healthz?: unknown;
  chainId?: string;
  blockNumber?: number;
  rpcThrows?: boolean;
}) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if ((init?.method ?? 'GET') === 'GET') {
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => options?.healthz ?? healthzBody(),
      };
    }
    if (options?.rpcThrows) {
      throw new Error('network down');
    }
    const body = JSON.parse(String(init?.body)) as { method: string };
    if (body.method === 'eth_chainId') {
      return rpcResult(options?.chainId ?? '0x2105');
    }
    if (body.method === 'eth_blockNumber') {
      const number = options?.blockNumber ?? HEAD_NUMBER + 20;
      return rpcResult(`0x${number.toString(16)}`);
    }
    throw new Error(`unexpected method ${body.method} for ${url}`);
  });
}

function rpcCalls(fetchFn: ReturnType<typeof vi.fn>) {
  return fetchFn.mock.calls
    .filter((call) => (call[1] as RequestInit | undefined)?.method === 'POST')
    .map((call) => ({
      url: call[0] as string,
      body: JSON.parse(String((call[1] as RequestInit).body)) as { method: string },
    }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('blockNumberAt', () => {
  it('uses the live Base head and serverTime from healthz', async () => {
    const fetchFn = mockTransport();
    const { blockNumberAt } = await import('../src/web2/transmission.js');

    const blockNumber = await blockNumberAt({
      unixTimestamp: HEAD_TIMESTAMP + 100,
      blackboxUrl: `${BLACKBOX}/`,
      rpcUrl: 'https://user-should-not-be-called.example/rpc',
      fetch: fetchFn as unknown as typeof fetch,
    });

    expect(blockNumber).toBe(HEAD_NUMBER + 50);
    expect(fetchFn).toHaveBeenCalledOnce();
    expect(fetchFn.mock.calls[0]?.[0]).toBe(`${BLACKBOX}/healthz`);
    expect(rpcCalls(fetchFn)).toEqual([]);
  });

  it('rounds up so the block is at or after the requested time', async () => {
    const fetchFn = mockTransport();
    const { blockNumberAt } = await import('../src/web2/transmission.js');

    const blockNumber = await blockNumberAt({
      unixTimestamp: HEAD_TIMESTAMP + 101,
      blackboxUrl: BLACKBOX,
      fetch: fetchFn as unknown as typeof fetch,
    });

    expect(blockNumber).toBe(HEAD_NUMBER + 51);
  });

  it('uses one block for a time inside the next block interval', async () => {
    const fetchFn = mockTransport();
    const { blockNumberAt } = await import('../src/web2/transmission.js');

    const blockNumber = await blockNumberAt({
      unixTimestamp: HEAD_TIMESTAMP + 1,
      blackboxUrl: BLACKBOX,
      fetch: fetchFn as unknown as typeof fetch,
    });

    expect(blockNumber).toBe(HEAD_NUMBER + 1);
  });

  it('accepts a custom block time', async () => {
    const fetchFn = mockTransport();
    const { blockNumberAt } = await import('../src/web2/transmission.js');

    const blockNumber = await blockNumberAt({
      unixTimestamp: HEAD_TIMESTAMP + 9,
      blackboxUrl: BLACKBOX,
      blockTimeSeconds: 3,
      fetch: fetchFn as unknown as typeof fetch,
    });

    expect(blockNumber).toBe(HEAD_NUMBER + 3);
  });

  it('rejects a time that is not after the blackbox clock', async () => {
    const { blockNumberAt } = await import('../src/web2/transmission.js');

    await expect(
      blockNumberAt({
        unixTimestamp: HEAD_TIMESTAMP,
        blackboxUrl: BLACKBOX,
        fetch: mockTransport() as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(Web2AuthError);

    await expect(
      blockNumberAt({
        unixTimestamp: HEAD_TIMESTAMP - 10,
        blackboxUrl: BLACKBOX,
        fetch: mockTransport() as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(Web2AuthError);
  });

  it('rejects milliseconds and non-integers', async () => {
    const { blockNumberAt } = await import('../src/web2/transmission.js');
    const fetchFn = mockTransport() as unknown as typeof fetch;

    await expect(
      blockNumberAt({
        unixTimestamp: (HEAD_TIMESTAMP + 100) * 1000,
        blackboxUrl: BLACKBOX,
        fetch: fetchFn,
      }),
    ).rejects.toThrow(/seconds/);

    await expect(
      blockNumberAt({
        unixTimestamp: HEAD_TIMESTAMP + 100.5,
        blackboxUrl: BLACKBOX,
        fetch: fetchFn,
      }),
    ).rejects.toBeInstanceOf(Web2AuthError);
  });

  it('falls back to the caller RPC when the Base websocket is down and checks the chain id', async () => {
    const fetchFn = mockTransport({
      healthz: healthzBody({ isWsLive: false, lastKnownBlockNumber: 1 }),
      blockNumber: HEAD_NUMBER + 20,
    });
    const { blockNumberAt } = await import('../src/web2/transmission.js');

    const blockNumber = await blockNumberAt({
      unixTimestamp: HEAD_TIMESTAMP + 100,
      blackboxUrl: BLACKBOX,
      rpcUrl: 'https://user-base.example/rpc',
      fetch: fetchFn as unknown as typeof fetch,
    });

    expect(blockNumber).toBe(HEAD_NUMBER + 20 + 50);
    const calls = rpcCalls(fetchFn);
    expect(calls.map((call) => call.url)).toEqual([
      'https://user-base.example/rpc',
      'https://user-base.example/rpc',
    ]);
    expect(calls.map((call) => call.body.method)).toEqual(['eth_chainId', 'eth_blockNumber']);
  });

  it('uses the Base RPC from healthz when the caller does not pass one', async () => {
    const fetchFn = mockTransport({
      healthz: healthzBody({ isWsLive: false, lastKnownBlockNumber: 1 }),
      blockNumber: HEAD_NUMBER,
    });
    const { blockNumberAt } = await import('../src/web2/transmission.js');

    const blockNumber = await blockNumberAt({
      unixTimestamp: HEAD_TIMESTAMP + 4,
      blackboxUrl: BLACKBOX,
      fetch: fetchFn as unknown as typeof fetch,
    });

    expect(blockNumber).toBe(HEAD_NUMBER + 2);
    expect(rpcCalls(fetchFn).map((call) => call.url)).toEqual([
      'https://base-from-healthz.example/rpc',
      'https://base-from-healthz.example/rpc',
    ]);
  });

  it('rejects a caller RPC that is not Base mainnet', async () => {
    const fetchFn = mockTransport({
      healthz: healthzBody({ isWsLive: false }),
      chainId: '0x1',
    });
    const { blockNumberAt } = await import('../src/web2/transmission.js');

    await expect(
      blockNumberAt({
        unixTimestamp: HEAD_TIMESTAMP + 100,
        blackboxUrl: BLACKBOX,
        rpcUrl: 'https://other.example/rpc',
        fetch: fetchFn as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/8453/);
    expect(rpcCalls(fetchFn).map((call) => call.body.method)).toEqual(['eth_chainId']);
  });

  it('wraps an RPC failure as ConfigError', async () => {
    const fetchFn = mockTransport({
      healthz: healthzBody({ isWsLive: false }),
      rpcThrows: true,
    });
    const { blockNumberAt } = await import('../src/web2/transmission.js');

    await expect(
      blockNumberAt({
        unixTimestamp: HEAD_TIMESTAMP + 100,
        blackboxUrl: BLACKBOX,
        rpcUrl: 'https://base.example/rpc',
        fetch: fetchFn as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(ConfigError);
  });
});
