[**cifer-sdk API Reference v0.6.0**](../../../../../index.md)

***

[cifer-sdk API Reference](../../../../../index.md) / [web2](../../index.md) / web2/transmission

# web2/transmission

## Description

Web2 secret transmissions. The session signs. Blackbox coordinates the nodes.

## Functions

### setupTransmission()

> **setupTransmission**(`params`): `Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

Defined in: [web2/transmission.ts:193](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L193)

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

Defined in: [web2/transmission.ts:235](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L235)

Cancel a pending transmission. Requires the owner's live session.

#### Parameters

##### params

[`TransmissionFollowUpParams`](../../../../../index.md#transmissionfollowupparams)

#### Returns

`Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

***

### approveTransmission()

> **approveTransmission**(`params`): `Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

Defined in: [web2/transmission.ts:240](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L240)

Record this consentee's approval. Requires that consentee's live session.

#### Parameters

##### params

[`TransmissionFollowUpParams`](../../../../../index.md#transmissionfollowupparams)

#### Returns

`Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

***

### withdrawTransmission()

> **withdrawTransmission**(`params`): `Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

Defined in: [web2/transmission.ts:245](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L245)

Remove this consentee's confirmed approval. Requires that consentee's live session.

#### Parameters

##### params

[`TransmissionFollowUpParams`](../../../../../index.md#transmissionfollowupparams)

#### Returns

`Promise`\<[`TransmissionChangeResult`](../../../../../index.md#transmissionchangeresult)\>

***

### listTransmissions()

> **listTransmissions**(`params`): `Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

Defined in: [web2/transmission.ts:300](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L300)

Every pending transmission the caller set up.

#### Parameters

##### params

[`TransmissionReadParams`](../../../../../index.md#transmissionreadparams)

#### Returns

`Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

***

### getTransmission()

> **getTransmission**(`params`): `Promise`\<[`TransmissionLookupResult`](../../../../../index.md#transmissionlookupresult)\>

Defined in: [web2/transmission.ts:306](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L306)

The caller's pending transmission for one secret, or null.

#### Parameters

##### params

[`TransmissionSecretReadParams`](../../../../../index.md#transmissionsecretreadparams)

#### Returns

`Promise`\<[`TransmissionLookupResult`](../../../../../index.md#transmissionlookupresult)\>

***

### listTransmissionHistory()

> **listTransmissionHistory**(`params`): `Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

Defined in: [web2/transmission.ts:317](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L317)

Pending, executed, and cancelled transmissions the caller set up.

#### Parameters

##### params

[`TransmissionHistoryParams`](../../../../../index.md#transmissionhistoryparams)

#### Returns

`Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

***

### listConsentTransmissions()

> **listConsentTransmissions**(`params`): `Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

Defined in: [web2/transmission.ts:328](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L328)

Pending consent transmissions that name the caller, with `callerApproved`.

#### Parameters

##### params

[`TransmissionReadParams`](../../../../../index.md#transmissionreadparams)

#### Returns

`Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

***

### listIncomingTransmissions()

> **listIncomingTransmissions**(`params`): `Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

Defined in: [web2/transmission.ts:338](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L338)

Pending or executed transmissions that name the caller as recipient.

#### Parameters

##### params

[`TransmissionReadParams`](../../../../../index.md#transmissionreadparams)

#### Returns

`Promise`\<[`TransmissionListResult`](../../../../../index.md#transmissionlistresult)\>

***

### getTransmissionUsage()

> **getTransmissionUsage**(`params`): `Promise`\<[`TransmissionUsage`](../../../../../index.md#transmissionusage)\>

Defined in: [web2/transmission.ts:348](https://github.com/cifer-security/CIFER-sdk/blob/adc125430c7538cc34beee448c399dbb86af8c2b/src/web2/transmission.ts#L348)

Enabled protocols, limits, used counts, and the current cycle bounds.

#### Parameters

##### params

[`TransmissionReadParams`](../../../../../index.md#transmissionreadparams)

#### Returns

`Promise`\<[`TransmissionUsage`](../../../../../index.md#transmissionusage)\>
