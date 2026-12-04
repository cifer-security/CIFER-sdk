---
sidebar_position: 2
title: Organizations
description: The application key is required when you create the SDK instance.
---

# Organizations

Blackbox records which application made each call. That application is an **organization**, and you identify it with a public **application key**.

The application key is required when you create the SDK instance. Do this before any Blackbox call. The same step applies to Web2 and Web3.

```typescript
import { createCiferSdk } from 'cifer-sdk';

const sdk = await createCiferSdk({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
});
```

`createCiferSdkSync` takes the same `applicationKey` field.

## Where the key comes from

Email [contactus@cifer-security.com](mailto:contactus@cifer-security.com) with your organization name, Resend API key, sender name, sender email, contact email, site URL, site label, logo URL, and primary and secondary colors so we can register the organization and attribute your calls and mail to it.

The key we send back is public, it starts with `ck_`, and it is not a password. It does not grant access to secrets. It only tells Blackbox which organization is calling.

## What the SDK sends

`createCiferSdk` stores the trimmed key for the process. Later `web2.*` and `blackbox.*` calls send it as the `x-application-key` header. The discovery request to `/healthz` sends it too. Chain RPC calls do not.

You do not pass the key again on each call. A later `createCiferSdk` or `createCiferSdkSync` replaces the stored key.

## If you leave it out

`createCiferSdk` and `createCiferSdkSync` throw `ConfigError` with the message `applicationKey is required` when the key is missing or blank. No Blackbox request is sent.

Blackbox itself still accepts a request that arrives with no `x-application-key` header and attributes that request to `cifer-hub`. This SDK does not send that request.

A key Blackbox does not recognize is rejected. The call returns HTTP 400 with `{ "error": "Unknown application key" }`, and the route does not run.

Blackbox stores the resolved organization on new Web2 signups and on the permit record it already keeps. That is why the key belongs on the instance you create.
