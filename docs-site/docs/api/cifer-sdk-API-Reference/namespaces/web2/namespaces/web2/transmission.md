[**cifer-sdk API Reference v0.6.1**](../../../../../index.md)

***

[cifer-sdk API Reference](../../../../../index.md) / [web2](../../index.md) / web2/transmission

# web2/transmission

## Description

Web2 secret transmissions. The session signs. Blackbox coordinates the nodes.
`blockNumberAt` estimates a future Base block from a unix time for setup.

## Interfaces

### BlockNumberAtParams

Defined in: [web2/base-block.ts:24](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/base-block.ts#L24)

Inputs for `blockNumberAt`.

#### Properties

##### unixTimestamp

> **unixTimestamp**: `number`

Defined in: [web2/base-block.ts:30](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/base-block.ts#L30)

Unix time in seconds.

Pass seconds, not `Date.now()` milliseconds.

##### blackboxUrl

> **blackboxUrl**: `string`

Defined in: [web2/base-block.ts:34](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/base-block.ts#L34)

Blackbox URL. The helper reads `serverTime` and Base chain status from `GET /healthz`.

##### rpcUrl?

> `optional` **rpcUrl**: `string`

Defined in: [web2/base-block.ts:41](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/base-block.ts#L41)

JSON-RPC URL used only when Base `chainStatus` reports `isWsLive: false`.

When omitted, the helper uses the Base `rpcUrl` published on `/healthz`.
A caller-supplied URL is checked with `eth_chainId` and must be Base mainnet (8453).

##### blockTimeSeconds?

> `optional` **blockTimeSeconds**: `number`

Defined in: [web2/base-block.ts:47](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/base-block.ts#L47)

Seconds between blocks.

###### Default Value

```ts
2
```

##### fetch()?

> `optional` **fetch**: (`input`, `init?`) => `Promise`\<`Response`\>

Defined in: [web2/base-block.ts:49](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/base-block.ts#L49)

Custom fetch implementation.

[MDN Reference](https://developer.mozilla.org/docs/Web/API/Window/fetch)

###### Parameters

###### input

`URL` | `RequestInfo`

###### init?

`RequestInit`

###### Returns

`Promise`\<`Response`\>

## Variables

### BASE\_BLOCK\_TIME\_SECONDS

> `const` **BASE\_BLOCK\_TIME\_SECONDS**: `2` = `2`

Defined in: [web2/base-block.ts:13](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/base-block.ts#L13)

Base produces a block every 2 seconds.

## Functions

### blockNumberAt()

> **blockNumberAt**(`params`): `Promise`\<`number`\>

Defined in: [web2/base-block.ts:93](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/base-block.ts#L93)

Estimate the Base block number for a unix time.

Reads Blackbox `GET /healthz`. While Base (chain id 8453) reports `isWsLive`,
the current block is `chainStatus["8453"].lastKnownBlockNumber` and the clock
is `serverTime`. The helper steps forward by `BASE_BLOCK_TIME_SECONDS` and
returns the first block whose estimated time is at or after `unixTimestamp`.

When `isWsLive` is false, it reads the block number from JSON-RPC instead.
The clock stays `serverTime`. A caller-supplied `rpcUrl` is used only in that
fallback, and only after `eth_chainId` confirms Base mainnet.

#### Parameters

##### params

[`BlockNumberAtParams`](#blocknumberatparams)

Unix time in seconds and a Blackbox URL.

#### Returns

`Promise`\<`number`\>

A block number strictly after the current Base head.

#### Example

```typescript
const blockNumber = await web2.transmission.blockNumberAt({
  unixTimestamp: Math.floor(Date.now() / 1000) + 3600,
  blackboxUrl: 'https://blackbox.example',
});
```

***

### setupTransmission()

> **setupTransmission**(`params`): `Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

Defined in: [web2/transmission.ts:195](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L195)

Set up one transmission on a Web2 secret.

The signed string is
`-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_setup_<payloadDigest>`.
There is no email step. A live owner session is enough.

#### Parameters

##### params

[`SetupTransmissionParams`](../../../../../index.md#setuptransmissionparams)

Protocol, recipient, and the condition fields for that protocol.

#### Returns

`Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

The Blackbox decision. Check `success`. A false result is not pending.

***

### cancelTransmission()

> **cancelTransmission**(`params`): `Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

Defined in: [web2/transmission.ts:237](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L237)

Cancel a pending transmission. Requires the owner's live session.

#### Parameters

##### params

[`TransmissionFollowUpParams`](../../../../../index.md#transmissionfollowupparams)

#### Returns

`Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

***

### approveTransmission()

> **approveTransmission**(`params`): `Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

Defined in: [web2/transmission.ts:242](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L242)

Record this consentee's approval. Requires that consentee's live session.

#### Parameters

##### params

[`TransmissionFollowUpParams`](../../../../../index.md#transmissionfollowupparams)

#### Returns

`Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

***

### withdrawTransmission()

> **withdrawTransmission**(`params`): `Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

Defined in: [web2/transmission.ts:247](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L247)

Remove this consentee's confirmed approval. Requires that consentee's live session.

#### Parameters

##### params

[`TransmissionFollowUpParams`](../../../../../index.md#transmissionfollowupparams)

#### Returns

`Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

***

### listTransmissions()

> **listTransmissions**(`params`): `Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

Defined in: [web2/transmission.ts:302](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L302)

Every pending transmission the caller set up.

#### Parameters

##### params

[`TransmissionReadParams`](../../../../../index.md#transmissionreadparams)

#### Returns

`Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

***

### getTransmission()

> **getTransmission**(`params`): `Promise`\<[`TransmissionLookupResult`](../../../../../index.md#transmissionlookupresult)\>

Defined in: [web2/transmission.ts:308](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L308)

The caller's pending transmission for one secret, or null.

#### Parameters

##### params

[`TransmissionSecretReadParams`](../../../../../index.md#transmissionsecretreadparams)

#### Returns

`Promise`\<[`TransmissionLookupResult`](../../../../../index.md#transmissionlookupresult)\>

***

### listTransmissionHistory()

> **listTransmissionHistory**(`params`): `Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

Defined in: [web2/transmission.ts:319](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L319)

Pending, executed, and cancelled transmissions the caller set up.

#### Parameters

##### params

[`TransmissionHistoryParams`](../../../../../index.md#transmissionhistoryparams)

#### Returns

`Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

***

### listConsentTransmissions()

> **listConsentTransmissions**(`params`): `Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

Defined in: [web2/transmission.ts:330](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L330)

Pending consent transmissions that name the caller, with `callerApproved`.

#### Parameters

##### params

[`TransmissionReadParams`](../../../../../index.md#transmissionreadparams)

#### Returns

`Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

***

### listIncomingTransmissions()

> **listIncomingTransmissions**(`params`): `Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

Defined in: [web2/transmission.ts:340](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L340)

Pending or executed transmissions that name the caller as recipient.

#### Parameters

##### params

[`TransmissionReadParams`](../../../../../index.md#transmissionreadparams)

#### Returns

`Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

***

### getTransmissionUsage()

> **getTransmissionUsage**(`params`): `Promise`\<[`TransmissionUsage`](../../../../../index.md#transmissionusage)\>

Defined in: [web2/transmission.ts:350](https://github.com/cifer-security/CIFER-sdk/blob/d062c662193abc462168ce3012df29d1836c2aaa/src/web2/transmission.ts#L350)

Enabled protocols, limits, used counts, and the current cycle bounds.

#### Parameters

##### params

[`TransmissionReadParams`](../../../../../index.md#transmissionreadparams)

#### Returns

`Promise`\<[`TransmissionUsage`](../../../../../index.md#transmissionusage)\>
