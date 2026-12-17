const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += ALPHABET[(triple >> 18) & 63];
    out += ALPHABET[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? ALPHABET[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? ALPHABET[triple & 63] : '=';
  }
  return out;
}

export function base64ToBytes(value: string): Uint8Array {
  if (value.length % 4 !== 0) {
    throw new Error('Invalid base64');
  }
  const cleaned = value.replace(/=+$/, '');
  const len = cleaned.length;
  const outLen = (len * 3) >> 2;
  const out = new Uint8Array(outLen);
  let j = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = ALPHABET.indexOf(cleaned[i] ?? '');
    const c1 = ALPHABET.indexOf(cleaned[i + 1] ?? '');
    const c2 = i + 2 < len ? ALPHABET.indexOf(cleaned[i + 2] ?? '') : 0;
    const c3 = i + 3 < len ? ALPHABET.indexOf(cleaned[i + 3] ?? '') : 0;
    if (c0 < 0 || c1 < 0 || (i + 2 < len && c2 < 0) || (i + 3 < len && c3 < 0)) {
      throw new Error('Invalid base64');
    }
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[j++] = (triple >> 16) & 255;
    if (i + 2 < len) out[j++] = (triple >> 8) & 255;
    if (i + 3 < len) out[j++] = triple & 255;
  }
  return out;
}

export function bytesToPrefixedHex(bytes: Uint8Array): string {
  let hex = '0x';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

export function prefixedHexToBytes(value: string): Uint8Array {
  const hex = value.startsWith('0x') || value.startsWith('0X') ? value.slice(2) : value;
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error('Invalid hex');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}
