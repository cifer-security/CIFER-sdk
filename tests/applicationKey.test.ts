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
