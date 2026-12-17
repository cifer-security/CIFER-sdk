---
sidebar_position: 5
---

# Core Concepts

Understanding the fundamental concepts of CIFER will help you build secure applications.

## Secrets

A **secret** is the core primitive in CIFER. Each secret represents an ML-KEM-768 key pair where:

- The **public key** is stored on IPFS and used for encryption
- The **private key** is split across an enclave cluster using threshold cryptography

```mermaid
graph LR
    subgraph Secret
        PK[Public Key]
        SK[Private Key Shards]
    end
    
    subgraph Storage
        IPFS[IPFS]
        E1[Enclave 1]
        E2[Enclave 2]
        E3[Enclave 3]
    end
    
    PK --> IPFS
    SK --> |Shard 1| E1
    SK --> |Shard 2| E2
    SK --> |Shard 3| E3
```

### Secret Lifecycle

1. **Creation**: User calls `createSecret()` on the SecretsController
2. **Syncing**: Enclave cluster generates keys and stores shards
3. **Ready**: Secret is ready when `isSyncing = false`
4. **Usage**: Owner/delegate can encrypt and decrypt

### Secret State

```typescript
interface SecretState {
  owner: Address;      // Can transfer, delegate, and decrypt
  delegate: Address;   // Can decrypt (zero address if none)
  isSyncing: boolean;  // True while key generation is in progress
  clusterId: number;   // Which enclave cluster holds the shards
  secretType: number;  // 1 = ML-KEM-768 (standard)
  publicKeyCid: string; // IPFS CID of the public key
}
```

## Authorization Model

CIFER uses a simple two-role authorization model. Encryption requires only a valid signature — **any wallet** can encrypt for any secret. Decryption and management operations are restricted by role:

| Role | Encrypt | Decrypt | Transfer | Set Delegate |
|------|---------|---------|----------|--------------|
| **Owner** | Yes | Yes | Yes | Yes |
| **Delegate** | Yes | Yes | No | No |
| **Any wallet** | Yes | No | No | No |

### Setting a Delegate

```typescript
const txIntent = keyManagement.buildSetDelegateTx({
  chainId,
  controllerAddress,
  secretId: 123n,
  newDelegate: '0xDelegateAddress...',
});
```

### Removing a Delegate

```typescript
const txIntent = keyManagement.buildRemoveDelegationTx({
  chainId,
  controllerAddress,
  secretId: 123n,
});
```

## Web2 Mode

CIFER also supports **Web2 mode** for applications that don't use blockchain wallets. Instead of connecting a wallet, users register with email + password and authenticate via Ed25519-signed sessions. web2.auth v1 will be removed in March 2027. Register, login, verify-email, reset, and delete go through `web2.auth.v2`. The seed in that result is what `createManagedSession` signs with. See [Account Management](/docs/guides/web2/authentication).

### WEB2_CHAIN_ID

Web2 mode uses the sentinel value `WEB2_CHAIN_ID = -1` instead of a real chain ID. This is set automatically by the `web2.blackbox.*` wrappers.

### Block Freshness in Web2

When `chainId = -1`, the SDK uses `Date.now()` (millisecond timestamp) instead of making an RPC call for block freshness. This means Web2 mode works without any blockchain RPC connection.

```typescript
// Web3: RPC call → eth_blockNumber → integer
// Web2: Date.now() → millisecond timestamp (no RPC needed)
```

A Web2 owner can also schedule one automatic ownership transfer with [`web2.transmission`](/docs/guides/web2/transmissions). That call uses the live session. It does not send a confirmation email. Execution remains pending until a later read shows `executed` or `cancelled`.

### Sessions

Web2 authentication uses **sessions** instead of wallet signatures:

1. An ephemeral secp256k1 keypair is generated (the "session key")
2. The session is authenticated with an Ed25519 signature
3. The session key signs blackbox requests (same EIP-191 format as wallets)
4. Sessions expire and can be auto-renewed

```typescript
import { web2 } from 'cifer-sdk';

// Create a managed session (auto-renews)
const session = await web2.session.createManagedSession({
  principalId: 'your-principal-uuid',
  ed25519Signer: myEd25519Signer,
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
});

// session.signer is a standard SignerAdapter — works with all blackbox functions
```

See the [Account Management](/docs/guides/web2/authentication) guide for the complete registration and session flow.

## Encryption Model

CIFER uses hybrid encryption combining:

1. **ML-KEM-768**: Post-quantum key encapsulation (1088-byte ciphertext)
2. **AES-256-GCM**: Symmetric encryption for the actual data

```mermaid
sequenceDiagram
    participant App
    participant Blackbox
    participant IPFS
    
    App->>Blackbox: encryptPayload(plaintext)
    Blackbox->>IPFS: Fetch public key
    IPFS-->>Blackbox: ML-KEM public key
    Blackbox->>Blackbox: ML-KEM encapsulate → shared secret
    Blackbox->>Blackbox: AES-GCM encrypt(plaintext, shared secret)
    Blackbox-->>App: { cifer, encryptedMessage }
```

### Output Format

| Field | Size | Description |
|-------|------|-------------|
| `cifer` | 1104 bytes | ML-KEM ciphertext (1088) + AES-GCM tag (16) |
| `encryptedMessage` | Variable | AES-GCM encrypted data (max 16KB) |

## Block Freshness

All blackbox API calls require a **recent block number** in the signed payload. This prevents replay attacks.

