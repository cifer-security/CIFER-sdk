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
    const deleteBody = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(deleteBody).not.toHaveProperty('mlkemPublicKey');
  });
});
