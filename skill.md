# CIFER SDK - Quantum-Resistant Blockchain Encryption

> **Skill for AI Agents** | Enable quantum-resistant encryption in blockchain applications using the CIFER SDK (v0.6.6).

## Overview

CIFER (Cryptographic Infrastructure for Encrypted Records) SDK provides quantum-resistant encryption for blockchain applications. This skill enables AI agents to implement secure data encryption, secret management, and on-chain commitments using post-quantum cryptography.

### Key Capabilities

- **Quantum-Resistant Encryption**: ML-KEM-768 (NIST standardized) key encapsulation
- **Multi-Chain Support**: Automatic chain discovery and configuration
- **Wallet Agnostic**: Works with any EIP-1193 provider — zero wallet dependencies, bring your own wallet
- **Web2 mode**: `web2.auth.v2` registers, logs in, and returns the Ed25519 seed. web2.auth v1 will be removed in March 2027.
- **Secret transmissions**: Schedule one Web2 ownership transfer at a block, on consent, or both. The session signs; Blackbox coordinates the nodes. `web2.transmission.blockNumberAt()` turns a unix time into a future Base block for setup.
- **Organization application key**: `createCiferSdk` and `createCiferSdkSync` require `applicationKey`. The SDK sends it as `x-application-key` on Blackbox requests.
- **File Encryption**: Async job system for large file encryption/decryption
- **On-Chain Commitments**: Store encrypted data references on-chain with log-based retrieval
- **Transaction Intents**: Non-custodial pattern - you control transaction execution
- **High-Level Flows**: Orchestrated operations for common patterns

### Architecture

- **SecretsController** (on-chain): Manages secret ownership and delegation
- **Blackbox API** (off-chain): Handles encryption/decryption and stores ML-KEM public keys
- **Enclave Cluster**: Stores private key shards using threshold cryptography

> **Note:** IPFS is no longer used. Public keys are stored and served by Blackbox (`GET /secret-public-key/:chainId/:secretId`; legacy signed `POST /secret-public-key` remains for compatibility). The on-chain `publicKeyCid` field is a legacy readiness marker only — not an IPFS CID.

## When to Use This Skill

Use the CIFER SDK when you need to:

- Encrypt sensitive data with quantum-resistant algorithms
- Store encrypted records on blockchain
- Manage encryption keys with owner/delegate authorization
- Encrypt files larger than 16KB using the job system
- Build applications requiring post-quantum security
- Build walletless apps with email-based authentication (Web2 mode)

## Installation

```bash
npm install cifer-sdk
# or
yarn add cifer-sdk
# or
pnpm add cifer-sdk
```

**Requirements**: Node.js 18.0+, TypeScript 5.0+ (recommended)

**Runtime Dependencies**:
- `@noble/secp256k1` (for PrivateKeySignerAdapter / Web2 sessions)
- `@noble/hashes` (for keccak256 address derivation)

**ESM Import**:
```typescript
import { createCiferSdk, keyManagement, blackbox, commitments, flows, web2, local } from 'cifer-sdk';
```

**CommonJS Import**:
```typescript
const { createCiferSdk, keyManagement, blackbox, web2 } = require('cifer-sdk');
```

**Sub-path Imports**:
```typescript
import * as web2 from 'cifer-sdk/web2';
import { encryptPayload } from 'cifer-sdk/blackbox';
import { Eip1193SignerAdapter } from 'cifer-sdk/adapters';
```

## Quick Start

```typescript
import { createCiferSdk, Eip1193SignerAdapter, blackbox } from 'cifer-sdk';

// 1. Initialize SDK with auto-discovery
const sdk = await createCiferSdk({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
});

// 2. Connect wallet (browser)
const signer = new Eip1193SignerAdapter(window.ethereum);

// 3. Encrypt data
const encrypted = await blackbox.payload.encryptPayload({
  chainId: 8453,
  secretId: 123n,
  plaintext: 'My secret message',
  signer,
  readClient: sdk.readClient,
  blackboxUrl: sdk.blackboxUrl,
});

// 4. Decrypt data
const decrypted = await blackbox.payload.decryptPayload({
  chainId: 8453,
  secretId: 123n,
  encryptedMessage: encrypted.encryptedMessage,
  cifer: encrypted.cifer,
  signer,
  readClient: sdk.readClient,
  blackboxUrl: sdk.blackboxUrl,
});

console.log(decrypted.decryptedMessage); // 'My secret message'
```

### Quick Start (Web2 - No Wallet)

web2.auth v1 will be removed in March 2027. This sample uses `web2.auth.v2`.

```typescript
import { createCiferSdk, web2 } from 'cifer-sdk';
import * as ed from '@noble/ed25519';

const sdk = await createCiferSdk({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
});

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

await web2.auth.v2.register({
  email: 'user@example.com',
  password: 'securePassword123',
  blackboxUrl: sdk.blackboxUrl,
});

const verified = await web2.auth.v2.verifyEmail({
  email: 'user@example.com',
  otp: '123456',
  blackboxUrl: sdk.blackboxUrl,
});

const seed = hexToBytes(verified.privateKey);
const publicKey = await ed.getPublicKeyAsync(seed);
const ed25519Signer = {
  async sign(message: Uint8Array) { return ed.signAsync(message, seed); },
  getPublicKey() { return publicKey; },
};

const session = await web2.session.createManagedSession({
  principalId: verified.principalId,
  ed25519Signer,
  blackboxUrl: sdk.blackboxUrl,
});

const secret = await web2.secret.createSecret({ session, blackboxUrl: sdk.blackboxUrl });

const encrypted = await web2.blackbox.payload.encryptPayload({
  session,
  secretId: secret.secretId,
  plaintext: 'Hello from Web2!',
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});

const decrypted = await web2.blackbox.payload.decryptPayload({
  session,
  secretId: secret.secretId,
  encryptedMessage: encrypted.encryptedMessage,
  cifer: encrypted.cifer,
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});

console.log(decrypted.decryptedMessage); // 'Hello from Web2!'
```

---

## Core Concepts

### Secrets

A **secret** is the core primitive in CIFER. Each secret represents an ML-KEM-768 key pair where:
- **Public key**: Stored on Blackbox (local DB/disk); fetch via `blackbox.publicKey.fetchSecretPublicKey()` (unsigned GET; no session/signer required)
- **Private key**: Split across enclave cluster using threshold cryptography

| Property | Description |
|----------|-------------|
| `owner` | Address that can transfer, set delegate, and decrypt |
| `delegate` | Address that can decrypt only (zero address if none) |
| `isSyncing` | `true` while key generation is in progress |
| `clusterId` | Which enclave cluster holds the private key shards |
| `secretType` | `1` = ML-KEM-768 (standard) |
| `publicKeyCid` | Legacy field name. **Not an IPFS CID.** Empty while syncing; when ready, set to the sentinel `ON_CHAIN_PUBLIC_KEY_PLACEHOLDER` (`'cifer'`). The real ML-KEM public key lives on Blackbox. |

**Lifecycle**:
1. **Creation**: User calls `createSecret()` on SecretsController (pays fee)
2. **Syncing**: Enclave cluster generates keys and stores shards; Blackbox persists the ML-KEM public key (~30-60 seconds)
3. **Ready**: `isSyncing` becomes false, `publicKeyCid` is set to `'cifer'` (readiness marker only)
4. **Usage**: Owner/delegate can encrypt and decrypt; fetch the public key from Blackbox when needed

### Authorization Model

Encryption requires only a valid signature — **any wallet** can encrypt for any secret. Decryption and management operations are restricted by role:

| Role | Encrypt | Decrypt | Transfer | Set Delegate |
|------|---------|---------|----------|--------------|
| **Owner** | Yes | Yes | Yes | Yes |
| **Delegate** | Yes | Yes | No | No |
| **Any wallet** | Yes | No | No | No |

Setting a delegate:

```typescript
const txIntent = keyManagement.buildSetDelegateTx({
  chainId,
  controllerAddress,
  secretId: 123n,
  newDelegate: '0xDelegateAddress...',
});
```

Removing a delegate:

```typescript
const txIntent = keyManagement.buildRemoveDelegationTx({
  chainId,
  controllerAddress,
  secretId: 123n,
});
```

### Encryption Model

CIFER uses hybrid encryption:
1. **ML-KEM-768**: Post-quantum key encapsulation (1088-byte ciphertext)
2. **AES-256-GCM**: Symmetric encryption for actual data

Output format:

| Field | Size | Description |
|-------|------|-------------|
| `cifer` | 1104 bytes | ML-KEM ciphertext (1088) + tag (16) |
| `encryptedMessage` | Variable | AES-GCM encrypted data (max 16KB) |

