import { createDecipheriv, hkdfSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { MlKem768 } from 'mlkem';
import { EncryptionError } from '../src/internal/errors/index.js';
import { deriveAesKeyAndIv } from '../src/local/derive.js';
import { bytesToBase64, bytesToPrefixedHex, base64ToBytes } from '../src/local/encoding.js';
import { encryptPayload } from '../src/local/encrypt.js';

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

const KEM_CIPHERTEXT_BYTES = 1088;
const CIFER_BYTES = 1104;

async function blackboxDecrypt(
  privateKeyB64: string,
  cifer: string,
  encryptedMessage: string,
  inputFormat: 'hex' | 'base64',
): Promise<string> {
  const decode = (value: string) => {
    if (inputFormat === 'base64') return Buffer.from(value, 'base64');
    const hex = value.startsWith('0x') || value.startsWith('0X') ? value.slice(2) : value;
    return Buffer.from(hex, 'hex');
  };
  const ciferBuf = decode(cifer);
  if (ciferBuf.length !== CIFER_BYTES) throw new Error(`cifer length ${ciferBuf.length}`);
  const kem = new MlKem768();
  const shared = await kem.decap(ciferBuf.subarray(0, KEM_CIPHERTEXT_BYTES), Buffer.from(privateKeyB64, 'base64'));
  const derived = Buffer.from(hkdfSync('sha256', Buffer.from(shared), '', 'cifer-aes-gcm-key-iv', 44));
  const decipher = createDecipheriv('aes-256-gcm', derived.subarray(0, 32), derived.subarray(32, 44));
  decipher.setAuthTag(ciferBuf.subarray(KEM_CIPHERTEXT_BYTES));
  return Buffer.concat([decipher.update(decode(encryptedMessage)), decipher.final()]).toString('utf8');
}

describe('local payload encrypt', () => {
  it('default hex output decrypts with the Blackbox Node algorithm', async () => {
    const kem = new MlKem768();
    const [pk, sk] = await kem.generateKeyPair();
    const publicKey = Buffer.from(pk).toString('base64');
    const privateKey = Buffer.from(sk).toString('base64');
    const plaintext = 'hello_with_underscore_🔒';

    const encrypted = await encryptPayload({ publicKey, plaintext });

    expect(encrypted.outputFormat).toBe('hex');
    expect(encrypted.cifer.startsWith('0x')).toBe(true);
    expect(Buffer.from(encrypted.cifer.slice(2), 'hex')).toHaveLength(CIFER_BYTES);
    expect('blackboxUrl' in encrypted).toBe(false);
    await expect(blackboxDecrypt(privateKey, encrypted.cifer, encrypted.encryptedMessage, 'hex')).resolves.toBe(plaintext);
  });

  it('base64 output decrypts a wrapped base64 DEK', async () => {
    const kem = new MlKem768();
    const [pk, sk] = await kem.generateKeyPair();
    const dek = Buffer.alloc(32, 0x42).toString('base64');
    const encrypted = await encryptPayload({
      publicKey: Buffer.from(pk).toString('base64'),
      plaintext: dek,
      outputFormat: 'base64',
    });
    expect(Buffer.from(encrypted.cifer, 'base64')).toHaveLength(CIFER_BYTES);
    expect(Buffer.from(encrypted.encryptedMessage, 'base64')).toHaveLength(dek.length);
    await expect(
      blackboxDecrypt(Buffer.from(sk).toString('base64'), encrypted.cifer, encrypted.encryptedMessage, 'base64'),
    ).resolves.toBe(dek);
  });

  it('rejects a public key that is not 1184 bytes', async () => {
    await expect(encryptPayload({ publicKey: Buffer.from([1, 2, 3]).toString('base64'), plaintext: 'x' })).rejects.toBeInstanceOf(EncryptionError);
  });

  it('rejects a 1184-byte key that fails encapsulation', async () => {
    const publicKey = Buffer.alloc(1184, 0xff).toString('base64');
    await expect(encryptPayload({ publicKey, plaintext: 'x' })).rejects.toMatchObject({
      name: 'EncryptionError',
      message: 'Encryption failed',
    });
  });
});
