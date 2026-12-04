[**cifer-sdk API Reference v0.6.1**](../../../../../index.md)

***

[cifer-sdk API Reference](../../../../../index.md) / [blackbox](../../index.md) / blackbox/files

# blackbox/files

## Description

File encryption and decryption via the blackbox API

File operations are asynchronous - they return a job ID that can be
polled for status and downloaded when complete.

## Interfaces

### FileJobResult

Defined in: [blackbox/files.ts:24](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L24)

Result of starting a file encryption/decryption job

#### Properties

##### jobId

> **jobId**: `string`

Defined in: [blackbox/files.ts:26](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L26)

The job ID for polling and download

##### message

> **message**: `string`

Defined in: [blackbox/files.ts:28](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L28)

Success message

***

### FileOperationParams

Defined in: [blackbox/files.ts:34](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L34)

Parameters for file operations

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/files.ts:36](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L36)

Chain ID where the secret exists

##### secretId

> **secretId**: `number` \| `bigint`

Defined in: [blackbox/files.ts:38](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L38)

Secret ID to use

##### file

> **file**: `Blob` \| `File`

Defined in: [blackbox/files.ts:40](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L40)

The file to process

##### signer

> **signer**: [`SignerAdapter`](../../../../../index.md#signeradapter)

Defined in: [blackbox/files.ts:42](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L42)

Signer for authentication

##### readClient

> **readClient**: [`ReadClient`](../../../../../index.md#readclient-1)

Defined in: [blackbox/files.ts:44](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L44)

Read client for fetching block numbers

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/files.ts:46](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L46)

Blackbox URL

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/files.ts:48](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L48)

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

### DecryptExistingFileParams

Defined in: [blackbox/files.ts:271](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L271)

Parameters for decrypting an existing encrypted file

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/files.ts:273](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L273)

Chain ID where the secret exists

##### secretId

> **secretId**: `number` \| `bigint`

Defined in: [blackbox/files.ts:275](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L275)

Secret ID used for the original encryption

##### encryptJobId

> **encryptJobId**: `string`

Defined in: [blackbox/files.ts:277](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L277)

Job ID of the completed encrypt job

##### signer

> **signer**: [`SignerAdapter`](../../../../../index.md#signeradapter)

Defined in: [blackbox/files.ts:279](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L279)

Signer for authentication (must be owner or delegate)

##### readClient

> **readClient**: [`ReadClient`](../../../../../index.md#readclient-1)

Defined in: [blackbox/files.ts:281](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L281)

Read client for fetching block numbers

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/files.ts:283](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L283)

Blackbox URL

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/files.ts:285](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L285)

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

### encryptFile()

> **encryptFile**(`params`): `Promise`\<[`FileJobResult`](#filejobresult)\>

Defined in: [blackbox/files.ts:88](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L88)

Encrypt a file using the blackbox API

This is an asynchronous operation. The function returns a job ID
that can be used to poll for status and download the encrypted file
when complete.

The encrypted file is a .cifer ZIP containing encrypted chunks and metadata.

#### Parameters

##### params

[`FileOperationParams`](#fileoperationparams)

File encryption parameters

#### Returns

`Promise`\<[`FileJobResult`](#filejobresult)\>

Job ID for polling and download

#### Example

```typescript
// Start encryption job
const job = await encryptFile({
  chainId: 752025,
  secretId: 123n,
  file: myFile,
  signer,
  readClient,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

console.log('Job ID:', job.jobId);

// Poll for completion
let status = await getStatus(job.jobId, blackboxUrl);
while (status.status !== 'completed') {
  await sleep(2000);
  status = await getStatus(job.jobId, blackboxUrl);
}

// Download encrypted file (no auth required for encrypt jobs)
const encryptedBlob = await download(job.jobId, { blackboxUrl });
```

***

### decryptFile()

> **decryptFile**(`params`): `Promise`\<[`FileJobResult`](#filejobresult)\>

Defined in: [blackbox/files.ts:191](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L191)

Decrypt a file using the blackbox API

This accepts a .cifer file (encrypted ZIP) and starts a decryption job.
The signer must be the secret owner or delegate.

#### Parameters

##### params

[`FileOperationParams`](#fileoperationparams)

File decryption parameters

#### Returns

`Promise`\<[`FileJobResult`](#filejobresult)\>

Job ID for polling and download

#### Example

```typescript
// Upload encrypted file for decryption
const job = await decryptFile({
  chainId: 752025,
  secretId: 123n,
  file: encryptedCiferFile,
  signer,
  readClient,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

// Poll and download (auth required for decrypt jobs)
// ...
```

***

### decryptExistingFile()

> **decryptExistingFile**(`params`): `Promise`\<[`FileJobResult`](#filejobresult)\>

Defined in: [blackbox/files.ts:310](https://github.com/cifer-security/CIFER-sdk/blob/7210c3ee1d2c7cdb09adb3d3abcff6485d9dfc36/src/blackbox/files.ts#L310)

Decrypt an existing encrypted file without re-uploading

This creates a new decrypt job from a previously completed encrypt job.
The encrypted file is already stored on the blackbox server.

#### Parameters

##### params

[`DecryptExistingFileParams`](#decryptexistingfileparams)

Decryption parameters

#### Returns

`Promise`\<[`FileJobResult`](#filejobresult)\>

Job ID for polling and download

#### Example

```typescript
// Decrypt from an existing encrypt job
const job = await decryptExistingFile({
  chainId: 752025,
  secretId: 123n,
  encryptJobId: 'previous-encrypt-job-id',
  signer,
  readClient,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```
