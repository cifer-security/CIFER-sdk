/**
 * @module web2/base-block
 * @description Estimate the Base block for a unix time, for transmission setup.
 */

import { PRIMARY_CHAIN_ID } from '../types/common.js';
import { withApplicationKey } from '../internal/applicationKey.js';
import { ConfigError, DiscoveryError, Web2AuthError } from '../internal/errors/index.js';

/**
 * Base produces a block every 2 seconds.
 */
export const BASE_BLOCK_TIME_SECONDS = 2;

/**
 * Unix seconds at or above this value are treated as milliseconds.
 * 10_000_000_000 seconds is year 2286.
 */
const MILLISECOND_TIMESTAMP = 10_000_000_000;

/**
 * Inputs for `blockNumberAt`.
 */
export interface BlockNumberAtParams {
  /**
   * Unix time in seconds.
   *
   * Pass seconds, not `Date.now()` milliseconds.
   */
  unixTimestamp: number;
  /**
   * Blackbox URL. The helper reads `serverTime` and Base chain status from `GET /healthz`.
   */
  blackboxUrl: string;
  /**
   * JSON-RPC URL used only when Base `chainStatus` reports `isWsLive: false`.
   *
   * When omitted, the helper uses the Base `rpcUrl` published on `/healthz`.
   * A caller-supplied URL is checked with `eth_chainId` and must be Base mainnet (8453).
   */
  rpcUrl?: string;
  /**
   * Seconds between blocks.
   *
   * @defaultValue 2
   */
  blockTimeSeconds?: number;
  /** Custom fetch implementation. */
  fetch?: typeof fetch;
}

interface JsonRpcResponse<T> {
  result?: T;
  error?: { code: number; message: string };
}

interface HealthzChainStatus {
  lastKnownBlockNumber?: number;
  isWsLive?: boolean;
}

interface HealthzBody {
  serverTime?: number;
  configurations?: {
    chains?: Array<{ chainId?: number; rpcUrl?: string }>;
  };
  chainStatus?: Record<string, HealthzChainStatus>;
}

/**
 * Estimate the Base block number for a unix time.
 *
 * Reads Blackbox `GET /healthz`. While Base (chain id 8453) reports `isWsLive`,
 * the current block is `chainStatus["8453"].lastKnownBlockNumber` and the clock
 * is `serverTime`. The helper steps forward by `BASE_BLOCK_TIME_SECONDS` and
 * returns the first block whose estimated time is at or after `unixTimestamp`.
 *
 * When `isWsLive` is false, it reads the block number from JSON-RPC instead.
 * The clock stays `serverTime`. A caller-supplied `rpcUrl` is used only in that
 * fallback, and only after `eth_chainId` confirms Base mainnet.
 *
 * @param params - Unix time in seconds and a Blackbox URL.
 * @returns A block number strictly after the current Base head.
 *
 * @example
 * ```typescript
 * const blockNumber = await web2.transmission.blockNumberAt({
 *   unixTimestamp: Math.floor(Date.now() / 1000) + 3600,
 *   blackboxUrl: 'https://blackbox.example',
 * });
 * ```
 */
export async function blockNumberAt(params: BlockNumberAtParams): Promise<number> {
  assertUnixSeconds(params.unixTimestamp);
  const blockTimeSeconds = params.blockTimeSeconds ?? BASE_BLOCK_TIME_SECONDS;
  if (!Number.isSafeInteger(blockTimeSeconds) || blockTimeSeconds < 1) {
    throw new Web2AuthError('blockTimeSeconds must be a positive integer');
  }
  if (!params.blackboxUrl?.trim()) {
    throw new ConfigError('blackboxUrl is required');
  }

  const fetchFn = withApplicationKey(params.fetch ?? globalThis.fetch.bind(globalThis));
  const healthz = await fetchHealthz(fetchFn, params.blackboxUrl);
  const nowSeconds = serverTimeSeconds(healthz.serverTime);
  const status = healthz.chainStatus?.[String(PRIMARY_CHAIN_ID)];

  const headBlockNumber =
    status?.isWsLive === true
      ? liveBlockNumber(status.lastKnownBlockNumber)
      : await fallbackBlockNumber(fetchFn, params.rpcUrl, healthzRpcUrl(healthz));

  return estimateBlockNumber(headBlockNumber, nowSeconds, params.unixTimestamp, blockTimeSeconds);
}

function estimateBlockNumber(
  headBlockNumber: number,
  nowSeconds: number,
  unixTimestamp: number,
  blockTimeSeconds: number,
): number {
  const deltaSeconds = unixTimestamp - nowSeconds;
  if (deltaSeconds <= 0) {
    throw new Web2AuthError(
      `unixTimestamp must be after the current Base time (${nowSeconds}, head block ${headBlockNumber})`,
    );
  }
  const blocksAhead = Math.ceil(deltaSeconds / blockTimeSeconds);
  const blockNumber = headBlockNumber + blocksAhead;
  if (!Number.isSafeInteger(blockNumber)) {
    throw new Web2AuthError('calculated block number is not a safe integer');
  }
  return blockNumber;
}

