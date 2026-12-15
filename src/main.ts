import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { buildServer } from './server.ts';
import { createTools } from './tools.ts';
import type { Readable, Writable } from 'node:stream';
import { configure, type Environment, type Runtime } from './config.ts';
import type { TokenSource } from './token.ts';
import type { Fetch } from './client.ts';
export type RunOptions = {
  platform: string;
  runtime: Runtime;
  env: Environment;
  tokenSource: TokenSource;
  fetch: Fetch;
  stdin: Readable;
  stdout: Writable;
  stderr: Writable;
};
export async function run(options: RunOptions): Promise<number> {
  const config = configure(options.platform, options.runtime, options.env);
  if (!config.ok) {
    options.stderr.write(config.line + '\n');
    return 1;
  }
  const tools = createTools(config.value, options.tokenSource, options.fetch);
  serveStdio(() => buildServer(config.value, tools.callTool, options.stderr), {
    transport: new StdioServerTransport(options.stdin, options.stdout),
  });
  return 0;
}
