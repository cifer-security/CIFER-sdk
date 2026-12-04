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