```typescript
// The SDK handles this automatically
const dataString = `${chainId}_${secretId}_${signer}_${blockNumber}_${plaintext}`;
const signature = await signer.signMessage(dataString);
```

### Freshness Window

- **Default**: ~100 blocks (~10 minutes on most chains)
- **Automatic retry**: SDK retries with fresh block on stale errors

### Handling Stale Blocks

```typescript
try {
  await blackbox.payload.encryptPayload({ ... });
} catch (error) {
  if (isBlockStaleError(error)) {
    // SDK already retried 3 times - this is a persistent issue
    console.log('Network or RPC issue - block numbers are stale');
  }
}
```

## On-Chain Commitments

Encrypted data can be stored on-chain using the "commitment" pattern:

1. **Storage**: Only hashes are stored on-chain (gas efficient)
2. **Data**: Full encrypted bytes are emitted in events
3. **Retrieval**: Fetch from logs using block number from metadata

```mermaid
graph TB
    subgraph Encrypt
        P[Plaintext] --> E[Encrypt]
        E --> C[cifer + encryptedMessage]
    end
    
    subgraph Store
        C --> TX[Store Transaction]
        TX --> |hashes| Storage[(Contract Storage)]
        TX --> |bytes| Events[(Event Logs)]
    end
    
    subgraph Retrieve
        Storage --> |block number| Q[Query Logs]
        Q --> Events
        Events --> |bytes| D[Decrypt]
        D --> P2[Plaintext]
    end
```

### Metadata Structure

```typescript
interface CIFERMetadata {
  secretId: bigint;           // Which secret was used
  storedAtBlock: number;      // Block where data was stored
  ciferHash: Bytes32;         // keccak256(cifer)
  encryptedMessageHash: Bytes32; // keccak256(encryptedMessage)
}
```

## Transaction Intents

The SDK uses the **transaction intent pattern** for all write operations:

```typescript
// SDK returns a description of the transaction
const txIntent = keyManagement.buildCreateSecretTx({
  chainId,
  controllerAddress,
  fee,
});

// You execute it with your preferred method
await wallet.sendTransaction(txIntent);
```

### Benefits

- **No wallet lock-in**: Works with any EIP-1193 provider
- **Full control**: You manage gas, nonce, and timing
- **Easy simulation**: Preview transactions before sending

### TxIntent Structure

```typescript
interface TxIntent {
  chainId: number;  // Target chain
  to: Address;      // Contract address
  data: Hex;        // Encoded calldata
  value?: bigint;   // Native token value (if payable)
}
```

## Discovery

The SDK can automatically fetch chain configuration:

```typescript
const sdk = await createCiferSdk({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
});

// Configuration is auto-discovered from /healthz
sdk.getSupportedChainIds(); // [8453, 11155111, ...]
sdk.getControllerAddress(8453); // '0x...'
sdk.getRpcUrl(8453); // 'https://...'
```

### Manual Configuration

For offline or private deployments:

```typescript
const sdk = createCiferSdkSync({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
  readClient: myReadClient,
  chainOverrides: {
    8453: {
      rpcUrl: 'https://my-rpc.example.com',
      secretsControllerAddress: '0x...',
    },
  },
});
```

## Debugging & Logging

The SDK **does not log to console by default**. Instead, it throws typed errors that you can catch and handle programmatically.

### Enabling Debug Logging

To see progress messages during SDK operations, pass a `logger` function:

```typescript
const sdk = await createCiferSdk({
  blackboxUrl: 'https://blackbox.cifersecurity.com:3010',
  applicationKey: 'ck_your_organization_key',
  logger: console.log, // Enable debug output
});
```

The logger receives messages like:
- `"Performing discovery..."`
- `"Discovery complete. Supported chains: 8453, 11155111"`
- `"Discovery refreshed"`

### Flow Context Logging

For flows, pass a logger in the context:

```typescript
const ctx = {
  signer,
  readClient,
  blackboxUrl,
  chainId,
  txExecutor,
  logger: (msg) => console.log(`[CIFER] ${msg}`), // Custom formatting
};

const result = await flows.createSecretAndWaitReady(ctx);
```

### Error Information

All SDK errors extend `CiferError` and include:

- **`code`**: Programmatic error code (e.g., `AUTH_ERROR`, `BLACKBOX_ERROR`)
- **`message`**: Human-readable description
- **`cause`**: Original underlying error (for error chaining)
- **Stack trace**: Preserved for debugging

```typescript
try {
  await blackbox.payload.encryptPayload({ ... });
} catch (error) {
  if (isCiferError(error)) {
    console.log('Code:', error.code);
    console.log('Message:', error.message);
    if (error.cause) {
      console.log('Caused by:', error.cause);
    }
  }
}
```

See the [Error Handling](#error-handling) sections in each guide for specific error types.

## Next Steps

- [Secret Management (Web3)](/docs/guides/web3/secret-management) - Create and manage secrets
- [Text Encryption (Web3)](/docs/guides/web3/text-encryption) - Encrypt and decrypt text payloads
- [On-Chain Commitments](/docs/guides/web3/commitments) - Store encrypted data on-chain
- [Account Management (Web2)](/docs/guides/web2/authentication) - Registration, keys, sessions, password recovery, and account deletion
- [Secret Management (Web2)](/docs/guides/web2/secret-management) - Create and manage secrets via API
- [Secret Transmissions (Web2)](/docs/guides/web2/transmissions) - Schedule one automatic ownership transfer
