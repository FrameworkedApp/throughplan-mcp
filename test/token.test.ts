import { expect, it, vi } from 'vitest';
import { keychainTokenSource, isToken, tokenSourceFor } from '../src/token.ts';
import { createTools } from '../src/tools.ts';
import {
  config,
  valueOf,
  tokenValue,
  isHandshake,
  response,
  handshake,
  envelope,
} from './fixture.ts';
vi.mock('node:child_process', () => ({
  execFile: vi.fn(() => {
    throw new Error('Fictional tests forbid native Keychain execution');
  }),
}));
it.each(['throughplan.tech', '127.0.0.1:3001', 'localhost:80'])(
  'door: Keychain read uses the absolute executable, exact %s account and no shell',
  async (account) => {
    const token = tokenValue(),
      execute = vi.fn(async () => ({ stdout: token + '\n' }));
    expect(await keychainTokenSource(execute)(account)).toBe(token);
    expect(execute).toHaveBeenCalledExactlyOnceWith(
      '/usr/bin/security',
      ['find-generic-password', '-s', 'throughplan-mcp', '-a', account, '-w'],
      { encoding: 'utf8', timeout: 5000, maxBuffer: 1024, shell: false },
    );
  },
);
it('door: command failures never throw or expose stdout/stderr/message credential material', async () => {
  const token = tokenValue(),
    execute = vi.fn(async () => {
      throw Object.assign(new Error('fictional-' + token), { stdout: token, stderr: token });
    });
  await expect(keychainTokenSource(execute)('throughplan.tech')).resolves.toBeUndefined();
});
it('door: token validation is exact, including whitespace, prefix, alphabet and length', () => {
  const token = tokenValue();
  expect(isToken(token)).toBe(true);
  for (const value of [
    '',
    undefined,
    ' ' + token,
    token + ' ',
    token + '\n',
    token.slice(1),
    token + 'x',
    token.replace('tpt_', 'fictional-'),
    'tpt_' + '='.repeat(43),
  ])
    expect(isToken(value)).toBe(false);
});

it('door: only the command output newline is removed; item whitespace remains malformed', async () => {
  const token = tokenValue(),
    fetch = vi.fn();
  for (const stdout of [' ' + token + '\n', token + '\r\n', token + '\n\n']) {
    const source = keychainTokenSource(async () => ({ stdout }));
    const result = await createTools(config(), source, fetch).callTool('read_today', {});
    expect(valueOf(result).error).toBe('setup_needed');
  }
  expect(fetch).not.toHaveBeenCalled();
});

it.each(['darwin', 'linux', 'win32'])(
  'door: the captured environment token wins on %s without a Keychain read',
  async (platform) => {
    const token = tokenValue(),
      keychain = vi.fn(async () => tokenValue());
    const source = tokenSourceFor(token, platform, keychain);
    const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer ' + token);
      return response(isHandshake(input) ? handshake() : envelope({}));
    });
    const tools = createTools(config(), source, fetch);
    expect(valueOf(await tools.callTool('read_today', {})).ok).toBe(true);
    expect(valueOf(await tools.callTool('read_today', {})).ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(keychain).not.toHaveBeenCalled();
  },
);
it('door: pasted whitespace and one pair of surrounding quotes are trimmed', async () => {
  const token = tokenValue();
  for (const pasted of [
    ' \t' + token + '\n',
    '"' + token + '"',
    "'" + token + "'",
    ' " ' + token + ' " ',
  ]) {
    expect(await tokenSourceFor(pasted, 'linux')('throughplan.tech')).toBe(token);
  }
  expect(isToken(await tokenSourceFor('""' + token + '""', 'linux')('throughplan.tech'))).toBe(
    false,
  );
});
it('door: macOS without an environment value reads the Keychain at every call', async () => {
  const keychain = vi.fn(async () => tokenValue());
  const source = tokenSourceFor(undefined, 'darwin', keychain);
  await source('throughplan.tech');
  await source('throughplan.tech');
  expect(keychain).toHaveBeenCalledTimes(2);
});
it.each(['linux', 'win32'])(
  'door: %s without an environment value never reads the Keychain',
  async (platform) => {
    const keychain = vi.fn(async () => tokenValue()),
      fetch = vi.fn();
    const tools = createTools(config(), tokenSourceFor(undefined, platform, keychain), fetch);
    expect(valueOf(await tools.callTool('read_today', {}))).toEqual({
      error: 'setup_needed',
      hint: "Create a Local MCP token in ThroughPlan's Settings and set THROUGHPLAN_TOKEN, or store it in the macOS Keychain.",
    });
    expect(keychain).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  },
);
it.each(['', 'fictional-malformed-environment-token'])(
  'door: a malformed captured value never falls back or echoes its value (%#)',
  async (captured) => {
    const keychain = vi.fn(async () => tokenValue()),
      fetch = vi.fn();
    const result = valueOf(
      await createTools(config(), tokenSourceFor(captured, 'darwin', keychain), fetch).callTool(
        'read_today',
        {},
      ),
    );
    expect(result).toEqual({
      error: 'setup_needed',
      hint: "THROUGHPLAN_TOKEN is set but is not a Local MCP token. Create one in ThroughPlan's Settings and paste it without spaces or quotes.",
    });
    if (captured) expect(JSON.stringify(result)).not.toContain(captured);
    expect(keychain).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  },
);
it('door: a captured token echoed in a reply is still refused', async () => {
  const token = tokenValue();
  const fetch = vi.fn(async (input: string | URL | Request) =>
    response(isHandshake(input) ? handshake() : envelope({ untrusted_text: token })),
  );
  const result = await createTools(config(), tokenSourceFor(token, 'linux'), fetch).callTool(
    'read_today',
    {},
  );
  expect(valueOf(result).error).toBe('bad_response');
  expect(JSON.stringify(result)).not.toContain(token);
});
