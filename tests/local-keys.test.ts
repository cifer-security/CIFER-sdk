import { describe, expect, it } from 'vitest';
import { base64ToBytes } from '../src/local/encoding.js';
import { ML_KEM_768_PUBLIC_KEY_BYTES } from '../src/local/encrypt.js';
import { generateKeyPair, ML_KEM_768_PRIVATE_KEY_BYTES } from '../src/local/keys.js';

describe('local ML-KEM-768 keypair', () => {
  it('returns a 1184-byte public key and a 2400-byte private key', async () => {
    const keys = await generateKeyPair();
    expect(base64ToBytes(keys.publicKey)).toHaveLength(ML_KEM_768_PUBLIC_KEY_BYTES);
    expect(base64ToBytes(keys.privateKey)).toHaveLength(ML_KEM_768_PRIVATE_KEY_BYTES);
    expect(keys.publicKey).not.toBe(keys.privateKey);
  });

  it('returns a different pair on each call', async () => {
    const first = await generateKeyPair();
    const second = await generateKeyPair();
    expect(first.publicKey).not.toBe(second.publicKey);
    expect(first.privateKey).not.toBe(second.privateKey);
  });
});
