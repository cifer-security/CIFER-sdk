import { MlKem768 } from 'mlkem';
import { EncryptionError } from '../internal/errors/index.js';
import { bytesToBase64 } from './encoding.js';
import { ML_KEM_768_PUBLIC_KEY_BYTES } from './encrypt.js';

export const ML_KEM_768_PRIVATE_KEY_BYTES = 2400;

export interface MlKem768KeyPair {
  /** Base64. Raw length 1184. */
  publicKey: string;
  /** Base64. Raw length 2400. */
  privateKey: string;
}

export async function generateKeyPair(): Promise<MlKem768KeyPair> {
  const kem = new MlKem768();
  const [publicKey, privateKey] = await kem.generateKeyPair();
  if (publicKey.length !== ML_KEM_768_PUBLIC_KEY_BYTES || privateKey.length !== ML_KEM_768_PRIVATE_KEY_BYTES) {
    throw new EncryptionError(
      `ML-KEM-768 keypair size mismatch: public ${publicKey.length}, private ${privateKey.length}`,
    );
  }
  return {
    publicKey: bytesToBase64(publicKey),
    privateKey: bytesToBase64(privateKey),
  };
}
