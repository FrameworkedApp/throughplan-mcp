import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
export type TokenSource = ((account: string) => Promise<string | undefined>) & {
  kind?: 'environment' | 'keychain';
};
export type Execute = (
  file: string,
  args: string[],
  options: { encoding: 'utf8'; timeout: number; maxBuffer: number; shell: false },
) => Promise<{ stdout: string }>;
const executeFile = promisify(execFile);
const nativeExecute: Execute = async (file, args, options) => {
  const { stdout } = await executeFile(file, args, options);
  return { stdout };
};
export function isToken(value: unknown): value is string {
  return typeof value === 'string' && value.length === 47 && /^tpt_[A-Za-z0-9_-]{43}$/.test(value);
}
export function keychainTokenSource(execute: Execute = nativeExecute): TokenSource {
  return async (account) => {
    try {
      const { stdout } = await execute(
        '/usr/bin/security',
        ['find-generic-password', '-s', 'throughplan-mcp', '-a', account, '-w'],
        { encoding: 'utf8', timeout: 5000, maxBuffer: 1024, shell: false },
      );
      return stdout.endsWith('\n') ? stdout.slice(0, -1) : stdout;
    } catch {
      return undefined;
    }
  };
}

export function tokenSourceFor(
  captured: string | undefined,
  platform: string,
  keychain: TokenSource = keychainTokenSource(),
): TokenSource {
  if (captured !== undefined) {
    let value = captured.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    )
      value = value.slice(1, -1).trim();
    return Object.assign(async () => value, { kind: 'environment' as const });
  }
  return platform === 'darwin' ? keychain : async () => undefined;
}
