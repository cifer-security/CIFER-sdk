[**cifer-sdk API Reference v0.6.1**](../../../../../index.md)

***

[cifer-sdk API Reference](../../../../../index.md) / [blackbox](../../index.md) / blackbox/publicKey

# blackbox/publicKey

## Description

Fetch ML-KEM public keys from the blackbox local store

## Interfaces

### GetSecretPublicKeyParams

Defined in: [blackbox/publicKey.ts:17](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L17)

Parameters for fetching a secret's public key

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/publicKey.ts:19](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L19)

Chain ID where the secret exists

##### secretId

> **secretId**: `number` \| `bigint`

Defined in: [blackbox/publicKey.ts:21](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L21)

Secret ID to fetch

##### signer

> **signer**: [`SignerAdapter`](../../../../../index.md#signeradapter)

Defined in: [blackbox/publicKey.ts:23](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L23)

Signer for authentication

##### readClient

> **readClient**: [`ReadClient`](../../../../../index.md#readclient-1)

Defined in: [blackbox/publicKey.ts:25](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L25)

Read client for fetching block numbers

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/publicKey.ts:27](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L27)

Blackbox URL

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/publicKey.ts:29](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L29)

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

### FetchSecretPublicKeyParams

Defined in: [blackbox/publicKey.ts:35](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L35)

Parameters for unsigned public key fetch

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/publicKey.ts:37](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L37)

Chain ID where the secret exists (`-1` for Web2)

##### secretId

> **secretId**: `number` \| `bigint`

Defined in: [blackbox/publicKey.ts:39](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L39)

Secret ID to fetch

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/publicKey.ts:41](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L41)

Blackbox URL

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/publicKey.ts:43](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L43)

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

### GetSecretPublicKeyResult

Defined in: [blackbox/publicKey.ts:49](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L49)

Result of fetching a secret's public key

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/publicKey.ts:51](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L51)

Chain ID

##### secretId

> **secretId**: `number`

Defined in: [blackbox/publicKey.ts:53](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L53)

Secret ID

##### publicKey

> **publicKey**: `string`

Defined in: [blackbox/publicKey.ts:55](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L55)

Base64 ML-KEM-768 public key

## Functions

### fetchSecretPublicKey()

> **fetchSecretPublicKey**(`params`): `Promise`\<[`GetSecretPublicKeyResult`](#getsecretpublickeyresult)\>

Defined in: [blackbox/publicKey.ts:66](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L66)

Fetch a secret's ML-KEM public key via unsigned GET.

Preferred over [getSecretPublicKey](#getsecretpublickey).

#### Parameters

##### params

[`FetchSecretPublicKeyParams`](#fetchsecretpublickeyparams)

Request parameters

#### Returns

`Promise`\<[`GetSecretPublicKeyResult`](#getsecretpublickeyresult)\>

Public key and identifiers

***

### ~~getSecretPublicKey()~~

> **getSecretPublicKey**(`params`): `Promise`\<[`GetSecretPublicKeyResult`](#getsecretpublickeyresult)\>

Defined in: [blackbox/publicKey.ts:109](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/publicKey.ts#L109)

Fetch a secret's ML-KEM public key from the blackbox API.

Auth format: `chainId_secretId_signer_blockNumber` (same as file operations).

#### Parameters

##### params

[`GetSecretPublicKeyParams`](#getsecretpublickeyparams)

Request parameters

#### Returns

`Promise`\<[`GetSecretPublicKeyResult`](#getsecretpublickeyresult)\>

Public key and identifiers

#### Deprecated

Use [fetchSecretPublicKey](#fetchsecretpublickey) — signed POST is legacy; prefer unsigned GET.
