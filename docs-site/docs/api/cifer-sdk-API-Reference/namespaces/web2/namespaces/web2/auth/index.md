[**cifer-sdk API Reference v0.6.6**](../../../../../../index.md)

***

[cifer-sdk API Reference](../../../../../../index.md) / [web2](../../../index.md) / web2/auth

# web2/auth

## Description

Web2 authentication.

web2.auth v1 will be removed in March 2027. Use `web2.auth.v2`.

These v1 functions stay callable until that removal: `register`,
`verifyEmail`, `registerKey`, `resendOtp`, `forgotPassword`,
`resetPassword`, `requestAccountDeletion`,
`confirmAccountDeletion`, `retryNodeRegistration`, and
`nodeRegistrationStatus`.

`verifyCredentials` stays after that removal. Password accounts from
`web2.auth.v2.register` still use it, and a social account can later
set a password with forgot-password.

## Namespaces

- [web2/auth/v2](namespaces/web2/auth/v2.md)

## Functions

### ~~register()~~

> **register**(`params`): `Promise`\<[`RegisterResult`](../../../../../../index.md#registerresult)\>

Defined in: [web2/auth.ts:92](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L92)

#### Parameters

##### params

[`RegisterParams`](../../../../../../index.md#registerparams)

Registration parameters

#### Returns

`Promise`\<[`RegisterResult`](../../../../../../index.md#registerresult)\>

The assigned principalId and server message

#### Deprecated

web2.auth v1 will be removed in March 2027. Use web2.auth.v2.register.
Register a new Web2 principal with email and password.

Sends an OTP to the provided email address for verification.

#### Example

```typescript
const result = await web2.auth.register({
  email: 'user@example.com',
  password: 'securePassword123',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
console.log('Principal ID:', result.principalId);
// Now check email for OTP and call verifyEmail()
```

***

### ~~verifyEmail()~~

> **verifyEmail**(`params`): `Promise`\<[`VerifyEmailResult`](../../../../../../index.md#verifyemailresult)\>

Defined in: [web2/auth.ts:139](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L139)

#### Parameters

##### params

[`VerifyEmailParams`](../../../../../../index.md#verifyemailparams)

Verification parameters

#### Returns

`Promise`\<[`VerifyEmailResult`](../../../../../../index.md#verifyemailresult)\>

The principalId and verification status

#### Deprecated

web2.auth v1 will be removed in March 2027. Use web2.auth.v2.verifyEmail. v2 returns the custody seed.
Verify the email OTP sent during registration.

#### Example

```typescript
const result = await web2.auth.verifyEmail({
  email: 'user@example.com',
  otp: '123456',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
console.log('Verified:', result.emailVerified);
```

***

### ~~registerKey()~~

> **registerKey**(`params`): `Promise`\<[`RegisterKeyResult`](../../../../../../index.md#registerkeyresult)\>

Defined in: [web2/auth.ts:197](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L197)

#### Parameters

##### params

[`RegisterKeyParams`](../../../../../../index.md#registerkeyparams)

Key registration parameters

#### Returns

`Promise`\<[`RegisterKeyResult`](../../../../../../index.md#registerkeyresult)\>

Registration result including node propagation status

#### Deprecated

web2.auth v1 will be removed in March 2027. web2.auth.v2 has no registerKey. verifyEmail and login return the custody seed.
Register an Ed25519 public key and propagate the principal to cluster nodes.

This is Phase 2 of the registration flow. Requires a verified email
and valid password.

#### Example

```typescript
const result = await web2.auth.registerKey({
  principalId: '550e8400-...',
  password: 'securePassword123',
  ed25519Signer: myEd25519Signer,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

if (result.nodeRegistrationStatus !== 'complete') {
  // Retry failed nodes
  await web2.auth.retryNodeRegistration({
    principalId: result.principalId,
    blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  });
}
```

***

### ~~resendOtp()~~

> **resendOtp**(`params`): `Promise`\<\{ `message`: `string`; \}\>

Defined in: [web2/auth.ts:254](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L254)

#### Parameters

##### params

[`ResendOtpParams`](../../../../../../index.md#resendotpparams)

Resend parameters

#### Returns

`Promise`\<\{ `message`: `string`; \}\>

Server message

#### Deprecated

web2.auth v1 will be removed in March 2027. Use web2.auth.v2.resendOtp.
Resend the email verification OTP.

Has a 60-second cooldown between requests.

***

### ~~forgotPassword()~~

> **forgotPassword**(`params`): `Promise`\<\{ `message`: `string`; \}\>

Defined in: [web2/auth.ts:283](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L283)

#### Parameters

##### params

[`ForgotPasswordParams`](../../../../../../index.md#forgotpasswordparams)

Forgot password parameters

#### Returns

`Promise`\<\{ `message`: `string`; \}\>

Server message

#### Deprecated

web2.auth v1 will be removed in March 2027. Use web2.auth.v2.forgotPassword.
Send a password-reset OTP to a verified email.

Has a 60-second cooldown between requests.

***

### ~~resetPassword()~~

> **resetPassword**(`params`): `Promise`\<\{ `message`: `string`; \}\>

Defined in: [web2/auth.ts:310](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L310)

#### Parameters

##### params

[`ResetPasswordParams`](../../../../../../index.md#resetpasswordparams)

Reset password parameters

#### Returns

`Promise`\<\{ `message`: `string`; \}\>

Server message

#### Deprecated

web2.auth v1 will be removed in March 2027. Use web2.auth.v2.resetPassword. v2 returns the replacement seed.
Reset a password using the OTP from forgotPassword.

***

### verifyCredentials()

> **verifyCredentials**(`params`): `Promise`\<[`VerifyCredentialsResult`](../../../../../../index.md#verifycredentialsresult)\>

Defined in: [web2/auth.ts:364](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L364)

Verify Web2 email + password credentials against the Blackbox principal store.

This check stays after the March 2027 v1 removal. `web2.auth.v2.register`
still creates email and password accounts, and a social account can later
set a password with `web2.auth.v2.forgotPassword` and
`web2.auth.v2.resetPassword`. Social unlock uses `web2.auth.v2.verifySocial`.

**Web2 only** (`chainId = -1`). This function is not available for Web3
wallet users. It validates credentials only — it does **not** create a
session or return session tokens.

Use this when another system needs to confirm that a user entered the
correct email and password before proceeding (e.g. app unlock, key rotation).

#### Parameters

##### params

[`VerifyCredentialsParams`](../../../../../../index.md#verifycredentialsparams)

Verification parameters

#### Returns

`Promise`\<[`VerifyCredentialsResult`](../../../../../../index.md#verifycredentialsresult)\>

`{ valid: true, principalId }` on success

#### Throws

[Web2AuthError](../../../../../../index.md#web2autherror) on invalid credentials (401/403/404)

#### Example

```typescript
// Web2 only — not for Web3 wallet users
const result = await web2.auth.verifyCredentials({
  email: 'user@example.com',
  password: 'securePassword123',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
console.log('Principal ID:', result.principalId);
```

***

### ~~requestAccountDeletion()~~

> **requestAccountDeletion**(`params`): `Promise`\<\{ `message`: `string`; \}\>

Defined in: [web2/auth.ts:407](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L407)

#### Parameters

##### params

[`RequestAccountDeletionParams`](../../../../../../index.md#requestaccountdeletionparams)

#### Returns

`Promise`\<\{ `message`: `string`; \}\>

#### Deprecated

web2.auth v1 will be removed in March 2027. Use web2.auth.v2.deleteAccount with a live session.
Step 1 of account deletion: request a deletion-confirmation OTP.

Requires the account email, password, and the principalId issued at
registration. For anti-enumeration the Black Box always responds with a
generic success message; an OTP is only emailed when all details match a
verified, active account. Does not throw on "no such account".

***

### ~~confirmAccountDeletion()~~

> **confirmAccountDeletion**(`params`): `Promise`\<[`ConfirmAccountDeletionResult`](../../../../../../index.md#confirmaccountdeletionresult)\>

Defined in: [web2/auth.ts:438](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L438)

#### Parameters

##### params

[`ConfirmAccountDeletionParams`](../../../../../../index.md#confirmaccountdeletionparams)

#### Returns

`Promise`\<[`ConfirmAccountDeletionResult`](../../../../../../index.md#confirmaccountdeletionresult)\>

#### Deprecated

web2.auth v1 will be removed in March 2027. Use web2.auth.v2.deleteAccount with a live session.
Step 2 of account deletion: confirm with the emailed OTP. On success the
account is soft-deleted (dormant): hidden from all APIs but retained for
legal disclosure. Re-registering later with the same email reactivates the
same principalId (old secrets return).

***

### ~~retryNodeRegistration()~~

> **retryNodeRegistration**(`params`): `Promise`\<[`RetryNodeRegistrationResult`](../../../../../../index.md#retrynoderegistrationresult)\>

Defined in: [web2/auth.ts:469](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L469)

#### Parameters

##### params

[`RetryNodeRegistrationParams`](../../../../../../index.md#retrynoderegistrationparams)

Retry parameters

#### Returns

`Promise`\<[`RetryNodeRegistrationResult`](../../../../../../index.md#retrynoderegistrationresult)\>

Updated registration status

#### Deprecated

web2.auth v1 will be removed in March 2027. web2.auth.v2 has no retry. login, verifyEmail, and resetPassword return nodeRegistrationStatus.
Retry node registration for a principal whose initial registration
was partial or pending.

***

### ~~nodeRegistrationStatus()~~

> **nodeRegistrationStatus**(`principalId`, `blackboxUrl`, `options?`): `Promise`\<[`NodeRegistrationStatusResult`](../../../../../../index.md#noderegistrationstatusresult)\>

Defined in: [web2/auth.ts:509](https://github.com/cifer-security/CIFER-sdk/blob/ee1b9d17a72f6b905ce5170def86a2a9663ddbb3/src/web2/auth.ts#L509)

#### Parameters

##### principalId

`string`

The principal UUID

##### blackboxUrl

`string`

Blackbox URL

##### options?

Optional configuration

###### fetch?

(`input`, `init?`) => `Promise`\<`Response`\>

#### Returns

`Promise`\<[`NodeRegistrationStatusResult`](../../../../../../index.md#noderegistrationstatusresult)\>

Node registration status

#### Deprecated

web2.auth v1 will be removed in March 2027. web2.auth.v2 has no status call. login, verifyEmail, and resetPassword return nodeRegistrationStatus.
Check node registration status for a principal.