### Block Freshness

All blackbox API calls require a recent block number in the signed payload to prevent replay attacks.

- Freshness window: ~100 blocks (~10 minutes)
- SDK automatically retries with fresh block (up to 3 times)
- If you see "block too old" errors, check RPC reliability

### Transaction Intents

The SDK returns transaction intents instead of executing transactions:

```typescript
interface TxIntent {
  chainId: number;
  to: Address;
  data: Hex;
  value?: bigint;
}
```

Execute with any wallet library:

```typescript
// ethers v6
await signer.sendTransaction({ to: txIntent.to, data: txIntent.data, value: txIntent.value });

// wagmi
await sendTransaction({ to: txIntent.to, data: txIntent.data, value: txIntent.value });

// viem
await walletClient.sendTransaction({ to: txIntent.to, data: txIntent.data, value: txIntent.value });
```

### Web2 Mode

CIFER supports Web2 mode for apps that don't use blockchain wallets. Users register with email + password and authenticate via Ed25519-signed sessions.

web2.auth v1 will be removed in March 2027. `web2.auth.v2.verifyEmail`, `login`, and `resetPassword` return the lowercase hex seed. Build the `Ed25519Signer` from that seed.

**`WEB2_CHAIN_ID = -1`**: Sentinel value used for all Web2 operations. When `chainId` is `-1`, the SDK uses `Date.now()` instead of an RPC block number for freshness.

| Feature | Web3 | Web2 |
|---------|------|------|
| Auth | EIP-1193 wallet | Email + password. web2.auth.v2 returns the Ed25519 seed |
| Chain ID | Real chain ID (e.g. 8453) | `WEB2_CHAIN_ID = -1` (sentinel) |
| Block freshness | RPC `eth_blockNumber` | `Date.now()` (no RPC needed) |
| Signer | Wallet `personal_sign` | Session EOA `personal_sign` |
| Secret creation | On-chain transaction | `POST /web2/secret` API call |

**How sessions work**:
1. An ephemeral secp256k1 keypair is generated (session key)
2. The session is authenticated with an Ed25519 signature
3. The session key signs blackbox requests (same EIP-191 format as wallets)
4. Sessions expire and can be auto-renewed (managed sessions)

**Ed25519 Signer Interface** (bring-your-own-library):

```typescript
interface Ed25519Signer {
  sign(message: Uint8Array): Promise<Uint8Array>;
  getPublicKey(): Uint8Array;
}
```

Use `@noble/ed25519` or any Ed25519 library:

```typescript
import * as ed from '@noble/ed25519';

const privateKey = ed.utils.randomPrivateKey();
const publicKey = await ed.getPublicKeyAsync(privateKey);

const ed25519Signer: Ed25519Signer = {
  async sign(message) { return ed.signAsync(message, privateKey); },
  getPublicKey() { return publicKey; },
};
```

---

## API Reference

### SDK Initialization

`applicationKey` is required. The config field is `applicationKey`. A missing or blank value throws `ConfigError` (`applicationKey is required`) before discovery or any Blackbox call. The SDK trims the key, keeps it for the process, and sends `x-application-key` on later Blackbox requests whose origin matches `blackboxUrl`, including `/healthz`. Chain RPC calls do not get the header. Create the SDK before calling `discover()` or any `web2.*` / `blackbox.*` helper so those calls carry the key. A key Blackbox does not recognize is rejected.

#### With Discovery (Recommended)

```typescript
const sdk = await createCiferSdk({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
});

sdk.getSupportedChainIds(); // [8453, 11155111, ...]
sdk.getControllerAddress(8453); // '0x...'
sdk.getRpcUrl(8453); // 'https://...'
```

#### Device Clock Integrity Check

The discovery result exposes an optional `serverTime` (Unix epoch ms) — the blackbox server's own clock at the moment it handled the `/healthz` request. Compare it against `Date.now()` to detect a misconfigured or manipulated device clock before trusting any device-side time-based logic (e.g. a time-lock countdown). It is optional and absent on older blackbox deployments.

```typescript
import { discover } from 'cifer-sdk';

const sdk = await createCiferSdk({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
});

if (sdk.discovery?.serverTime !== undefined) {
  const skewMs = Math.abs(Date.now() - sdk.discovery.serverTime);
  if (skewMs > 10 * 60 * 1000) {
    // device clock is more than 10 minutes off the blackbox — block time-sensitive UI
  }
}

// discover() takes the Blackbox URL string, then optional { cacheTtlMs, forceRefresh, fetch }.
// Call it only after createCiferSdk so x-application-key is already configured.
const fresh = await discover(sdk.blackboxUrl);
```

#### With Overrides

```typescript
const sdk = await createCiferSdk({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
  chainOverrides: {
    8453: {
      rpcUrl: 'https://my-private-rpc.example.com',
      secretsControllerAddress: '0x...',
    },
  },
});
```

#### Synchronous (No Discovery)

```typescript
import { createCiferSdkSync, RpcReadClient } from 'cifer-sdk';

const readClient = new RpcReadClient({
  rpcUrlByChainId: {
    8453: 'https://mainnet.base.org',
  },
});

const sdk = createCiferSdkSync({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
  readClient,
  chainOverrides: {
    8453: {
      rpcUrl: 'https://mainnet.base.org',
      secretsControllerAddress: '0x...',
    },
  },
});
```

---

### Wallet Integration

All wallets must implement the `SignerAdapter` interface:

```typescript
interface SignerAdapter {
  getAddress(): Promise<string>;
  signMessage(message: string): Promise<string>; // EIP-191 personal_sign
  sendTransaction?(txRequest: TxIntent): Promise<TxExecutionResult>; // optional
}
```

#### MetaMask

```typescript
import { Eip1193SignerAdapter } from 'cifer-sdk';

if (typeof window.ethereum === 'undefined') {
  throw new Error('MetaMask is not installed');
}

await window.ethereum.request({ method: 'eth_requestAccounts' });
const signer = new Eip1193SignerAdapter(window.ethereum);
const address = await signer.getAddress();

// Handle account changes
window.ethereum.on('accountsChanged', (accounts) => {
  signer.clearCache();
  console.log('Switched to:', accounts[0]);
});
```

#### WalletConnect v2

```typescript
import { EthereumProvider } from '@walletconnect/ethereum-provider';

const provider = await EthereumProvider.init({
  projectId: 'YOUR_WALLETCONNECT_PROJECT_ID',
  chains: [8453],
  showQrModal: true,
  metadata: {
    name: 'My CIFER App',
    description: 'Quantum-resistant encryption',
    url: 'https://myapp.com',
    icons: ['https://myapp.com/icon.png'],
  },
});

await provider.connect();
const signer = new Eip1193SignerAdapter(provider);
```

#### Thirdweb

```typescript
import { createThirdwebClient, defineChain } from 'thirdweb';
import { createWallet, injectedProvider } from 'thirdweb/wallets';

const thirdwebClient = createThirdwebClient({
  clientId: 'YOUR_THIRDWEB_CLIENT_ID',
});

const base = defineChain({
  id: 8453,
  name: 'Base',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['https://mainnet.base.org'] } },
});

const wallet = createWallet('io.metamask');
await wallet.connect({ client: thirdwebClient, chain: base });

const provider = injectedProvider('io.metamask');
const signer = new Eip1193SignerAdapter(provider);

// For in-app wallets (email/social login):
import { inAppWallet } from 'thirdweb/wallets';

const wallet = inAppWallet();
const account = await wallet.connect({
  client: thirdwebClient,
  chain: base,
  strategy: 'email',
  email: 'user@example.com',
});

const signer = {
  async getAddress() { return account.address; },
  async signMessage(message) { return account.signMessage({ message }); },
};
```

#### Private Key (Server-Side)

> **WARNING**: Never expose private keys in frontend code!

Using ethers.js:

```typescript
import { Wallet } from 'ethers';
import type { SignerAdapter } from 'cifer-sdk';

const wallet = new Wallet(process.env.PRIVATE_KEY);

const signer: SignerAdapter = {
  async getAddress() { return wallet.address; },
  async signMessage(message) { return wallet.signMessage(message); },
};
```

Using viem:

```typescript
import { privateKeyToAccount } from 'viem/accounts';

const account = privateKeyToAccount(process.env.PRIVATE_KEY);

const signer = {
  async getAddress() { return account.address; },
  async signMessage(message) { return account.signMessage({ message }); },
};
```

#### wagmi (React)

