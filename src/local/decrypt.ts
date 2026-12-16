import { gcm } from '@noble/ciphers/aes';
import { MlKem768 } from 'mlkem';
import type { InputFormat } from '../types/common.js';
import { DecryptionError } from '../internal/errors/index.js';
import { AUTH_TAG_BYTES, CIFER_BYTES, KEM_CIPHERTEXT_BYTES } from './encrypt.js';
import { deriveAesKeyAndIv } from './derive.js';
import { base64ToBytes, prefixedHexToBytes } from './encoding.js';
import { ML_KEM_768_PRIVATE_KEY_BYTES } from './keys.js';

export interface LocalDecryptPayloadParams {
  /** Base64 ML-KEM-768 private key. Raw length 2400. */
  privateKey: string;
  cifer: string;
  encryptedMessage: string;
  /** Default 'hex', matching encryptPayload outputFormat default. */
  inputFormat?: InputFormat;
}

export interface LocalDecryptPayloadResult {
  plaintext: string;
}

function decodeField(value: string, inputFormat: InputFormat): Uint8Array {
  try {
    return inputFormat === 'base64' ? base64ToBytes(value) : prefixedHexToBytes(value);
  } catch (err) {
    throw new DecryptionError('Ciphertext is not valid ' + inputFormat, err instanceof Error ? err : undefined);
  }
}

function decodePrivateKey(privateKey: string): Uint8Array {
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(privateKey);
  } catch (err) {
    throw new DecryptionError('Private key is not valid base64', err instanceof Error ? err : undefined);
  }
  if (bytes.length !== ML_KEM_768_PRIVATE_KEY_BYTES) {
    throw new DecryptionError(`Private key must be ${ML_KEM_768_PRIVATE_KEY_BYTES} bytes, got ${bytes.length}`);
  }
  return bytes;
}

export async function decryptBuffer(privateKey: string, cifer: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array> {
  if (cifer.length !== CIFER_BYTES) {
    throw new DecryptionError(`Invalid CIFER: expected ${CIFER_BYTES} bytes, got ${cifer.length} bytes`);
  }
  const kemCiphertext = cifer.subarray(0, KEM_CIPHERTEXT_BYTES);
  const authTag = cifer.subarray(KEM_CIPHERTEXT_BYTES);
  const secretKey = decodePrivateKey(privateKey);
  const kem = new MlKem768();
  let sharedSecret: Uint8Array;
  try {
    sharedSecret = await kem.decap(kemCiphertext, secretKey);
  } catch (err) {
    throw new DecryptionError('Decryption failed', err instanceof Error ? err : undefined);
  }
  const { aesKey, iv } = deriveAesKeyAndIv(sharedSecret);
  const sealed = new Uint8Array(ciphertext.length + AUTH_TAG_BYTES);
  sealed.set(ciphertext, 0);
  sealed.set(authTag, ciphertext.length);
  try {
    return gcm(aesKey, iv).decrypt(sealed);
  } catch (err) {
    throw new DecryptionError('Decryption failed', err instanceof Error ? err : undefined);
  }
}

export async function decryptPayload(params: LocalDecryptPayloadParams): Promise<LocalDecryptPayloadResult> {
  const inputFormat = params.inputFormat ?? 'hex';
  if (inputFormat !== 'hex' && inputFormat !== 'base64') {
    throw new DecryptionError('inputFormat must be "hex" or "base64"');
  }
  const cifer = decodeField(params.cifer, inputFormat);
  const ciphertext = decodeField(params.encryptedMessage, inputFormat);
  const plain = await decryptBuffer(params.privateKey, cifer, ciphertext);
  return { plaintext: new TextDecoder().decode(plain) };
}
