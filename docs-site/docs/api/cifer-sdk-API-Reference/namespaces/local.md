[**cifer-sdk API Reference v0.6.5**](../../index.md)

***

[cifer-sdk API Reference](../../index.md) / local

# local

On-device ML-KEM-768 helpers.

## Remarks

`generateKeyPair`, `encryptPayload`, and `decryptPayload` run on the caller.
They do not take `blackboxUrl`, `secretId`, or `chainId`, and they do not
fetch or register a key. The caller supplies the public or private key.
File bytes stay in the app. Pass `base64(dek)` as `plaintext` to wrap a
data key.

## Interfaces

### LocalDecryptPayloadParams

Defined in: [local/decrypt.ts:10](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/decrypt.ts#L10)

#### Properties

##### privateKey

> **privateKey**: `string`

Defined in: [local/decrypt.ts:12](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/decrypt.ts#L12)

Base64 ML-KEM-768 private key. Raw length 2400.

##### cifer

> **cifer**: `string`

Defined in: [local/decrypt.ts:13](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/decrypt.ts#L13)

##### encryptedMessage

> **encryptedMessage**: `string`

Defined in: [local/decrypt.ts:14](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/decrypt.ts#L14)

##### inputFormat?

> `optional` **inputFormat**: [`InputFormat`](../../index.md#inputformat)

Defined in: [local/decrypt.ts:16](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/decrypt.ts#L16)

Default 'hex', matching encryptPayload outputFormat default.

***

### LocalDecryptPayloadResult

Defined in: [local/decrypt.ts:19](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/decrypt.ts#L19)

#### Properties

##### plaintext

> **plaintext**: `string`

Defined in: [local/decrypt.ts:20](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/decrypt.ts#L20)

***

### LocalEncryptPayloadParams

Defined in: [local/encrypt.ts:13](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/encrypt.ts#L13)

#### Properties

##### publicKey

> **publicKey**: `string`

Defined in: [local/encrypt.ts:15](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/encrypt.ts#L15)

Base64 ML-KEM-768 public key. Raw length 1184. The caller supplies it.

##### plaintext

> **plaintext**: `string`

Defined in: [local/encrypt.ts:17](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/encrypt.ts#L17)

UTF-8 string. A DEK wrap passes base64(DEK), not raw bytes.

##### outputFormat?

> `optional` **outputFormat**: [`OutputFormat`](../../index.md#outputformat)

Defined in: [local/encrypt.ts:19](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/encrypt.ts#L19)

Default 'hex'. Use 'base64' when wrapping a data key.

***

### LocalEncryptPayloadResult

Defined in: [local/encrypt.ts:22](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/encrypt.ts#L22)

#### Properties

##### cifer

> **cifer**: `string`

Defined in: [local/encrypt.ts:23](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/encrypt.ts#L23)

##### encryptedMessage

> **encryptedMessage**: `string`

Defined in: [local/encrypt.ts:24](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/encrypt.ts#L24)

##### outputFormat

> **outputFormat**: [`OutputFormat`](../../index.md#outputformat)

Defined in: [local/encrypt.ts:25](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/encrypt.ts#L25)

***

### MlKem768KeyPair

Defined in: [local/keys.ts:8](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/keys.ts#L8)

#### Properties

##### publicKey

> **publicKey**: `string`

Defined in: [local/keys.ts:10](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/keys.ts#L10)

Base64. Raw length 1184.

##### privateKey

> **privateKey**: `string`

Defined in: [local/keys.ts:12](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/keys.ts#L12)

Base64. Raw length 2400.

## Functions

### decryptPayload()

> **decryptPayload**(`params`): `Promise`\<[`LocalDecryptPayloadResult`](#localdecryptpayloadresult)\>

Defined in: [local/decrypt.ts:69](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/decrypt.ts#L69)

#### Parameters

##### params

[`LocalDecryptPayloadParams`](#localdecryptpayloadparams)

#### Returns

`Promise`\<[`LocalDecryptPayloadResult`](#localdecryptpayloadresult)\>

***

### encryptPayload()

> **encryptPayload**(`params`): `Promise`\<[`LocalEncryptPayloadResult`](#localencryptpayloadresult)\>

Defined in: [local/encrypt.ts:60](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/encrypt.ts#L60)

#### Parameters

##### params

[`LocalEncryptPayloadParams`](#localencryptpayloadparams)

#### Returns

`Promise`\<[`LocalEncryptPayloadResult`](#localencryptpayloadresult)\>

***

### generateKeyPair()

> **generateKeyPair**(): `Promise`\<[`MlKem768KeyPair`](#mlkem768keypair)\>

Defined in: [local/keys.ts:15](https://github.com/cifer-security/CIFER-sdk/blob/3c22daeb31cd44403fdf94e8e3a72c318b7a2bd2/src/local/keys.ts#L15)

#### Returns

`Promise`\<[`MlKem768KeyPair`](#mlkem768keypair)\>
