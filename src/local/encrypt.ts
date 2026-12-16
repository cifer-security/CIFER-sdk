import { gcm } from '@noble/ciphers/aes';
import { MlKem768 } from 'mlkem';
import type { OutputFormat } from '../types/common.js';
import { EncryptionError } from '../internal/errors/index.js';
import { deriveAesKeyAndIv } from './derive.js';
import { base64ToBytes, bytesToBase64, bytesToPrefixedHex } from './encoding.js';

export const KEM_CIPHERTEXT_BYTES = 1088;
export const AUTH_TAG_BYTES = 16;
export const CIFER_BYTES = KEM_CIPHERTEXT_BYTES + AUTH_TAG_BYTES;
export const ML_KEM_768_PUBLIC_KEY_BYTES = 1184;

export interface LocalEncryptPayloadParams {
  /** Base64 ML-KEM-768 public key. Raw length 1184. The caller supplies it. */
  publicKey: string;
  /** UTF-8 string. A DEK wrap passes base64(DEK), not raw bytes. */
  plaintext: string;
  /** Default 'hex'. Use 'base64' when wrapping a data key. */
  outputFormat?: OutputFormat;
}

export interface LocalEncryptPayloadResult {
  cifer: string;
  encryptedMessage: string;
  outputFormat: OutputFormat;
}

function encodeField(bytes: Uint8Array, outputFormat: OutputFormat): string {
  return outputFormat === 'base64' ? bytesToBase64(bytes) : bytesToPrefixedHex(bytes);
}

export async function encryptUtf8(publicKey: string, plaintext: string): Promise<{ cifer: Uint8Array; ciphertext: Uint8Array }> {
  let recipientPublicKey: Uint8Array;
  try {
    recipientPublicKey = base64ToBytes(publicKey);
  } catch (err) {
    throw new EncryptionError('Public key is not valid base64', err instanceof Error ? err : undefined);
  }
  if (recipientPublicKey.length !== ML_KEM_768_PUBLIC_KEY_BYTES) {
    throw new EncryptionError(`Public key must be ${ML_KEM_768_PUBLIC_KEY_BYTES} bytes, got ${recipientPublicKey.length}`);
  }

  const kem = new MlKem768();
  let kemCiphertext: Uint8Array;
  let sharedSecret: Uint8Array;
  try {
    [kemCiphertext, sharedSecret] = await kem.encap(recipientPublicKey);
  } catch (err) {
    throw new EncryptionError('Encryption failed', err instanceof Error ? err : undefined);
  }
  const { aesKey, iv } = deriveAesKeyAndIv(sharedSecret);
  const sealed = gcm(aesKey, iv).encrypt(new TextEncoder().encode(plaintext));
  const tagOffset = sealed.length - AUTH_TAG_BYTES;
  const cifer = new Uint8Array(CIFER_BYTES);
  cifer.set(kemCiphertext, 0);
  cifer.set(sealed.subarray(tagOffset), KEM_CIPHERTEXT_BYTES);
  return { cifer, ciphertext: sealed.subarray(0, tagOffset) };
}

export async function encryptPayload(params: LocalEncryptPayloadParams): Promise<LocalEncryptPayloadResult> {
  const outputFormat = params.outputFormat ?? 'hex';
  if (outputFormat !== 'hex' && outputFormat !== 'base64') {
    throw new EncryptionError('outputFormat must be "hex" or "base64"');
  }
  const { cifer, ciphertext } = await encryptUtf8(params.publicKey, params.plaintext);
  return {
    cifer: encodeField(cifer, outputFormat),
    encryptedMessage: encodeField(ciphertext, outputFormat),
    outputFormat,
  };
}