```typescript
import { useAccount, useConnectorClient } from 'wagmi';

function useCiferSigner() {
  const { address, isConnected } = useAccount();
  const { data: connectorClient } = useConnectorClient();

  const getSigner = async () => {
    if (!isConnected || !connectorClient) {
      throw new Error('Wallet not connected');
    }
    const provider = await connectorClient.transport;
    return new Eip1193SignerAdapter(provider);
  };

  return { getSigner, address, isConnected };
}
```

#### Coinbase Wallet

```typescript
import { CoinbaseWalletSDK } from '@coinbase/wallet-sdk';

const coinbaseWallet = new CoinbaseWalletSDK({
  appName: 'My CIFER App',
  appLogoUrl: 'https://myapp.com/logo.png',
});

const provider = coinbaseWallet.makeWeb3Provider({ options: 'all' });
await provider.request({ method: 'eth_requestAccounts' });

const signer = new Eip1193SignerAdapter(provider);
```

#### Supporting Multiple Wallets

```typescript
type WalletType = 'metamask' | 'walletconnect' | 'coinbase';

async function createSigner(type: WalletType): Promise<SignerAdapter> {
  switch (type) {
    case 'metamask':
      return new Eip1193SignerAdapter(window.ethereum);
    case 'walletconnect':
      const wcProvider = await EthereumProvider.init({ /* config */ });
      await wcProvider.connect();
      return new Eip1193SignerAdapter(wcProvider);
    case 'coinbase':
      const cbProvider = coinbaseWallet.makeWeb3Provider();
      await cbProvider.request({ method: 'eth_requestAccounts' });
      return new Eip1193SignerAdapter(cbProvider);
  }
}
```

---

### keyManagement Namespace

Interact with the SecretsController contract for secret management.

#### Read Operations

```typescript
// Get secret creation fee
const fee = await keyManagement.getSecretCreationFee({
  chainId: 8453,
  controllerAddress: sdk.getControllerAddress(8453),
  readClient: sdk.readClient,
});

// Get secret state
const state = await keyManagement.getSecret(params, 123n);
// Returns: { owner, delegate, isSyncing, clusterId, secretType, publicKeyCid }
// publicKeyCid is a readiness sentinel ('cifer'), not an IPFS CID — fetch the real key via blackbox.publicKey

// Check if secret is ready (!isSyncing && publicKeyCid !== '')
const ready = await keyManagement.isSecretReady(params, 123n);

// Check authorization
const canDecrypt = await keyManagement.isAuthorized(params, 123n, '0x...');

// Get secrets by wallet
const owner = await keyManagement.getSecretOwner(params, 123n);
const delegate = await keyManagement.getDelegate(params, 123n);

const secrets = await keyManagement.getSecretsByWallet(params, '0xUser...');
// Returns: { owned: bigint[], delegated: bigint[] }

// Get counts of secrets (more gas-efficient than getSecretsByWallet)
const counts = await keyManagement.getSecretsCountByWallet(params, '0xUser...');
// Returns: { ownedCount: bigint, delegatedCount: bigint }
```

#### Transaction Builders

```typescript
// Create a new secret
const fee = await keyManagement.getSecretCreationFee(params);
const txIntent = keyManagement.buildCreateSecretTx({
  chainId: 8453,
  controllerAddress: sdk.getControllerAddress(8453),
  fee,
});

// Set delegate
const txIntent = keyManagement.buildSetDelegateTx({
  chainId: 8453,
  controllerAddress: sdk.getControllerAddress(8453),
  secretId: 123n,
  newDelegate: '0xDelegate...',
});

// Remove delegate
const txIntent = keyManagement.buildRemoveDelegationTx({ ... });

// Transfer ownership (irreversible!)
const txIntent = keyManagement.buildTransferSecretTx({
  chainId: 8453,
  controllerAddress: sdk.getControllerAddress(8453),
  secretId: 123n,
  newOwner: '0xNewOwner...',
});
```

#### Event Parsing

```typescript
const receipt = await provider.waitForTransaction(hash);
const secretId = keyManagement.extractSecretIdFromReceipt(receipt.logs);

// Parse individual event logs
const created = keyManagement.parseSecretCreatedLog(log);
const synced = keyManagement.parseSecretSyncedLog(log);
const delegateUpdated = keyManagement.parseDelegateUpdatedLog(log);
```

---

### blackbox.publicKey Namespace

Fetch the ML-KEM-768 public key for a secret from Blackbox (not from IPFS / `publicKeyCid`).

```typescript
import { blackbox } from 'cifer-sdk';

// Preferred: unsigned GET (no signer/session)
const { publicKey } = await blackbox.publicKey.fetchSecretPublicKey({
  chainId: 8453,
  secretId: 123n,
  blackboxUrl: sdk.blackboxUrl,
});
// Returns: { chainId, secretId, publicKey } — publicKey is base64 ML-KEM-768

// Web2 (chainId = -1 filled automatically; no session):
const { publicKey: web2Key } = await web2.blackbox.publicKey.fetchSecretPublicKey({
  secretId: 42,
  blackboxUrl: sdk.blackboxUrl,
});

// Deprecated: signed POST (legacy compatibility)
const { publicKey: legacyKey } = await blackbox.publicKey.getSecretPublicKey({
  chainId: 8453,
  secretId: 123n,
  signer,
  readClient: sdk.readClient,
  blackboxUrl: sdk.blackboxUrl,
});
```

Auth data string format for the deprecated signed POST matches file operations: `chainId_secretId_signer_blockNumber`.

---

### blackbox.payload Namespace

Encrypt and decrypt short messages (< 16KB).

#### Encrypt

```typescript
const encrypted = await blackbox.payload.encryptPayload({
  chainId: 8453,
  secretId: 123n,
  plaintext: 'My secret message',
  signer,
  readClient: sdk.readClient,
  blackboxUrl: sdk.blackboxUrl,
  outputFormat: 'hex', // or 'base64'
});

// Returns: { cifer: string, encryptedMessage: string }
```

#### Decrypt

```typescript
const decrypted = await blackbox.payload.decryptPayload({
  chainId: 8453,
  secretId: 123n,
  encryptedMessage: encrypted.encryptedMessage,
  cifer: encrypted.cifer,
  signer, // Must be owner or delegate
  readClient: sdk.readClient,
  blackboxUrl: sdk.blackboxUrl,
  inputFormat: 'hex',
});

// Returns: { decryptedMessage: string }
```

---

### blackbox.files Namespace

Encrypt and decrypt large files using async jobs.

```typescript
// Start encryption job
const job = await blackbox.files.encryptFile({
  chainId: 8453,
  secretId: 123n,
  file: myFile,
  signer,
  readClient: sdk.readClient,
  blackboxUrl: sdk.blackboxUrl,
});
// Returns: { jobId: string, message: string }

// Start decryption job
const job = await blackbox.files.decryptFile({ ... });

// Decrypt from existing encrypt job
const job = await blackbox.files.decryptExistingFile({
  chainId: 8453,
  secretId: 123n,
  encryptJobId: previousJobId,
  signer,
  readClient: sdk.readClient,
  blackboxUrl: sdk.blackboxUrl,
});
```

---

### blackbox.jobs Namespace

Manage async file jobs.

```typescript
// Get job status
const status = await blackbox.jobs.getStatus(jobId, sdk.blackboxUrl);
// Returns: { id, type, status, progress, secretId, chainId, ... }

// Poll until complete
const finalStatus = await blackbox.jobs.pollUntilComplete(
  jobId,
  sdk.blackboxUrl,
  {
    intervalMs: 2000,
    maxAttempts: 120,
    onProgress: (job) => console.log(`Progress: ${job.progress}%`),
  }
);

// Download result (encrypt jobs: no auth, decrypt jobs: auth required)
const blob = await blackbox.jobs.download(jobId, {
  blackboxUrl: sdk.blackboxUrl,
  // For decrypt jobs, also provide:
  chainId: 8453,
  secretId: 123n,
  signer,
  readClient: sdk.readClient,
});

// List jobs for wallet
const result = await blackbox.jobs.list({
  chainId: 8453,
  signer,
  readClient: sdk.readClient,
  blackboxUrl: sdk.blackboxUrl,
});

// Get data consumption stats
const stats = await blackbox.jobs.dataConsumption({
  chainId: 8453,
  signer,
  readClient: sdk.readClient,
  blackboxUrl: sdk.blackboxUrl,
});

// Delete a job (mark for cleanup)
await blackbox.jobs.deleteJob(jobId, {
  blackboxUrl: sdk.blackboxUrl,
  chainId: 8453,
  secretId: 123n,
  signer,
  readClient: sdk.readClient,
});
```

