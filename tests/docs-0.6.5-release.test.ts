import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

function read(path: string): string {
  return readFileSync(`${root}/${path}`, 'utf8');
}

describe('0.6.6 release notes', () => {
  it('bumps the package version', () => {
    const pkg = JSON.parse(read('package.json')) as { version: string };
    expect(pkg.version).toBe('0.6.6');
  });

  it('records the social login email on CustodyKeyResult', () => {
    const notes = read('CHANGELOG.md');
    const section = notes.slice(notes.indexOf('## [0.6.6]'), notes.indexOf('## [0.6.5]'));
    expect(section).toContain('## [0.6.6] - 2026-12-21');
    expect(section).toContain('CustodyKeyResult.email');
    expect(section).toContain("method: 'social'");
    expect(section).toContain('web2.auth.v2.verifySocial');
    expect(section).toContain('POST /web2/v2/auth/verify-social');
    expect(section).toContain('Password unlock stays on `web2.auth.verifyCredentials`.');
    expect(section).toContain('That check remains after the March 2027 v1 removal');
    expect(section).not.toContain('until the March 2027 v1 removal');
  });
});

describe('0.6.5 release notes', () => {
  it('keeps the 0.6.5 heading', () => {
    const notes = read('CHANGELOG.md');
    expect(notes).toContain('## [0.6.5] - 2026-12-17');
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

describe('published auth comments', () => {
  it('marks each v1 function deprecated without deprecating the v2 export', () => {
    const auth = read('src/web2/auth.ts');
    const names = [
      'register',
      'verifyEmail',
      'registerKey',
      'resendOtp',
      'forgotPassword',
      'resetPassword',
      'requestAccountDeletion',
      'confirmAccountDeletion',
      'retryNodeRegistration',
      'nodeRegistrationStatus',
    ];
    for (const name of names) {
      const start = auth.lastIndexOf('/**', auth.indexOf(`function ${name}`));
      const comment = auth.slice(start, auth.indexOf('*/', start));
      expect(comment).toContain('@deprecated web2.auth v1 will be removed in March 2027.');
    }
    const fileComment = auth.slice(0, auth.indexOf('import '));
    expect(fileComment).not.toContain('@deprecated');
    expect(fileComment).toContain('web2.auth v1 will be removed in March 2027.');
    expect(fileComment).toContain('`verifyCredentials` stays after that removal.');

    const verifyStart = auth.lastIndexOf('/**', auth.indexOf('function verifyCredentials'));
    const verifyComment = auth.slice(verifyStart, auth.indexOf('*/', verifyStart));
    expect(verifyComment).not.toContain('@deprecated');
    expect(verifyComment).toContain('This check stays after the March 2027 v1 removal.');
  });

  it('describes the custody seed without the unwrap', () => {
    const types = read('src/types/web2.ts');
    const custody = types.slice(
      types.lastIndexOf('/**', types.indexOf('export interface CustodyKeyResult')),
      types.indexOf('export interface CustodyKeyResult'),
    );
    expect(custody.toLowerCase()).not.toContain('mlkem');
    expect(custody).toContain('lowercase hex');

    const v2 = read('src/web2/authV2.ts');
    for (const name of ['login', 'verifyEmail', 'resetPassword']) {
      const start = v2.lastIndexOf('/**', v2.indexOf(`function ${name}`));
      const comment = v2.slice(start, v2.indexOf('*/', start));
      expect(comment.toLowerCase()).not.toContain('mlkem');
      expect(comment).toContain('lowercase hex');
    }
  });

  it('shows v2 in the web2 module example', () => {
    const web2 = read('src/web2/index.ts');
    const example = web2.slice(0, web2.indexOf('export * as auth'));
    expect(example).toContain('web2.auth.v2.register');
    expect(example).toContain('web2.auth.v2.verifyEmail');
    expect(example).not.toContain('registerKey');
    expect(example).toContain('web2.auth v1 will be removed in March 2027.');
  });
});

describe('llm.txt generator', () => {
  it('writes v2 auth, local helpers, and the March 2027 removal', () => {
    execFileSync(process.execPath, ['scripts/generate-llm-txt.js'], {
      cwd: root,
    });
    const llm = read('docs-site/static/llm.txt');
    expect(llm).toContain('web2.auth v1 will be removed in March 2027.');
    expect(llm).toContain('web2.auth.v2.login');
    expect(llm).toContain('web2.auth.v2.register');
    expect(llm).toContain('web2.auth.v2.verifyEmail');
    expect(llm).toContain('web2.auth.v2.resetPassword');
    expect(llm).toContain('web2.auth.v2.deleteAccount');
    expect(llm).toContain('web2.auth.v2.verifySocial');
    expect(llm).toContain('local.generateKeyPair');
    expect(llm).toContain('Version: 0.6.6');
    expect(llm.toLowerCase()).not.toContain('mlkem');
    expect(llm).not.toContain('web2.auth.registerKey');
  });
});

describe('verifySocial docs', () => {
  it('documents the v2 social token check', () => {
    const notes = read('CHANGELOG.md');
    const released = notes.slice(notes.indexOf('## [0.6.6]'), notes.indexOf('## [0.6.5]'));
    expect(released).toContain('web2.auth.v2.verifySocial');
    expect(released).toContain('POST /web2/v2/auth/verify-social');
    const unreleased = notes.slice(notes.indexOf('## [Unreleased]'), notes.indexOf('## [0.6.6]'));
    expect(unreleased).not.toContain('web2.auth.v2.verifySocial');

    const skill = read('skill.md');
    expect(skill).toContain('web2.auth.v2.verifySocial');

    const guide = read('docs-site/docs/guides/web2/authentication.md');
    expect(guide).toContain('web2.auth.v2.verifySocial');
  });
});

describe('docusaurus auth sources', () => {
  it('leads the account guide and quick start with v2', () => {
    const guide = read('docs-site/docs/guides/web2/authentication.md');
    const quick = read('docs-site/docs/getting-started/quick-start-web2.md');
    const concepts = read('docs-site/docs/getting-started/concepts.md');
    const intro = read('docs-site/docs/intro.md');

    for (const page of [guide, quick, concepts, intro]) {
      expect(page).toContain('web2.auth v1 will be removed in March 2027.');
      expect(page.toLowerCase()).not.toContain('mlkem');
    }

    expect(guide.indexOf('web2.auth.v2.register')).toBeLessThan(guide.indexOf('## v1 auth'));
    expect(guide).toContain('web2.auth.v2.login');
    expect(guide).toContain('web2.auth.v2.deleteAccount');
    expect(quick).toContain('web2.auth.v2.verifyEmail');
    expect(quick).not.toContain('registerKey');
    expect(quick).not.toContain('ed.utils.randomPrivateKey');
  });
});

describe('skill.md', () => {
  it('teaches v2 routes for 0.6.5', () => {
    const skill = read('skill.md');
    expect(skill).toContain('CIFER SDK (v0.6.6)');
    expect(skill).toContain('web2.auth v1 will be removed in March 2027.');
    expect(skill).toContain('web2.auth.v2.register');
    expect(skill).toContain('web2.auth.v2.login');
    expect(skill).toContain('web2.auth.v2.verifyEmail');
    expect(skill).toContain('web2.auth.v2.resetPassword');
    expect(skill).toContain('web2.auth.v2.deleteAccount');
    expect(skill).toContain('local.generateKeyPair');
    expect(skill).not.toContain('registerKey');
    expect(skill.toLowerCase()).not.toContain('mlkem');
  });
});
