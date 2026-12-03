[**cifer-sdk API Reference v0.6.1**](../../../../../index.md)

***

[cifer-sdk API Reference](../../../../../index.md) / [blackbox](../../index.md) / blackbox/payload

# blackbox/payload

## Description

Payload encryption and decryption via the blackbox API

## Interfaces

### EncryptPayloadResult

Defined in: [blackbox/payload.ts:24](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L24)

Result of encrypting a payload

#### Properties

##### cifer

> **cifer**: `string`

Defined in: [blackbox/payload.ts:26](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L26)

The CIFER envelope (ML-KEM ciphertext + AES-GCM tag)

##### encryptedMessage

> **encryptedMessage**: `string`

Defined in: [blackbox/payload.ts:28](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L28)

The AES-encrypted message

##### chainId

> **chainId**: `number`

Defined in: [blackbox/payload.ts:30](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L30)

Chain ID used

##### secretId

> **secretId**: `bigint`

Defined in: [blackbox/payload.ts:32](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L32)

Secret ID used

##### outputFormat

> **outputFormat**: [`OutputFormat`](../../../../../index.md#outputformat)

Defined in: [blackbox/payload.ts:34](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L34)

Output format used

***

### DecryptPayloadResult

Defined in: [blackbox/payload.ts:40](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L40)

Result of decrypting a payload

#### Properties

##### decryptedMessage

> **decryptedMessage**: `string`

Defined in: [blackbox/payload.ts:42](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L42)

The decrypted plaintext message

***

### EncryptPayloadParams

Defined in: [blackbox/payload.ts:48](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L48)

Parameters for encrypting a payload

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/payload.ts:50](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L50)

Chain ID where the secret exists

##### secretId

> **secretId**: `number` \| `bigint`

Defined in: [blackbox/payload.ts:52](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L52)

Secret ID to use for encryption

##### plaintext

> **plaintext**: `string`

Defined in: [blackbox/payload.ts:54](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L54)

The plaintext to encrypt

##### signer

> **signer**: [`SignerAdapter`](../../../../../index.md#signeradapter)

Defined in: [blackbox/payload.ts:56](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L56)

Signer for authentication

##### readClient

> **readClient**: [`ReadClient`](../../../../../index.md#readclient-1)

Defined in: [blackbox/payload.ts:58](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L58)

Read client for fetching block numbers

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/payload.ts:60](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L60)

Blackbox URL

##### outputFormat?

> `optional` **outputFormat**: [`OutputFormat`](../../../../../index.md#outputformat)

Defined in: [blackbox/payload.ts:62](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L62)

Output format (default: 'hex')

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/payload.ts:64](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L64)

Custom fetch implementation

[MDN Reference](https://developer.mozilla.org/docs/Web/API/Window/fetch)

###### Parameters

###### input

`URL` | `RequestInfo`

###### init?

`RequestInit`

###### Returns

`Promise`\<`Response`\>

***

### DecryptPayloadParams

Defined in: [blackbox/payload.ts:180](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L180)

Parameters for decrypting a payload

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/payload.ts:182](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L182)

Chain ID where the secret exists

##### secretId

> **secretId**: `number` \| `bigint`

Defined in: [blackbox/payload.ts:184](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L184)

Secret ID used for encryption

##### encryptedMessage

> **encryptedMessage**: `string`

Defined in: [blackbox/payload.ts:186](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L186)

The encrypted message (from encrypt result or on-chain logs)

##### cifer

> **cifer**: `string`

Defined in: [blackbox/payload.ts:188](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L188)

The CIFER envelope (from encrypt result or on-chain logs)

##### signer

> **signer**: [`SignerAdapter`](../../../../../index.md#signeradapter)

Defined in: [blackbox/payload.ts:190](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L190)

Signer for authentication (must be owner or delegate)

##### readClient

> **readClient**: [`ReadClient`](../../../../../index.md#readclient-1)

Defined in: [blackbox/payload.ts:192](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L192)

Read client for fetching block numbers

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/payload.ts:194](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L194)

Blackbox URL

##### inputFormat?

> `optional` **inputFormat**: [`InputFormat`](../../../../../index.md#inputformat)

Defined in: [blackbox/payload.ts:196](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L196)

Input format (default: 'hex')

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/payload.ts:198](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L198)

Custom fetch implementation

[MDN Reference](https://developer.mozilla.org/docs/Web/API/Window/fetch)

###### Parameters

###### input

`URL` | `RequestInfo`

###### init?

`RequestInit`

###### Returns

`Promise`\<`Response`\>

## Functions

### encryptPayload()

> **encryptPayload**(`params`): `Promise`\<[`EncryptPayloadResult`](#encryptpayloadresult)\>

Defined in: [blackbox/payload.ts:91](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L91)

Encrypt a payload using the blackbox API

This encrypts short messages (up to ~16KB) using a secret's public key.
The result can be stored on-chain as an encrypted commitment.

#### Parameters

##### params

[`EncryptPayloadParams`](#encryptpayloadparams)

Encryption parameters

#### Returns

`Promise`\<[`EncryptPayloadResult`](#encryptpayloadresult)\>

Encrypted data (cifer and encryptedMessage)

#### Example

```typescript
const result = await encryptPayload({
  chainId: 752025,
  secretId: 123n,
  plaintext: 'My secret message',
  signer,
  readClient,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

console.log('Cifer:', result.cifer);
console.log('Encrypted message:', result.encryptedMessage);
```

***

### decryptPayload()

> **decryptPayload**(`params`): `Promise`\<[`DecryptPayloadResult`](#decryptpayloadresult)\>

Defined in: [blackbox/payload.ts:228](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/blackbox/payload.ts#L228)

Decrypt a payload using the blackbox API

This decrypts messages that were encrypted with encryptPayload() or
retrieved from on-chain commitment logs.

The signer must be the secret owner or delegate.

#### Parameters

##### params

[`DecryptPayloadParams`](#decryptpayloadparams)

Decryption parameters

#### Returns

`Promise`\<[`DecryptPayloadResult`](#decryptpayloadresult)\>

Decrypted plaintext message

#### Example

```typescript
// Decrypt data retrieved from on-chain logs
const result = await decryptPayload({
  chainId: 752025,
  secretId: 123n,
  encryptedMessage: commitmentData.encryptedMessage,
  cifer: commitmentData.cifer,
  signer,
  readClient,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

console.log('Decrypted:', result.decryptedMessage);
```