---

### commitments Namespace

Store and retrieve encrypted data on-chain.

The commitment pattern:
1. Only hashes stored in contract storage (gas efficient)
2. Full encrypted bytes emitted in events
3. Retrieve from logs using block number from metadata

```typescript
// Check if commitment exists
const exists = await commitments.ciferDataExists(params, dataId);

// Get metadata
const metadata = await commitments.getCIFERMetadata(params, dataId);
// Returns: { secretId, storedAtBlock, ciferHash, encryptedMessageHash }

// Fetch encrypted data from logs
const data = await commitments.fetchCommitmentFromLogs({
  chainId: 8453,
  contractAddress: '0x...',
  dataId: dataKey,
  storedAtBlock: metadata.storedAtBlock,
  readClient: sdk.readClient,
});
// Returns: { cifer, encryptedMessage, ciferHash, encryptedMessageHash }

// Verify integrity
const result = commitments.verifyCommitmentIntegrity(data, metadata);

// Verify and throw on failure
commitments.assertCommitmentIntegrity(data, metadata);

// Validate before storing (throws on invalid sizes)
commitments.validateForStorage(cifer, encryptedMessage);

// Build store transaction
const txIntent = commitments.buildStoreCommitmentTx({
  chainId: 8453,
  contractAddress: '0xYourContract...',
  storeFunction: {
    type: 'function',
    name: 'store',
    inputs: [
      { name: 'key', type: 'bytes32' },
      { name: 'encryptedMessage', type: 'bytes' },
      { name: 'cifer', type: 'bytes' },
    ],
  },
  args: {
    key: dataKey,
    secretId: 123n,
    encryptedMessage: encrypted.encryptedMessage,
    cifer: encrypted.cifer,
  },
  validate: true, // optional, default: true — validate sizes before building tx
});
```

**Constants**:
- `CIFER_ENVELOPE_BYTES = 1104` (fixed cifer size)
- `MAX_PAYLOAD_BYTES = 16384` (16KB max payload)

---

### flows Namespace

High-level orchestrated operations.

Flows support two modes:
- **plan**: Returns a plan describing steps (dry run)
- **execute**: Actually performs the operations

#### Flow Context

```typescript
const ctx = {
  signer: SignerAdapter,
  readClient: ReadClient,
  blackboxUrl: string,
  chainId: number,
  controllerAddress?: Address,
  txExecutor?: (intent: TxIntent) => Promise<TxExecutionResult>,
  pollingStrategy?: { intervalMs: number, maxAttempts: number },
  logger?: (message: string) => void,
  abortSignal?: AbortSignal,
};
```

#### Create Secret and Wait

```typescript
const result = await flows.createSecretAndWaitReady({
  ...ctx,
  controllerAddress: sdk.getControllerAddress(8453),
  txExecutor: async (intent) => {
    const hash = await wallet.sendTransaction(intent);
    return { hash, waitReceipt: () => provider.waitForTransaction(hash) };
  },
});

if (result.success) {
  console.log('Secret ID:', result.data.secretId);
  // publicKeyCid is the readiness sentinel ('cifer'), not an IPFS CID
  console.log('Ready marker (publicKeyCid):', result.data.state.publicKeyCid);
}
```

#### Encrypt and Prepare Commit

```typescript
const result = await flows.encryptThenPrepareCommitTx(ctx, {
  secretId: 123n,
  plaintext: 'My secret data',
  key: dataKey,
  commitmentContract: '0x...',
  storeFunction: storeAbi, // optional — uses default if omitted
});

if (result.success) {
  await wallet.sendTransaction(result.data.txIntent);
}
```

#### Retrieve and Decrypt from Logs

```typescript
const result = await flows.retrieveFromLogsThenDecrypt(ctx, {
  secretId: 123n,
  dataId: dataKey,
  commitmentContract: '0x...',
  storedAtBlock: metadata.storedAtBlock, // optional — fetched if not provided
  skipIntegrityCheck: false,             // optional
});

if (result.success) {
  console.log('Decrypted:', result.data.decryptedMessage);
}
```

#### File Flows

```typescript
// Encrypt file flow
const result = await flows.encryptFileJobFlow(ctx, {
  secretId: 123n,
  file: myFile,
});
// Returns: { jobId, job, encryptedFile: Blob }

// Decrypt file flow
const result = await flows.decryptFileJobFlow(ctx, {
  secretId: 123n,
  file: ciferFile,
});
// Returns: { jobId, job, decryptedFile: Blob }

// Decrypt from existing encrypt job without re-uploading
const result = await flows.decryptExistingFileJobFlow(ctx, {
  secretId: 123n,
  encryptJobId: previousJobId,
});
// Returns: { jobId, job, decryptedFile: Blob }
```

---

### web2.auth.v2 Namespace

web2.auth v1 will be removed in March 2027. New code uses `web2.auth.v2`.

`login`, `verifyEmail`, and `resetPassword` return:

```typescript
interface CustodyKeyResult {
  principalId: string;
  publicKey: string; // lowercase 64-char hex
  privateKey: string; // lowercase 64-char hex Ed25519 seed
  nodeRegistrationStatus: 'complete' | 'partial' | 'failed' | 'pending';
}
```

The caller stores `privateKey` and builds the `Ed25519Signer` shown in the Web2 quick start. The SDK does not store the seed and does not open a session.

```typescript
const registered = await web2.auth.v2.register({
  email: 'user@example.com',
  password: 'securePassword123',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// { principalId, message } — an OTP is sent

await web2.auth.v2.resendOtp({
  email: 'user@example.com',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const verified = await web2.auth.v2.verifyEmail({
  email: 'user@example.com',
  otp: '123456',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// CustodyKeyResult. There is no later key-registration call.

const loggedIn = await web2.auth.v2.login({
  method: 'password',
  email: 'user@example.com',
  password: 'securePassword123',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const social = await web2.auth.v2.login({
  method: 'social',
  provider: 'google',
  token: googleIdToken,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const socialStillValid = await web2.auth.v2.verifySocial({
  provider: 'google',
  token: storedProviderToken,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// { valid: true, principalId }. No session and no custody key.

await web2.auth.v2.forgotPassword({
  email: 'user@example.com',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const reset = await web2.auth.v2.resetPassword({
  email: 'user@example.com',
  otp: '654321',
  newPassword: 'newSecurePassword456',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// reset.privateKey is the replacement seed. Replace the stored signer.

const deletion = await web2.auth.v2.deleteAccount({
  session,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// { success: true, message }. Requires a live session. Not a createClient method.
```

`provider` is `'google'`, `'facebook'`, or `'apple'`. Pass `email` on social login only when the app has one to check.

v2 has no separate key-registration call and no node-retry call. Social unlock uses `web2.auth.v2.verifySocial`. Password unlock stays on `web2.auth.verifyCredentials`. That check remains after the March 2027 v1 removal: `web2.auth.v2.register` still creates email and password accounts, and a social account can later set a password with forgot-password. `nodeRegistrationStatus` is a field on `CustodyKeyResult`. Account deletion is `web2.auth.v2.deleteAccount({ session, blackboxUrl })`. The other `web2.auth` v1 functions stay callable until the March 2027 removal.

### local Namespace

On-device helpers. They do not take a Blackbox URL, a secret id, or a session. Auth calls do not use them.

```typescript
import { local } from 'cifer-sdk';

const keys = await local.generateKeyPair();
const encrypted = await local.encryptPayload({
  publicKey: keys.publicKey,
  plaintext: 'My secret message',
});
const opened = await local.decryptPayload({
  privateKey: keys.privateKey,
  cifer: encrypted.cifer,
  encryptedMessage: encrypted.encryptedMessage,
});
```

`generateKeyPair` returns base64. The public key decodes to 1184 bytes and the private key decodes to 2400 bytes. `encryptPayload` defaults to hex. Pass `outputFormat: 'base64'` when wrapping base64 of a 32-byte data key, and pass `inputFormat: 'base64'` to decrypt that wrap. Guide: `docs-site/docs/guides/local-encryption.md`.

---

### web2.session Namespace

Create and manage Web2 sessions. Two modes available:

#### Managed Session (Recommended)

SDK manages session lifecycle with auto-renewal:

```typescript
const session = await web2.session.createManagedSession({
  principalId: 'your-uuid',
  ed25519Signer,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  ttl: 900, // seconds (default: 900 = 15 minutes)
});

// Session properties:
session.signer;         // SignerAdapter (ephemeral EOA)
session.sessionAddress; // EOA address
session.principalId;    // UUID
session.expiresAt;      // ISO 8601 timestamp
session.isManaged;      // true

// Auto-renew if near expiry (60s skew)
await session.ensureValid();

// Force renewal
await session.renew();
```