function liveBlockNumber(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new ConfigError('healthz chainStatus for Base is missing lastKnownBlockNumber');
  }
  return value;
}

function serverTimeSeconds(serverTime: number | undefined): number {
  if (
    typeof serverTime !== 'number' ||
    !Number.isSafeInteger(serverTime) ||
    serverTime < MILLISECOND_TIMESTAMP
  ) {
    throw new ConfigError('healthz serverTime must be a unix time in milliseconds');
  }
  return Math.floor(serverTime / 1000);
}

function healthzRpcUrl(healthz: HealthzBody): string | undefined {
  const chain = healthz.configurations?.chains?.find((item) => item.chainId === PRIMARY_CHAIN_ID);
  const rpcUrl = chain?.rpcUrl?.trim();
  return rpcUrl || undefined;
}

async function fallbackBlockNumber(
  fetchFn: typeof fetch,
  callerRpcUrl: string | undefined,
  publishedRpcUrl: string | undefined,
): Promise<number> {
  const rpcUrl = callerRpcUrl?.trim() || publishedRpcUrl;
  if (!rpcUrl) {
    throw new ConfigError('rpcUrl is required when Base websocket status is not live');
  }
  const chainIdHex = await rpcCall<string>(fetchFn, rpcUrl, 'eth_chainId', []);
  const chainId = parseHexQuantity(chainIdHex, 'chain id');
  if (chainId !== PRIMARY_CHAIN_ID) {
    throw new ConfigError(`RPC chain id ${chainId} is not Base mainnet (${PRIMARY_CHAIN_ID})`);
  }
  const blockHex = await rpcCall<string>(fetchFn, rpcUrl, 'eth_blockNumber', []);
  return parseHexQuantity(blockHex, 'block number');
}

async function fetchHealthz(fetchFn: typeof fetch, blackboxUrl: string): Promise<HealthzBody> {
  const healthzUrl = `${blackboxUrl.replace(/\/$/, '')}/healthz`;
  let response: Response;
  try {
    response = await fetchFn(healthzUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    throw new DiscoveryError(
      `Failed to connect to blackbox at ${healthzUrl}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      blackboxUrl,
      error instanceof Error ? error : undefined,
    );
  }
  if (!response.ok) {
    throw new DiscoveryError(
      `Discovery failed with status ${response.status}: ${response.statusText}`,
      blackboxUrl,
    );
  }
  try {
    return (await response.json()) as HealthzBody;
  } catch (error) {
    throw new DiscoveryError(
      'Failed to parse discovery response as JSON',
      blackboxUrl,
      error instanceof Error ? error : undefined,
    );
  }
}

function assertUnixSeconds(unixTimestamp: number): void {
  if (typeof unixTimestamp !== 'number' || !Number.isFinite(unixTimestamp)) {
    throw new Web2AuthError('unixTimestamp must be a unix time in seconds');
  }
  if (unixTimestamp >= MILLISECOND_TIMESTAMP) {
    throw new Web2AuthError('unixTimestamp is in milliseconds; pass a unix time in seconds');
  }
  if (!Number.isSafeInteger(unixTimestamp) || unixTimestamp < 0) {
    throw new Web2AuthError('unixTimestamp must be a unix time in seconds');
  }
}

function parseHexQuantity(value: string, label: string): number {
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]+$/.test(value)) {
    throw new ConfigError(`Base RPC returned an invalid ${label}`);
  }
  const parsed = Number.parseInt(value, 16);
  if (!Number.isSafeInteger(parsed)) {
    throw new ConfigError(`Base RPC returned a ${label} that is not a safe integer`);
  }
  return parsed;
}

let requestId = 0;

async function rpcCall<T>(
  fetchFn: typeof fetch,
  rpcUrl: string,
  method: string,
  params: unknown[],
): Promise<T> {
  const id = ++requestId;
  let response: Response;
  try {
    response = await fetchFn(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
  } catch (error) {
    throw new ConfigError(
      `Base RPC request failed: ${error instanceof Error ? error.message : 'Network error'}`,
      error instanceof Error ? error : undefined,
    );
  }

  if (!response.ok) {
    throw new ConfigError(
      `Base RPC request failed with status ${response.status}: ${response.statusText}`,
    );
  }

  let json: JsonRpcResponse<T>;
  try {
    json = (await response.json()) as JsonRpcResponse<T>;
  } catch (error) {
    throw new ConfigError(
      'Failed to parse Base RPC response as JSON',
      error instanceof Error ? error : undefined,
    );
  }

  if (json.error) {
    throw new ConfigError(`Base RPC error: ${json.error.message} (code: ${json.error.code})`);
  }
  if (json.result === undefined) {
    throw new ConfigError('Base RPC response missing result');
  }
  return json.result;
}
