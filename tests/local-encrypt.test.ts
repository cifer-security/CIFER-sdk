import { describe, expect, it } from 'vitest';
import { deriveAesKeyAndIv } from '../src/local/derive.js';
import { bytesToBase64, bytesToPrefixedHex, base64ToBytes } from '../src/local/encoding.js';

describe('local encoding and HKDF', () => {
  it('matches the Blackbox HKDF vector for 32 bytes of 0x11', () => {
    const ikm = new Uint8Array(32).fill(0x11);
    const { aesKey, iv } = deriveAesKeyAndIv(ikm);
    expect(bytesToPrefixedHex(aesKey)).toBe(
      '0x4a6e49943df9e345e233929093a0241a251f2a17056108d13b3405de5640045e',
    );
    expect(bytesToPrefixedHex(iv)).toBe('0x6133c008b1ae1b0ae049a593');
  });

  it('round-trips base64 including a zero byte', () => {
    const bytes = new Uint8Array([0, 255, 16]);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });
});