#### Existing Session Key (Advanced)

Wrap a pre-existing session private key (e.g. from a TEE web front):

```typescript
const session = web2.session.useExistingSessionKey({
  sessionPrivateKey: '0xabc123...', // hex-encoded secp256k1 private key
  principalId: 'your-uuid',        // optional
});

// session.isManaged === false
// session.renew() throws Web2SessionError
// session.ensureValid() is a no-op
```

#### Session status

Ask the blackbox whether the session wallet is still active. This does not list secrets.

```typescript
const status = await web2.session.getSessionStatus({
  session,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// status.active === true
// status.expiresAt is the ISO expiry

// Or with a stored-session client:
const statusFromClient = await client.getSessionStatus();
```

A live session returns `{ success: true, active: true, principalId, sessionAddress, expiresAt }`. An inactive, expired, or unknown session throws `BlackboxError` (HTTP 403, `No active session for this address`).

---

### web2.secret Namespace

Create and list Web2 secrets.

```typescript
// Create a new secret
const result = await web2.secret.createSecret({
  session,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// Returns: { secretId: number }

// List all secrets for the principal
const list = await web2.secret.listSecrets({
  session,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// Returns: { success: boolean, secrets: Web2SecretInfo[] }
// Web2SecretInfo fields: secretId, ownerPrincipalId, delegatePrincipalId,
// isSyncing, clusterId, secretType, publicKeyCid, createdAt, updatedAt.
// publicKeyCid is the readiness sentinel ('cifer'), not an IPFS CID.
```

---

### web2.delegate Namespace

Set or remove delegates on Web2 secrets.

```typescript
// Set a delegate
await web2.delegate.setDelegate({
  session,
  secretId: 42,
  delegatePrincipalId: 'delegate-principal-uuid',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

// Remove a delegate (empty string)
await web2.delegate.setDelegate({
  session,
  secretId: 42,
  delegatePrincipalId: '',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```

---

### web2.permit Namespace

Request permits for key rotation, ownership transfer, or delegation changes.

**V2 (SDK 0.5.4+):** always sends `requestId` (lowercase UUIDv4) and, for transfer/delegate,
an 8-part session string:
`-1_<secretId>_<sessionAddress>_<timestamp>_permit_<requestId>_<action>_<payloadDigest>`.
`payload` is sent as the exact compact JSON string hashed for `payloadDigest`.
Do not hand-roll the old 4-part `/web2/permit` body — use `web2.permit.requestPermit()`.

Optional `requestId` on params enables exact replay; otherwise the SDK generates one.

```typescript
// Key rotation (email+password, no session needed)
const result = await web2.permit.requestPermit({
  action: 'rotate',
  email: 'user@example.com',
  password: 'securePassword123',
  payload: { newPublicKey: '...' },
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
// Returns: { permitId: string, ... }

// Transfer ownership (session required)
const result = await web2.permit.requestPermit({
  action: 'transfer',
  session,
  secretId: 42,
  payload: { newOwnerPrincipalId: 'new-owner-uuid' },
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

// Delegate permit (session required); reuse requestId for crash-safe retries
const requestId = crypto.randomUUID();
const result = await web2.permit.requestPermit({
  action: 'delegate',
  session,
  secretId: 42,
  payload: { delegatePrincipalId: 'delegate-uuid' },
  requestId,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});
```

---

### web2.transmission Namespace

Schedule one automatic ownership transfer of a Web2 secret. SDK 0.6.0+.

The session signs. Blackbox coordinates five nodes. The SDK does not confirm, release, execute, poll, or email. HTTP 200 with `success: false` is returned. Read `success`. Do not treat a false result as pending.

Signed change string:

`-1_<secretId>_<sessionAddress>_<timestamp>_transmission_<requestId>_<action>_<payloadDigest>`

`requestId` is a lowercase UUIDv4, generated when omitted. Reuse it only to read the stored result of that same body. `payload` is the compact JSON string that was hashed.

`blockNumberAt({ unixTimestamp, blackboxUrl, rpcUrl?, blockTimeSeconds?, fetch? })` estimates a future Base block (chain 8453) for `at_block` and `on_consent_at_block`. Pass unix **seconds** (`Math.floor(Date.now() / 1000) + offset`). A value at or above `10_000_000_000` is milliseconds and throws `Web2AuthError`. The helper reads `GET /healthz`: `serverTime` is the clock, and while `chainStatus["8453"].isWsLive` it uses `lastKnownBlockNumber`. When the socket is down it reads `eth_blockNumber` from the Base `rpcUrl` on `/healthz`, or from a caller `rpcUrl` after `eth_chainId` is 8453. It returns the first block at or after `unixTimestamp`, strictly after the current head. Default step is `BASE_BLOCK_TIME_SECONDS` (2). A missing `blackboxUrl` throws `ConfigError`. This function is on `web2.transmission`, not on `web2.createClient()`. It still needs the SDK `applicationKey` configured first.

Setup key order:

- `at_block`: `blockNumber`, `protocol`, `recipientPrincipalId`
- `on_consent`: `consentees`, `protocol`, `recipientPrincipalId`, `threshold`
- `on_consent_at_block`: `blockNumber`, `consentees`, `protocol`, `recipientPrincipalId`, `threshold`

```typescript
const blockNumber = await web2.transmission.blockNumberAt({
  unixTimestamp: Math.floor(Date.now() / 1000) + 3600,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const result = await web2.transmission.setupTransmission({
  session,
  secretId: 42,
  protocol: 'at_block',
  recipientPrincipalId: 'recipient-uuid',
  blockNumber,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

if (!result.success) {
  throw new Error(result.error ?? 'transmission setup failed');
}

await web2.transmission.cancelTransmission({
  session,
  secretId: 42,
  transmissionId: result.transmissionId,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

await web2.transmission.approveTransmission({
  session: consenteeSession,
  secretId: 42,
  transmissionId: result.transmissionId,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

await web2.transmission.withdrawTransmission({
  session: consenteeSession,
  secretId: 42,
  transmissionId: result.transmissionId,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

const pending = await web2.transmission.listTransmissions({ session, blackboxUrl });
const one = await web2.transmission.getTransmission({ session, secretId: 42, blackboxUrl });
const history = await web2.transmission.listTransmissionHistory({ session, blackboxUrl });
const consent = await web2.transmission.listConsentTransmissions({ session, blackboxUrl });
const incoming = await web2.transmission.listIncomingTransmissions({ session, blackboxUrl });
const usage = await web2.transmission.getTransmissionUsage({ session, blackboxUrl });
```

`listTransmissions` is pending setups by this caller. `getTransmission` is `{ transmission: TransmissionView | null }`. History includes executed and cancelled and accepts an optional `secretId`. Consent rows include `callerApproved`. Incoming rows name this caller as recipient. Usage returns `period_start` and `period_end` unchanged.

`outcome: "pending"` means Blackbox accepted the change. A later read shows `executed` or `cancelled`. While a transmission is pending, a transfer permit for that secret fails on Blackbox. Delegate changes stay allowed.

Invalid `secretId`, recipient, consentees, threshold, `requestId`, or empty `transmissionId` throws `Web2AuthError` and does not call fetch. Non-OK HTTP throws `BlackboxError`.

---

### web2.principal Namespace

Look up principals by email.

```typescript
const principal = await web2.principal.getByEmail(
  'colleague@example.com',
  'https://blackbox.cifersecurity.com:3010',
);
// Returns: { principalId: string, emailHex: string }
```

---

### web2.blackbox Namespace

Session-first wrappers around the core `blackbox.*` functions. Automatically fills `chainId = -1` and uses the session signer. Calls `session.ensureValid()` before each request.

#### web2.blackbox.publicKey

```typescript
// Preferred: unsigned GET (no session)
const { publicKey } = await web2.blackbox.publicKey.fetchSecretPublicKey({
  secretId: 42,
  blackboxUrl: sdk.blackboxUrl,
});
// Returns: { chainId: -1, secretId, publicKey } — base64 ML-KEM-768 from Blackbox

// Deprecated: signed POST with session auth
const { publicKey: legacyKey } = await web2.blackbox.publicKey.getSecretPublicKey({
  session,
  secretId: 42,
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});
```

#### web2.blackbox.payload

