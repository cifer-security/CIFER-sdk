import { describe, expect, it } from 'vitest';
import { decryptPayload } from '../src/local/decrypt.js';
import { encryptPayload } from '../src/local/encrypt.js';
import { generateKeyPair } from '../src/local/keys.js';
import { DecryptionError } from '../src/internal/errors/index.js';

describe('local payload decrypt', () => {
  it('round-trips the default hex output', async () => {
    const { publicKey, privateKey } = await generateKeyPair();
    const plaintext = 'hello_with_underscore_🔒';
    const encrypted = await encryptPayload({ publicKey, plaintext });
    const opened = await decryptPayload({
      privateKey,
      cifer: encrypted.cifer,
      encryptedMessage: encrypted.encryptedMessage,
    });
    expect(opened.plaintext).toBe(plaintext);
  });

  it('round-trips base64 output, including an empty string', async () => {
    const { publicKey, privateKey } = await generateKeyPair();
    const dek = Buffer.alloc(32, 0x42).toString('base64');
    const encrypted = await encryptPayload({ publicKey, plaintext: dek, outputFormat: 'base64' });
    await expect(
      decryptPayload({
        privateKey,
        cifer: encrypted.cifer,
        encryptedMessage: encrypted.encryptedMessage,
        inputFormat: 'base64',
      }),
    ).resolves.toEqual({ plaintext: dek });

    const empty = await encryptPayload({ publicKey, plaintext: '', outputFormat: 'base64' });
    await expect(
      decryptPayload({
        privateKey,
        cifer: empty.cifer,
        encryptedMessage: empty.encryptedMessage,
        inputFormat: 'base64',
      }),
    ).resolves.toEqual({ plaintext: '' });
  });

  it('rejects a different private key and a short private key', async () => {
    const alice = await generateKeyPair();
    const bob = await generateKeyPair();
    const encrypted = await encryptPayload({ publicKey: alice.publicKey, plaintext: 'secret' });
    await expect(
      decryptPayload({ privateKey: bob.privateKey, cifer: encrypted.cifer, encryptedMessage: encrypted.encryptedMessage }),
    ).rejects.toBeInstanceOf(DecryptionError);
    await expect(
      decryptPayload({
        privateKey: Buffer.from([1, 2, 3]).toString('base64'),
        cifer: encrypted.cifer,
        encryptedMessage: encrypted.encryptedMessage,
      }),
    ).rejects.toBeInstanceOf(DecryptionError);
  });
});
