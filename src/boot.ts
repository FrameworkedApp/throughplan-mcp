import { run } from './main.ts';
import { tokenSourceFor } from './token.ts';

export function boot(capturedToken: string | undefined): Promise<number> {
  return run({
    platform: process.platform,
    runtime: {
      nodeVersion: process.versions.node,
      hasTemporal: typeof globalThis.Temporal !== 'undefined',
    },
    env: process.env,
    tokenSource: tokenSourceFor(capturedToken, process.platform),
    fetch: globalThis.fetch,
    stdin: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
  });
}
