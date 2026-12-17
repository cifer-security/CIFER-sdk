import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('..', import.meta.url);

function read(path: string): string {
  return readFileSync(new URL(path, root), 'utf8');
}

describe('0.6.5 release notes', () => {
  it('bumps the package version', () => {
    const pkg = JSON.parse(read('package.json')) as { version: string };
    expect(pkg.version).toBe('0.6.5');
  });

  it('records v2 auth, local helpers, and the March 2027 removal', () => {
    const notes = read('CHANGELOG.md');
    const section = notes.slice(notes.indexOf('## [0.6.5]'), notes.indexOf('## [0.6.4]'));
    expect(section).toContain('## [0.6.5] - 2026-12-17');
    expect(section).toContain('web2.auth v1 will be removed in March 2027.');
    expect(section).toContain('web2.auth.v2.login');
    expect(section).toContain('POST /web2/v2/auth/login');
    expect(section).toContain('POST /web2/v2/auth/register');
    expect(section).toContain('POST /web2/v2/auth/resend-otp');
    expect(section).toContain('POST /web2/v2/auth/verify-email');
    expect(section).toContain('POST /web2/v2/auth/forgot-password');
    expect(section).toContain('POST /web2/v2/auth/reset-password');
    expect(section).toContain('POST /web2/v2/auth/delete-account');
    expect(section).toContain('local.generateKeyPair()');
    expect(section).toContain('local.encryptPayload()');
    expect(section).toContain('local.decryptPayload()');
    expect(section.toLowerCase()).not.toContain('mlkem');
  });
});
