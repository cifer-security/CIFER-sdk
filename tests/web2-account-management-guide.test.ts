import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const guidePath = fileURLToPath(
  new URL('../docs-site/docs/guides/web2/authentication.md', import.meta.url)
);

describe('Web2 account management guide', () => {
  it('documents v2 account deletion', () => {
    const guide = readFileSync(guidePath, 'utf8');

    expect(guide).toMatch(/^# Account Management$/m);
    expect(guide).toMatch(/^## Account deletion$/m);
    expect(guide).toContain('web2.auth.v2.deleteAccount');
    expect(guide).toMatch(/web2\.auth\.v2\.deleteAccount\(\{\s*session,/);
    expect(guide).toContain('web2.auth v1 will be removed in March 2027.');
  });
});
