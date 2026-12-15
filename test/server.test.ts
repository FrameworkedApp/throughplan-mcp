import { PassThrough } from 'node:stream';
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { expect, it, vi } from 'vitest';
import { buildServer } from '../src/server.ts';
import type { ToolResult } from '../src/results.ts';
import { config, envelope } from './fixture.ts';

type Frame = { id?: number; result?: unknown; error?: unknown };
async function invoke(
  callTool: Parameters<typeof buildServer>[1],
  stderr: Parameters<typeof buildServer>[2],
) {
  const stdin = new PassThrough(),
    stdout = new PassThrough();
  let output = '',
    buffer = '',
    nextId = 0;
  const pending = new Map<number, (frame: Frame) => void>();
  stdout.setEncoding('utf8');
  stdout.on('data', (chunk) => {
    output += String(chunk);
    buffer += String(chunk);
    for (;;) {
      const index = buffer.indexOf('\n');
      if (index === -1) break;
      const frame = JSON.parse(buffer.slice(0, index)) as Frame;
      buffer = buffer.slice(index + 1);
      if (typeof frame.id === 'number') {
        pending.get(frame.id)?.(frame);
        pending.delete(frame.id);
      }
    }
  });
  const request = (method: string, params: Record<string, unknown>): Promise<Frame> =>
    new Promise((resolve) => {
      const id = ++nextId;
      pending.set(id, resolve);
      stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  const handle = serveStdio(() => buildServer(config(), callTool, stderr), {
    transport: new StdioServerTransport(stdin, stdout),
  });
  let reply: Frame;
  try {
    const opening = await request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'fictional-handler-client', version: '1.0.0' },
    });
    expect(opening.error).toBeUndefined();
    stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    reply = await request('tools/call', { name: 'read_today', arguments: {} });
    expect(reply.error).toBeUndefined();
  } finally {
    await handle.close();
    stdin.destroy();
    stdout.destroy();
  }
  return { result: reply.result as ToolResult, stdout: output };
}

it('door: a registered handler rejection returns a fixed error without exception text', async () => {
  const canary = 'fictional-handler-exception-canary';
  const callTool = vi.fn(async () => {
    throw new Error(canary);
  });
  const stderr = new PassThrough();
  let diagnostics = '';
  stderr.on('data', (chunk) => {
    diagnostics += String(chunk);
  });
  try {
    const reply = await invoke(callTool, stderr);
    expect(callTool).toHaveBeenCalledExactlyOnceWith('read_today', {});
    expect(reply.result.isError).toBe(true);
    expect(reply.result.content).toHaveLength(1);
    expect(reply.result.content[0]!.type).toBe('text');
    expect(JSON.parse(reply.result.content[0]!.text)).toEqual({
      error: 'server_error',
      hint: 'Try again. If it continues, open ThroughPlan.',
    });
    expect(reply.stdout).not.toContain(canary);
    expect(JSON.stringify(reply.result)).not.toContain(canary);
    expect(diagnostics).not.toContain(canary);
    expect(diagnostics).toMatch(/^read_today server_error [0-9]+\n$/);
  } finally {
    stderr.destroy();
  }
});

it.each(['success', 'error'] as const)(
  'door: a throwing diagnostic writer preserves the registered handler %s result',
  async (kind) => {
    const canary = 'fictional-diagnostic-exception-canary';
    const expected: ToolResult = {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            kind === 'success'
              ? envelope({ untrusted_text: 'Fictional retained result' })
              : { error: 'rate_limited', hint: 'Wait, then try again.', retry_after: 1 },
          ),
        },
      ],
      ...(kind === 'error' ? { isError: true } : {}),
    };
    const callTool = vi.fn(async () => expected);
    const write = vi.fn((_chunk: unknown) => {
      throw new Error(canary);
    });
    const reply = await invoke(callTool, { write });
    expect(callTool).toHaveBeenCalledExactlyOnceWith('read_today', {});
    expect(write).toHaveBeenCalledOnce();
    expect(write.mock.calls[0]?.[0]).toMatch(
      kind === 'success' ? /^read_today ok [0-9]+\n$/ : /^read_today rate_limited [0-9]+\n$/,
    );
    expect(reply.result.content).toEqual(expected.content);
    expect(reply.result.isError).toBe(expected.isError);
    expect(reply.stdout).not.toContain(canary);
    expect(JSON.stringify(reply.result)).not.toContain(canary);
  },
);