```typescript
// Encrypt
const encrypted = await web2.blackbox.payload.encryptPayload({
  session,
  secretId: 42,
  plaintext: 'Hello, Web2!',
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  readClient: sdk.readClient,
  outputFormat: 'hex', // optional, default: 'hex'
});
// Returns: { cifer: string, encryptedMessage: string }

// Decrypt
const decrypted = await web2.blackbox.payload.decryptPayload({
  session,
  secretId: 42,
  encryptedMessage: encrypted.encryptedMessage,
  cifer: encrypted.cifer,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  readClient: sdk.readClient,
  inputFormat: 'hex', // optional
});
// Returns: { decryptedMessage: string }
```

#### web2.blackbox.files

```typescript
// Encrypt file
const job = await web2.blackbox.files.encryptFile({
  session,
  secretId: 42,
  file: myFile,
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});
// Returns: { jobId: string, message: string }

// Decrypt file
const job = await web2.blackbox.files.decryptFile({
  session,
  secretId: 42,
  file: encryptedFile,
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});

// Decrypt from existing encrypt job
const job = await web2.blackbox.files.decryptExistingFile({
  session,
  secretId: 42,
  encryptJobId: previousJobId,
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});
```

#### web2.blackbox.jobs

```typescript
// These are re-exported from core (no session needed):
const status = await web2.blackbox.jobs.getStatus(jobId, sdk.blackboxUrl);
const final = await web2.blackbox.jobs.pollUntilComplete(jobId, sdk.blackboxUrl, {
  onProgress: (job) => console.log(`${job.progress}%`),
});

// These require a session:
const blob = await web2.blackbox.jobs.download(jobId, {
  session,
  secretId: 42,
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});

await web2.blackbox.jobs.deleteJob(jobId, {
  session,
  secretId: 42,
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});

const jobs = await web2.blackbox.jobs.list({
  session,
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
  includeExpired: false,
});

const stats = await web2.blackbox.jobs.dataConsumption({
  session,
  blackboxUrl: sdk.blackboxUrl,
  readClient: sdk.readClient,
});
```

---

### web2.createClient Factory

Stateful client that stores session, `blackboxUrl`, and `readClient` so you don't pass them on every call.

```typescript
import { web2 } from 'cifer-sdk';

const client = web2.createClient({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  readClient: sdk.readClient,
});

// Session is auto-stored after creation
await client.createManagedSession({
  principalId: 'your-uuid',
  ed25519Signer,
});

// No need to pass session or blackboxUrl!
const secret = await client.createSecret();

const encrypted = await client.payload.encryptPayload({
  secretId: secret.secretId,
  plaintext: 'Hello!',
});

const decrypted = await client.payload.decryptPayload({
  secretId: secret.secretId,
  encryptedMessage: encrypted.encryptedMessage,
  cifer: encrypted.cifer,
});

// Other client methods:
await client.listSecrets();
await client.setDelegate({ secretId: 42, delegatePrincipalId: 'uuid' });
await client.getByEmail('colleague@example.com');
client.setSession(anotherSession); // manually replace stored session
```

The `Web2Client` interface provides: `session`, `blackboxUrl`, `readClient`, `createManagedSession()`, `useExistingSessionKey()`, `setSession()`, `getSessionStatus()`, `createSecret()`, `listSecrets()`, `setDelegate()`, `requestPermit()`, `setupTransmission()`, `cancelTransmission()`, `approveTransmission()`, `withdrawTransmission()`, `listTransmissions()`, `getTransmission()`, `listTransmissionHistory()`, `listConsentTransmissions()`, `listIncomingTransmissions()`, `getTransmissionUsage()`, `getByEmail()`, `payload.*`, `publicKey.*`, `files.*`, `jobs.*`.

---

## Error Handling

All SDK errors extend `CiferError` with typed subclasses:

```
CiferError
├── ConfigError (code: CONFIG_ERROR)
│   ├── DiscoveryError
│   └── ChainNotSupportedError
├── AuthError (code: AUTH_ERROR)
│   ├── SignatureError
│   ├── BlockStaleError
│   └── SignerMismatchError
├── BlackboxError (code: BLACKBOX_ERROR)
│   ├── EncryptionError
│   ├── DecryptionError
│   ├── JobError
│   └── SecretNotReadyError
├── KeyManagementError (code: KEY_MANAGEMENT_ERROR)
│   ├── SecretNotFoundError
│   └── NotAuthorizedError
├── CommitmentsError (code: COMMITMENTS_ERROR)
│   ├── CommitmentNotFoundError
│   ├── IntegrityError
│   ├── InvalidCiferSizeError
│   └── PayloadTooLargeError
├── Web2Error (code: WEB2_ERROR)
│   ├── Web2SessionError (session expired, cannot renew)
│   └── Web2AuthError (registration, OTP, password errors)
└── FlowError (code: FLOW_ERROR)
    ├── FlowAbortedError
    └── FlowTimeoutError
```

### Type Guards

```typescript
import {
  isCiferError,
  isBlockStaleError,
  isSecretNotReadyError,
  isWeb2Error,
  isWeb2SessionError,
  SecretNotFoundError,
  SecretNotReadyError,
  CommitmentNotFoundError,
} from 'cifer-sdk';
```

### Error Handling Example

```typescript
try {
  await blackbox.payload.encryptPayload({ ... });
} catch (error) {
  if (isBlockStaleError(error)) {
    console.log('RPC returning stale blocks');
  } else if (error instanceof SecretNotReadyError) {
    console.log('Wait for secret to sync');
  } else if (error instanceof SecretNotFoundError) {
    console.log('Secret not found:', error.secretId);
  } else if (error instanceof CommitmentNotFoundError) {
    console.log('No data for key:', error.dataId);
  } else if (isWeb2SessionError(error)) {
    console.log('Web2 session expired or cannot renew');
  } else if (isWeb2Error(error)) {
    console.log('Web2 error:', error.message);
  } else if (isCiferError(error)) {
    console.log('CIFER error:', error.code, error.message);
  } else {
    throw error;
  }
}
```

### Common Scenarios

| Error | Cause | Solution |
|-------|-------|----------|
| "Block number is too old" | RPC issues | SDK auto-retries 3x; check RPC reliability; minimize delay between signing and API call |
| "Secret is syncing" | Key generation in progress | Wait 30-60s; use `isSecretReady()` or `createSecretAndWaitReady` flow |
| "Principal already owns the maximum of 30 secrets" | Web2 `createSecret()` refused because the principal owns 30 secrets | Catch `SecretOwnershipLimitError`. Transfers and transmissions can still change ownership |
| "Signature verification failed" | Wrong signing method | Use EIP-191 `personal_sign` (not `eth_sign` or typed data) |
| "Not authorized" | Not owner/delegate | Check with `isAuthorized()` |
| "No active Web2 session" | Session not created or expired | Call `createManagedSession()` or pass session explicitly |
| "Web2 session expired" | Existing-key session cannot renew | Recreate session externally |
| "OTP verification failed" | Invalid or expired OTP | Use `resendOtp()` and try again |

---

## Complete Examples

### Browser: Encrypt/Decrypt Message

```typescript
import { createCiferSdk, Eip1193SignerAdapter, blackbox } from 'cifer-sdk';

async function encryptDecryptExample() {
  const sdk = await createCiferSdk({
    blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
    applicationKey: 'ck_your_organization_key',
  });
  const signer = new Eip1193SignerAdapter(window.ethereum);
  
  const chainId = 8453;
  const secretId = 123n;
  
  // Encrypt
  const encrypted = await blackbox.payload.encryptPayload({
    chainId,
    secretId,
    plaintext: 'Hello, CIFER!',
    signer,
    readClient: sdk.readClient,
    blackboxUrl: sdk.blackboxUrl,
  });
  
  // Decrypt
  const decrypted = await blackbox.payload.decryptPayload({
    chainId,
    secretId,
    encryptedMessage: encrypted.encryptedMessage,
    cifer: encrypted.cifer,
    signer,
    readClient: sdk.readClient,
    blackboxUrl: sdk.blackboxUrl,
  });
  
  console.log('Decrypted:', decrypted.decryptedMessage);
}
```

### Create Secret and Wait

