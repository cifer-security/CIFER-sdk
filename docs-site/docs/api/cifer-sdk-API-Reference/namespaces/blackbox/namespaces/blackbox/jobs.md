[**cifer-sdk API Reference v0.6.4**](../../../../../index.md)

***

[cifer-sdk API Reference](../../../../../index.md) / [blackbox](../../index.md) / blackbox/jobs

# blackbox/jobs

## Description

Job management for asynchronous file operations

## Interfaces

### DownloadParams

Defined in: [blackbox/jobs.ts:112](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L112)

Parameters for job download

#### Properties

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/jobs.ts:114](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L114)

Blackbox URL

##### chainId?

> `optional` **chainId**: `number`

Defined in: [blackbox/jobs.ts:116](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L116)

Chain ID (required for decrypt jobs)

##### secretId?

> `optional` **secretId**: `number` \| `bigint`

Defined in: [blackbox/jobs.ts:118](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L118)

Secret ID (required for decrypt jobs)

##### signer?

> `optional` **signer**: [`SignerAdapter`](../../../../../index.md#signeradapter)

Defined in: [blackbox/jobs.ts:120](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L120)

Signer (required for decrypt jobs)

##### readClient?

> `optional` **readClient**: [`ReadClient`](../../../../../index.md#readclient-1)

Defined in: [blackbox/jobs.ts:122](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L122)

Read client (required for decrypt jobs)

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/jobs.ts:124](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L124)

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

### DeleteParams

Defined in: [blackbox/jobs.ts:242](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L242)

Parameters for job deletion

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/jobs.ts:244](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L244)

Chain ID

##### secretId

> **secretId**: `number` \| `bigint`

Defined in: [blackbox/jobs.ts:246](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L246)

Secret ID

##### signer

> **signer**: [`SignerAdapter`](../../../../../index.md#signeradapter)

Defined in: [blackbox/jobs.ts:248](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L248)

Signer (must be owner or delegate)

##### readClient

> **readClient**: [`ReadClient`](../../../../../index.md#readclient-1)

Defined in: [blackbox/jobs.ts:250](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L250)

Read client

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/jobs.ts:252](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L252)

Blackbox URL

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/jobs.ts:254](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L254)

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

### ListJobsParams

Defined in: [blackbox/jobs.ts:328](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L328)

Parameters for listing jobs

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/jobs.ts:330](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L330)

Chain ID

##### signer

> **signer**: [`SignerAdapter`](../../../../../index.md#signeradapter)

Defined in: [blackbox/jobs.ts:332](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L332)

Signer

##### readClient

> **readClient**: [`ReadClient`](../../../../../index.md#readclient-1)

Defined in: [blackbox/jobs.ts:334](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L334)

Read client

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/jobs.ts:336](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L336)

Blackbox URL

##### includeExpired?

> `optional` **includeExpired**: `boolean`

Defined in: [blackbox/jobs.ts:338](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L338)

Include expired jobs (default: false)

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/jobs.ts:340](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L340)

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

### ListJobsResult

Defined in: [blackbox/jobs.ts:346](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L346)

Result of listing jobs

#### Properties

##### jobs

