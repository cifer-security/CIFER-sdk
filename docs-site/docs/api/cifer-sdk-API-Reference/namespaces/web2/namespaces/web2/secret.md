[**cifer-sdk API Reference v0.6.6**](../../../../../index.md)

***

[cifer-sdk API Reference](../../../../../index.md) / [web2](../../index.md) / web2/secret

# web2/secret

## Description

Web2 secret creation and listing

## Functions

### createSecret()

> **createSecret**(`params`): `Promise`\<[`CreateWeb2SecretResult`](../../../../../index.md#createweb2secretresult)\>

Defined in: [web2/secret.ts:69](https://github.com/cifer-security/CIFER-sdk/blob/c230c57012703396de809b380b4bb5002d34c4b4/src/web2/secret.ts#L69)

Create a new Web2 secret.

Data string format: `-1_0_<sessionAddress>_<timestamp>`

#### Parameters

##### params

[`CreateWeb2SecretParams`](../../../../../index.md#createweb2secretparams)

Secret creation parameters

#### Returns

`Promise`\<[`CreateWeb2SecretResult`](../../../../../index.md#createweb2secretresult)\>

Created secret info

#### Throws

[SecretOwnershipLimitError](../../../../../index.md#secretownershiplimiterror) when the principal already owns 30 secrets

#### Example

```typescript
const result = await web2.secret.createSecret({
  session,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
console.log('Secret ID:', result.secretId);
```

***

### listSecrets()

> **listSecrets**(`params`): `Promise`\<[`ListWeb2SecretsResult`](../../../../../index.md#listweb2secretsresult)\>

Defined in: [web2/secret.ts:120](https://github.com/cifer-security/CIFER-sdk/blob/c230c57012703396de809b380b4bb5002d34c4b4/src/web2/secret.ts#L120)

List all Web2 secrets for the current principal.

Data string format: `-1_<principalId>_<sessionAddress>_<timestamp>`

#### Parameters

##### params

[`ListWeb2SecretsParams`](../../../../../index.md#listweb2secretsparams)

List parameters

#### Returns

`Promise`\<[`ListWeb2SecretsResult`](../../../../../index.md#listweb2secretsresult)\>

Array of secret info

#### Example

```typescript
const result = await web2.secret.listSecrets({
  session,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
console.log('Secrets:', result.secrets);
```
