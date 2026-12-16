---
title: Local Encryption
---

# Local Encryption

`local.generateKeyPair`, `local.encryptPayload`, and `local.decryptPayload` run on the device. They do not take a Blackbox URL, a secret id, or a chain id. They do not fetch or register a key. The caller supplies the public or private key.

`blackbox.payload.encryptPayload` still sends the plaintext to Blackbox. `blackbox.payload.decryptPayload` still asks Blackbox to decrypt. Those functions are separate.

## Keypair

```typescript
import { local } from 'cifer-sdk';

const { publicKey, privateKey } = await local.generateKeyPair();
```

`publicKey` is base64 and decodes to 1184 bytes. `privateKey` is base64 and decodes to 2400 bytes. Keep the private key in the app. This pair is not stored by these functions.

## Payload

```typescript
const encrypted = await local.encryptPayload({
  publicKey,
  plaintext: 'My secret message',
});

const opened = await local.decryptPayload({
  privateKey,
  cifer: encrypted.cifer,
  encryptedMessage: encrypted.encryptedMessage,
});
```

`opened.plaintext` is the original string. The default format is hex: `cifer` and `encryptedMessage` are `0x` plus lowercase hex, and decoded `cifer` is 1104 bytes. Omit `inputFormat` when `encryptPayload` used the default. To store base64, pass `outputFormat: 'base64'` and pass `inputFormat: 'base64'` to `decryptPayload`.

## Wrapping a data key

These helpers encrypt a short string. They do not encrypt a file. The app draws a 32-byte data key, encrypts the file with its own AES-GCM, and wraps that data key here:

```typescript
const dek = crypto.getRandomValues(new Uint8Array(32));
const dekBase64 = Buffer.from(dek).toString('base64');

const wrap = await local.encryptPayload({
  publicKey,
  plaintext: dekBase64,
  outputFormat: 'base64',
});

const opened = await local.decryptPayload({
  privateKey,
  cifer: wrap.cifer,
  encryptedMessage: wrap.encryptedMessage,
  inputFormat: 'base64',
});

// opened.plaintext === dekBase64
// The app then AES-GCM-decrypts the file with those 32 bytes.
```

The same `{ cifer, encryptedMessage }` bytes match Blackbox `postQuantumEncrypt`. An app that already has a recipient public key can pass that string in. This module does not load it.