> **jobs**: [`JobInfo`](../../../../../index.md#jobinfo)[]

Defined in: [blackbox/jobs.ts:348](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L348)

Array of jobs

##### count

> **count**: `number`

Defined in: [blackbox/jobs.ts:350](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L350)

Total count

##### includeExpired

> **includeExpired**: `boolean`

Defined in: [blackbox/jobs.ts:352](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L352)

Whether expired jobs were included

***

### DataConsumptionParams

Defined in: [blackbox/jobs.ts:478](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L478)

Parameters for data consumption query

#### Properties

##### chainId

> **chainId**: `number`

Defined in: [blackbox/jobs.ts:480](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L480)

Chain ID

##### signer

> **signer**: [`SignerAdapter`](../../../../../index.md#signeradapter)

Defined in: [blackbox/jobs.ts:482](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L482)

Signer

##### readClient

> **readClient**: [`ReadClient`](../../../../../index.md#readclient-1)

Defined in: [blackbox/jobs.ts:484](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L484)

Read client

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [blackbox/jobs.ts:486](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L486)

Blackbox URL

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [blackbox/jobs.ts:488](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L488)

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

### getStatus()

> **getStatus**(`jobId`, `blackboxUrl`, `options?`): `Promise`\<[`JobInfo`](../../../../../index.md#jobinfo)\>

Defined in: [blackbox/jobs.ts:42](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L42)

Get the status of a job

This endpoint does not require authentication.

#### Parameters

##### jobId

`string`

The job ID to check

##### blackboxUrl

`string`

Blackbox URL

##### options?

Optional configuration

###### fetch?

(`input`, `init?`) => `Promise`\<`Response`\>

#### Returns

`Promise`\<[`JobInfo`](../../../../../index.md#jobinfo)\>

Job status information

#### Example

```typescript
const status = await getStatus('job-id', 'https://blackbox.cifersecurity.com:3010');

if (status.status === 'completed') {
  console.log('Job complete! Progress:', status.progress);
} else if (status.status === 'failed') {
  console.error('Job failed:', status.error);
}
```

***

### download()

> **download**(`jobId`, `params`): `Promise`\<`Blob`\>

Defined in: [blackbox/jobs.ts:154](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L154)

Download the result of a completed job

For encrypt jobs, no authentication is required.
For decrypt jobs, the signer must be the owner or delegate.

#### Parameters

##### jobId

`string`

The job ID to download

##### params

[`DownloadParams`](#downloadparams)

Download parameters

#### Returns

`Promise`\<`Blob`\>

The file as a Blob

#### Example

```typescript
// Encrypt job (no auth)
const encryptedBlob = await download(encryptJobId, {
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

// Decrypt job (auth required)
const decryptedBlob = await download(decryptJobId, {
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  chainId: 752025,
  secretId: 123n,
  signer,
  readClient,
});
```

***

### deleteJob()

> **deleteJob**(`jobId`, `params`): `Promise`\<`void`\>

Defined in: [blackbox/jobs.ts:274](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L274)

Delete a job (mark for cleanup)

#### Parameters

##### jobId

`string`

The job ID to delete

##### params

[`DeleteParams`](#deleteparams)

Delete parameters

#### Returns

`Promise`\<`void`\>

#### Example

```typescript
await deleteJob('job-id', {
  chainId: 752025,
  secretId: 123n,
  signer,
  readClient,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```

***

### list()

> **list**(`params`): `Promise`\<[`ListJobsResult`](#listjobsresult)\>

Defined in: [blackbox/jobs.ts:376](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L376)

List all jobs for the authenticated wallet

#### Parameters

##### params

[`ListJobsParams`](#listjobsparams)

List parameters

#### Returns

`Promise`\<[`ListJobsResult`](#listjobsresult)\>

Array of job info

#### Example

```typescript
const result = await list({
  chainId: 752025,
  signer,
  readClient,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  includeExpired: false,
});

for (const job of result.jobs) {
  console.log(`${job.id}: ${job.status}`);
}
```

***

### dataConsumption()

> **dataConsumption**(`params`): `Promise`\<[`DataConsumption`](../../../../../index.md#dataconsumption)\>

Defined in: [blackbox/jobs.ts:512](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L512)

Get data consumption/usage statistics for the authenticated wallet

#### Parameters

##### params

[`DataConsumptionParams`](#dataconsumptionparams)

Query parameters

#### Returns

`Promise`\<[`DataConsumption`](../../../../../index.md#dataconsumption)\>

Usage statistics

#### Example

```typescript
const usage = await dataConsumption({
  chainId: 752025,
  signer,
  readClient,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

console.log('User:', usage.userId, '(', usage.userType, ')');
console.log('Plan:', usage.planId, '— cycle:', usage.cycleType);
console.log('Encryption used:', usage.encryption.usedGB, 'GB');
console.log('Encryption remaining:', usage.encryption.remainingGB, 'GB');
```

***

### pollUntilComplete()

> **pollUntilComplete**(`jobId`, `blackboxUrl`, `options?`): `Promise`\<[`JobInfo`](../../../../../index.md#jobinfo)\>

Defined in: [blackbox/jobs.ts:629](https://github.com/cifer-security/CIFER-sdk/blob/9bb95adcc0d7a83f938817963bbc889d208818f2/src/blackbox/jobs.ts#L629)

Poll for job completion

This is a convenience helper that polls getStatus until the job
reaches a terminal state (completed, failed, or expired).

#### Parameters

##### jobId

`string`

The job ID to poll

##### blackboxUrl

`string`

Blackbox URL

##### options?

Polling options

###### intervalMs?

`number`

Polling interval in milliseconds (default: 2000)

###### maxAttempts?

`number`

Maximum polling attempts (default: 60)

###### onProgress?

(`job`) => `void`

Progress callback

###### abortSignal?

`AbortSignal`

Abort signal

###### fetch?

(`input`, `init?`) => `Promise`\<`Response`\>

Custom fetch implementation

#### Returns

`Promise`\<[`JobInfo`](../../../../../index.md#jobinfo)\>

Final job status

#### Example

```typescript
const finalStatus = await pollUntilComplete('job-id', blackboxUrl, {
  intervalMs: 2000,
  maxAttempts: 60,
  onProgress: (job) => console.log(`Progress: ${job.progress}%`),
});

if (finalStatus.status === 'completed') {
  console.log('Job completed successfully!');
}
```