```typescript
import { createCiferSdk, Eip1193SignerAdapter, flows } from 'cifer-sdk';

async function createSecretExample() {
  const sdk = await createCiferSdk({
    blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
    applicationKey: 'ck_your_organization_key',
  });
  const signer = new Eip1193SignerAdapter(window.ethereum);

  const result = await flows.createSecretAndWaitReady({
    signer,
    readClient: sdk.readClient,
    blackboxUrl: sdk.blackboxUrl,
    chainId: 8453,
    controllerAddress: sdk.getControllerAddress(8453),
    txExecutor: async (intent) => {
      const hash = await window.ethereum.request({
        method: 'eth_sendTransaction',
        params: [{
          to: intent.to,
          data: intent.data,
          value: intent.value ? `0x${intent.value.toString(16)}` : undefined,
        }],
      });
      return {
        hash,
        waitReceipt: async () => {
          while (true) {
            const receipt = await window.ethereum.request({
              method: 'eth_getTransactionReceipt',
              params: [hash],
            });
            if (receipt) return receipt;
            await new Promise(r => setTimeout(r, 2000));
          }
        },
      };
    },
    logger: console.log,
  });

  if (result.success) {
    console.log('Created secret:', result.data.secretId);
    // publicKeyCid is the readiness sentinel ('cifer'), not an IPFS CID
    console.log('Ready marker (publicKeyCid):', result.data.state.publicKeyCid);
  } else {
    console.error('Failed:', result.error);
  }
}
```

### Store and Retrieve On-Chain

```typescript
import { createCiferSdk, Eip1193SignerAdapter, flows } from 'cifer-sdk';

async function onChainExample() {
  const sdk = await createCiferSdk({
    blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
    applicationKey: 'ck_your_organization_key',
  });
  const signer = new Eip1193SignerAdapter(window.ethereum);

  const ctx = {
    signer,
    readClient: sdk.readClient,
    blackboxUrl: sdk.blackboxUrl,
    chainId: 8453,
  };

  const secretId = 123n;
  const dataKey = '0x' + '1234'.repeat(16);
  const commitmentContract = '0xYourContract...';

  const encryptResult = await flows.encryptThenPrepareCommitTx(ctx, {
    secretId,
    plaintext: 'Stored on-chain',
    key: dataKey,
    commitmentContract,
  });

  if (encryptResult.success) {
    await wallet.sendTransaction(encryptResult.data.txIntent);
  }

  const decryptResult = await flows.retrieveFromLogsThenDecrypt(ctx, {
    secretId,
    dataId: dataKey,
    commitmentContract,
  });

  if (decryptResult.success) {
    console.log('Retrieved:', decryptResult.data.decryptedMessage);
  }
}
```

### Node.js Server-Side

```typescript
import { createCiferSdk, RpcReadClient, blackbox, type SignerAdapter } from 'cifer-sdk';
import { Wallet } from 'ethers';

async function serverSideExample() {
  const readClient = new RpcReadClient({
    rpcUrlByChainId: {
      8453: 'https://mainnet.base.org',
    },
  });
  
  const sdk = await createCiferSdk({
    blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
    applicationKey: 'ck_your_organization_key',
    readClient,
  });
  
  const wallet = new Wallet(process.env.PRIVATE_KEY);
  const signer: SignerAdapter = {
    async getAddress() { return wallet.address; },
    async signMessage(message) { return wallet.signMessage(message); },
  };
  
  const encrypted = await blackbox.payload.encryptPayload({
    chainId: 8453,
    secretId: 123n,
    plaintext: 'Server-side encryption',
    signer,
    readClient: sdk.readClient,
    blackboxUrl: sdk.blackboxUrl,
  });
  
  console.log('Encrypted on server:', encrypted);
}
```

### File Encryption with Progress

```typescript
import { createCiferSdk, Eip1193SignerAdapter, blackbox } from 'cifer-sdk';

async function fileEncryptionExample() {
  const sdk = await createCiferSdk({
    blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
    applicationKey: 'ck_your_organization_key',
  });
  const signer = new Eip1193SignerAdapter(window.ethereum);
  
  const file = document.getElementById('fileInput').files[0];
  
  // Start job
  const job = await blackbox.files.encryptFile({
    chainId: 8453,
    secretId: 123n,
    file,
    signer,
    readClient: sdk.readClient,
    blackboxUrl: sdk.blackboxUrl,
  });
  
  // Poll with progress
  const finalStatus = await blackbox.jobs.pollUntilComplete(
    job.jobId,
    sdk.blackboxUrl,
    {
      onProgress: (status) => console.log(`Progress: ${status.progress}%`),
    }
  );
  
  if (finalStatus.status === 'completed') {
    const encryptedBlob = await blackbox.jobs.download(job.jobId, {
      blackboxUrl: sdk.blackboxUrl,
    });
    
    // Download file
    const url = URL.createObjectURL(encryptedBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'encrypted.cifer';
    a.click();
  }
}
```

### Web2: Email Registration + Encrypt/Decrypt

```typescript
import { createCiferSdk, web2 } from 'cifer-sdk';
import * as ed from '@noble/ed25519';

async function web2Example() {
  const blackboxUrl = 'https://blackbox.cifersecurity.com:3010';

  // Initialize SDK (for readClient)
  const sdk = await createCiferSdk({
    blackboxUrl,
    applicationKey: 'ck_your_organization_key',
  });

  function hexToBytes(hex: string): Uint8Array {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }

  await web2.auth.v2.register({
    email: 'user@example.com',
    password: 'securePassword123',
    blackboxUrl,
  });

  const verified = await web2.auth.v2.verifyEmail({
    email: 'user@example.com',
    otp: '123456',
    blackboxUrl,
  });

  const seed = hexToBytes(verified.privateKey);
  const publicKey = await ed.getPublicKeyAsync(seed);
  const ed25519Signer = {
    async sign(message: Uint8Array) { return ed.signAsync(message, seed); },
    getPublicKey() { return publicKey; },
  };

  // --- Session ---
  const session = await web2.session.createManagedSession({
    principalId: verified.principalId,
    ed25519Signer,
    blackboxUrl,
  });

  // --- Create secret ---
  const secret = await web2.secret.createSecret({ session, blackboxUrl });

  // --- Encrypt ---
  const encrypted = await web2.blackbox.payload.encryptPayload({
    session,
    secretId: secret.secretId,
    plaintext: 'Hello from Web2!',
    blackboxUrl,
    readClient: sdk.readClient,
  });

  // --- Decrypt ---
  const decrypted = await web2.blackbox.payload.decryptPayload({
    session,
    secretId: secret.secretId,
    encryptedMessage: encrypted.encryptedMessage,
    cifer: encrypted.cifer,
    blackboxUrl,
    readClient: sdk.readClient,
  });

  console.log('Decrypted:', decrypted.decryptedMessage);
  // Output: "Hello from Web2!"
}
```

### Web2: Using the Client Factory

```typescript
import { createCiferSdk, web2 } from 'cifer-sdk';

async function web2ClientExample() {
  const sdk = await createCiferSdk({
    blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
    applicationKey: 'ck_your_organization_key',
  });

  // Create stateful client
  const client = web2.createClient({
    blackboxUrl: sdk.blackboxUrl,
    readClient: sdk.readClient,
  });

  // Create session (auto-stored in client)
  await client.createManagedSession({
    principalId: 'your-uuid',
    ed25519Signer,
  });

  // All calls auto-use stored session + blackboxUrl + readClient
  const secret = await client.createSecret();

  const encrypted = await client.payload.encryptPayload({
    secretId: secret.secretId,
    plaintext: 'Simplified Web2 API!',
  });

  const decrypted = await client.payload.decryptPayload({
    secretId: secret.secretId,
    encryptedMessage: encrypted.encryptedMessage,
    cifer: encrypted.cifer,
  });

  console.log('Decrypted:', decrypted.decryptedMessage);
}
```

---

## Type Definitions

