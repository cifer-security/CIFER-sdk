import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const generatorPath = fileURLToPath(
  new URL('../scripts/generate-llm-txt.js', import.meta.url)
);

const generator = readFileSync(generatorPath, 'utf8');

function extractSection(startMarker: string, endMarker: string): string {
  expect(generator.split(startMarker)).toHaveLength(2);
  expect(generator.split(endMarker)).toHaveLength(2);

  const start = generator.indexOf(startMarker);
  const end = generator.indexOf(endMarker, start + startMarker.length);

  expect(end).toBeGreaterThan(start);

  return generator.slice(start, end);
}

function extractDocumentedMethodBlock(
  signature: string,
  followingSignature: string
): string {
  const block = extractSection(signature, followingSignature);
  const separatorIndex = block.indexOf('\n\n${SUB_SEPARATOR}');

  expect(separatorIndex).toBeGreaterThan(0);

  return block.slice(0, separatorIndex);
}

describe('LLM documentation generator content', () => {
  it('documents the exact Base mainnet definition in the Thirdweb example', () => {
    const thirdwebSection = extractSection(
      '--- Thirdweb ---',
      '--- Private Key (Server-Side) ---'
    );

    expect(thirdwebSection).toContain(`const base = defineChain({
  id: 8453,
  name: 'Base',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['https://mainnet.base.org'] } },
});

const wallet = createWallet('io.metamask');
await wallet.connect({ client: thirdwebClient, chain: base });`);

    expect(generator).not.toContain('752025');
    expect(generator).not.toMatch(/ternoa/i);
  });

  it('documents the v2 Web2 account-deletion contract', () => {
    const deleteBlock = extractDocumentedMethodBlock(
      'deleteAccount(params): Promise<{ success: true; message: string }>',
      'createManagedSession(params): Promise<Web2Session>'
    );

    expect(deleteBlock).toContain(
      'deleteAccount(params): Promise<{ success: true; message: string }>'
    );
    expect(deleteBlock).toContain('POST /web2/v2/auth/delete-account');
    expect(deleteBlock).toContain('Parameters: session, blackboxUrl, fetch?');
    expect(deleteBlock).toContain(
      'The live session signs the request. This is not an OTP flow and it is\n  not a method on web2.createClient().'
    );
    expect(deleteBlock).toContain(
      'web2.auth v1 will be removed in March 2027.'
    );
    expect(deleteBlock).not.toContain('requestAccountDeletion(params)');
    expect(deleteBlock).not.toContain('confirmAccountDeletion(params)');
  });
});
