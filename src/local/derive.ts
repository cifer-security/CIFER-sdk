import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';

const INFO = new TextEncoder().encode('cifer-aes-gcm-key-iv');

export function deriveAesKeyAndIv(sharedSecret: Uint8Array): { aesKey: Uint8Array; iv: Uint8Array } {
  const out = hkdf(sha256, sharedSecret, new Uint8Array(0), INFO, 44);
  return { aesKey: out.slice(0, 32), iv: out.slice(32, 44) };
}