```typescript
type Address = `0x${string}`;
type Bytes32 = `0x${string}`;
type Hex = `0x${string}`;
type ChainId = number;
type SecretId = bigint;
type OutputFormat = 'hex' | 'base64';
type InputFormat = 'hex' | 'base64';
type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'expired';
type JobType = 'encrypt' | 'decrypt';

interface SignerAdapter {
  getAddress(): Promise<Address>;
  signMessage(message: string): Promise<Hex>;
  sendTransaction?(txRequest: TxIntent): Promise<TxExecutionResult>;
}

interface ReadClient {
  getBlockNumber(chainId: ChainId): Promise<number>;
  getLogs(chainId: ChainId, filter: LogFilter): Promise<Log[]>;
  call?(chainId: ChainId, callRequest: CallRequest): Promise<Hex>;
}

interface TxIntent {
  chainId: ChainId;
  to: Address;
  data: Hex;
  value?: bigint;
}

interface TxIntentWithMeta extends TxIntent {
  description: string;
  functionName: string;
  args?: Record<string, unknown>;
}

interface TxExecutionResult {
  hash: Hex;
  waitReceipt: () => Promise<TransactionReceipt>;
}

interface SecretState {
  owner: Address;
  delegate: Address;
  isSyncing: boolean;
  clusterId: number;
  secretType: number;
  /** Legacy name. Readiness sentinel ('cifer'), not an IPFS CID. Real key: blackbox.publicKey.fetchSecretPublicKey() */
  publicKeyCid: string;
}

interface CIFERMetadata {
  secretId: bigint;
  storedAtBlock: number;
  ciferHash: Bytes32;
  encryptedMessageHash: Bytes32;
}

interface CommitmentData {
  cifer: Hex;
  encryptedMessage: Hex;
  ciferHash: Bytes32;
  encryptedMessageHash: Bytes32;
}

interface JobInfo {
  id: string;
  type: JobType;
  status: JobStatus;
  progress: number;
  secretId: number;
  chainId: ChainId;
  createdAt: number;
  completedAt?: number;
  expiredAt?: number;
  error?: string;
  resultFileName?: string;
  ttl: number;
  originalSize?: number;
  signerPrincipalId?: string | null;        // Web2 principalId of job initiator (null for Web3)
  secretOwnerPrincipalId?: string | null;   // Web2 principalId of secret owner (null for Web3)
}

interface FlowContext {
  signer: SignerAdapter;
  readClient: ReadClient;
  blackboxUrl: string;
  chainId: ChainId;
  controllerAddress?: Address;
  txExecutor?: (intent: TxIntent) => Promise<TxExecutionResult>;
  pollingStrategy?: PollingStrategy;
  logger?: (message: string) => void;
  abortSignal?: AbortSignal;
  fetch?: typeof fetch;
}

interface FlowResult<T> {
  success: boolean;
  plan: FlowPlan;
  data?: T;
  error?: Error;
  receipts?: TransactionReceipt[];
}

interface CiferSdkConfig {
  blackboxUrl?: string;
  /** Required. Sent as x-application-key on Blackbox requests. Blank throws ConfigError. */
  applicationKey: string;
  signer?: SignerAdapter;
  readClient?: ReadClient;
  chainOverrides?: Record<ChainId, Partial<ChainConfig>>;
  discoveryCacheTtlMs?: number;
  fetch?: typeof fetch;
  logger?: (message: string) => void;
}

// --- Web2 Types ---

const WEB2_CHAIN_ID = -1; // Sentinel chain ID for Web2 operations

interface Ed25519Signer {
  sign(message: Uint8Array): Promise<Uint8Array>;
  getPublicKey(): Uint8Array;
}

interface Web2Session {
  readonly principalId: string;       // UUID
  readonly sessionAddress: string;    // Session EOA address
  readonly expiresAt: string;         // ISO 8601 timestamp
  readonly signer: SignerAdapter;     // Ephemeral EOA signer
  readonly isManaged: boolean;        // true = auto-renew capable
  ensureValid(): Promise<void>;       // Check expiry, auto-renew if needed
  renew(): Promise<void>;             // Force renewal (managed only)
}

interface Web2ClientConfig {
  blackboxUrl: string;
  readClient?: ReadClient;
  fetch?: typeof fetch;
}

interface RegisterParams {
  email: string;
  password: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

interface RequestAccountDeletionParams {
  email: string;
  password: string;
  principalId: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

interface ConfirmAccountDeletionParams {
  email: string;
  otp: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

interface ConfirmAccountDeletionResult {
  success: true;
  message: string;
}

interface VerifyCredentialsParams {
  email: string;
  password: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

interface VerifyCredentialsResult {
  valid: true;
  principalId: string;
}

interface CreateManagedSessionParams {
  principalId: string;
  ed25519Signer: Ed25519Signer;
  blackboxUrl: string;
  ttl?: number; // seconds
  fetch?: typeof fetch;
}

interface CreateWeb2SecretParams {
  session: Web2Session;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

interface Web2SecretInfo {
  secretId: number;
  ownerPrincipalId: string;
  delegatePrincipalId: string | null;
  isSyncing: number;
  clusterId: number;
  secretType: number;
  /** Readiness sentinel ('cifer'), not an IPFS CID. */
  publicKeyCid: string;
  createdAt: string;
  updatedAt: string;
}

interface ListWeb2SecretsResult {
  success: boolean;
  secrets: Web2SecretInfo[];
}

interface SetWeb2DelegateParams {
  session: Web2Session;
  secretId: number | bigint;
  delegatePrincipalId: string;
  blackboxUrl: string;
  fetch?: typeof fetch;
}

interface RequestPermitParams {
  action: 'rotate' | 'transfer' | 'delegate';
  // For rotate: email, password, payload
  // For transfer/delegate: session, secretId, payload
  blackboxUrl: string;
}

type TransmissionProtocol = 'at_block' | 'on_consent' | 'on_consent_at_block';

interface BlockNumberAtParams {
  /** Unix seconds. Milliseconds (>= 10_000_000_000) throw Web2AuthError. */
  unixTimestamp: number;
  blackboxUrl: string;
  /** Used only when Base chainStatus reports isWsLive: false. Must be chain 8453. */
  rpcUrl?: string;
  /** @default 2 */
  blockTimeSeconds?: number;
  fetch?: typeof fetch;
}

interface TransmissionChangeResult {
  success: boolean;
  transmissionId: string;
  changeId: string;
  secretId: number;
  outcome?: 'pending' | 'cancelled'; // present when success is true
  error?: string;                    // present when success is false
}

interface TransmissionView {
  transmissionId: string;
  secretId: number;
  ownerPrincipalId: string;
  recipientPrincipalId: string;
  protocol: TransmissionProtocol;
  blockNumber: number | null;
  consentees: string[];
  threshold: number | null;
  action: string;
  state: string;
  outcome: 'pending' | 'executed' | 'cancelled' | null;
  acceptedAt: number | null;
  createdAt: number;
  callerApproved?: boolean;
}

interface TransmissionUsage {
  enabled: Record<TransmissionProtocol, boolean>;
  limits: Record<TransmissionProtocol, number>;
  used: Record<TransmissionProtocol, number>;
  period_start: number | null;
  period_end: number | null;
}

interface Web2Client {
  readonly session: Web2Session | null;
  readonly blackboxUrl: string;
  readonly readClient: ReadClient | undefined;
  createManagedSession(params): Promise<Web2Session>;
  useExistingSessionKey(params): Web2Session;
  setSession(session: Web2Session): void;
  getSessionStatus(params?): Promise<GetSessionStatusResult>;
  createSecret(params?): Promise<CreateWeb2SecretResult>;
  listSecrets(params?): Promise<ListWeb2SecretsResult>;
  setDelegate(params): Promise<SetWeb2DelegateResult>;
  requestPermit(params): Promise<RequestPermitResult>;
  setupTransmission(params): Promise<TransmissionChangeResult>;
  cancelTransmission(params): Promise<TransmissionChangeResult>;
  approveTransmission(params): Promise<TransmissionChangeResult>;
  withdrawTransmission(params): Promise<TransmissionChangeResult>;
  listTransmissions(params?): Promise<{ transmissions: TransmissionView[] }>;
  getTransmission(params): Promise<{ transmission: TransmissionView | null }>;
  listTransmissionHistory(params?): Promise<{ transmissions: TransmissionView[] }>;
  listConsentTransmissions(params?): Promise<{ transmissions: TransmissionView[] }>;
  listIncomingTransmissions(params?): Promise<{ transmissions: TransmissionView[] }>;
  getTransmissionUsage(params?): Promise<TransmissionUsage>;
  getByEmail(email, blackboxUrl?): Promise<PrincipalByEmailResult>;
  payload: { encryptPayload(params), decryptPayload(params) };
  publicKey: { fetchSecretPublicKey(params), getSecretPublicKey(params) /* deprecated */ };
  files: { encryptFile(params), decryptFile(params), decryptExistingFile(params) };
  jobs: { getStatus(), pollUntilComplete(), download(), deleteJob(), list(), dataConsumption() };
}
```

---

## Resources

- **Full AI Reference**: [`docs-site/static/llm.txt`](docs-site/static/llm.txt) — comprehensive plaintext reference (kept in sync with this skill)
- **npm**: [https://www.npmjs.com/package/cifer-sdk](https://www.npmjs.com/package/cifer-sdk)
- **GitHub**: [https://github.com/cifer-security/cifer-sdk](https://github.com/cifer-security/cifer-sdk)
- **Blackbox API**: `https://blackbox.cifersecurity.com:3010`
- **Supported Chain**: Base (8453)

---

*This skill enables AI agents to implement quantum-resistant encryption in blockchain applications using the CIFER SDK.*
