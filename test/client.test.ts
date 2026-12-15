import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { createTools } from '../src/tools.ts';
import {
  config,
  envelope,
  handshake,
  inputs,
  isHandshake,
  refusal,
  response,
  tokenValue,
  valueOf,
} from './fixture.ts';
afterEach(() => vi.useRealTimers());
it.each(['redirect', 'text', 'json', 'schema', 'extra', 'oversized', 'utf8'] as const)(
  'door: %s replies are rejected, never accepted as tool output, and require a fresh handshake',
  async (kind) => {
    const token = tokenValue();
    let bad = true,
      cancelled = 0;
    const fetch = vi.fn(async (input: string | URL | Request) => {
      if (isHandshake(input)) return response(handshake());
      if (!bad) return response(envelope({ fictional: 'accepted' }));
      if (kind === 'redirect')
        return new Response(null, {
          status: 302,
          headers: { location: 'https://fictional.example/never-follow' },
        });
      if (kind === 'text')
        return new Response('fictional text', { headers: { 'content-type': 'text/plain' } });
      if (kind === 'json')
        return new Response('fictional not JSON', {
          headers: { 'content-type': 'application/json' },
        });
      if (kind === 'schema') return response({ ok: true, data: {} });
      if (kind === 'extra') return response({ ...envelope({}), fictional: 'unknown-key' });
      const bytes =
        kind === 'utf8'
          ? new Uint8Array([0xff])
          : new TextEncoder().encode(
              JSON.stringify(envelope({ untrusted_text: '界'.repeat(50000) })),
            );
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes);
            if (kind === 'utf8') controller.close();
          },
          cancel() {
            cancelled++;
          },
        }),
        { headers: { 'content-type': 'application/json' } },
      );
    });
    const tools = createTools(config(), async () => token, fetch);
    expect(valueOf(await tools.callTool('read_today', {})).error).toBe('bad_response');
    if (kind === 'oversized') expect(cancelled).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    bad = false;
    expect(valueOf(await tools.callTool('read_today', {})).ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(4);
  },
);
it('door: native fetch refuses an HTTP redirect without ever requesting its target', async () => {
  let requests = 0,
    followed = 0;
  const server = createServer((req, res) => {
    requests++;
    if (req.url === '/fictional-followed') {
      followed++;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(handshake()));
    } else {
      res.writeHead(302, { location: '/fictional-followed' });
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const result = await createTools(
      config(origin),
      async () => tokenValue(),
      globalThis.fetch,
    ).callTool('read_today', {});
    expect(valueOf(result).error).toBe('bad_response');
    expect(requests).toBe(1);
    expect(followed).toBe(0);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
it('door: the byte cap also refuses an oversized declared response before reading it', async () => {
  let cancelled = false;
  const token = tokenValue();
  const fetch = vi.fn(
    async () =>
      new Response(
        new ReadableStream({
          cancel() {
            cancelled = true;
          },
        }),
        { headers: { 'content-type': 'application/json', 'content-length': '131073' } },
      ),
  );
  expect(
    valueOf(await createTools(config(), async () => token, fetch).callTool('read_today', {})).error,
  ).toBe('bad_response');
  expect(cancelled).toBe(true);
});
it('door: a waiting id that is not a UUID is a bad response and never becomes a review URL', async () => {
  const token = tokenValue();
  const fetch = vi.fn(async (input: string | URL | Request) =>
    isHandshake(input)
      ? response(handshake())
      : response(refusal('proposal_waiting', { batch_id: '../fictional-escape' }), 409),
  );
  const result = await createTools(config(), async () => token, fetch).callTool(
    'propose_changes',
    inputs.propose_changes,
  );
  expect(valueOf(result)).toMatchObject({ error: 'bad_response' });
  expect(valueOf(result)).not.toHaveProperty('review_url');
  expect(JSON.stringify(result)).not.toContain('../fictional-escape');
});
it.each(['headers', 'body'] as const)(
  'door: a %s hang times out after twenty seconds and aborts the request',
  async (kind) => {
    vi.useFakeTimers();
    const token = tokenValue();
    let signal: AbortSignal | undefined,
      cancelled = false;
    const fetch = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return kind === 'headers'
        ? new Promise<Response>(() => {})
        : new Response(
            new ReadableStream({
              cancel() {
                cancelled = true;
              },
            }),
            { headers: { 'content-type': 'application/json' } },
          );
    });
    const pending = createTools(config(), async () => token, fetch).callTool('read_today', {});
    let settled = false;
    void pending.then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(19999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(valueOf(await pending).error).toBe('timeout');
    expect(signal?.aborted).toBe(true);
    if (kind === 'body') expect(cancelled).toBe(true);
  },
);
it('door: connection failure is unreachable with no thrown transport text', async () => {
  const token = tokenValue(),
    fetch = vi.fn(async () => {
      throw new Error('fictional-connection-' + token);
    });
  const result = await createTools(config(), async () => token, fetch).callTool('read_today', {});
  expect(valueOf(result).error).toBe('unreachable');
  expect(JSON.stringify(result)).not.toContain(token);
});
it.each(['older', 'higher'] as const)(
  'door: an incompatible %s server refuses before a tool request',
  async (kind) => {
    const fetch = vi.fn(async () =>
      kind === 'older'
        ? response(refusal('not_found'), 404)
        : response({ ...handshake(), contract: 2 }),
    );
    const result = await createTools(config(), async () => tokenValue(), fetch).callTool(
      'read_today',
      {},
    );
    expect(valueOf(result)).toEqual({
      error: 'contract_mismatch',
      hint:
        kind === 'older'
          ? 'ThroughPlan is being updated. Try again in a few minutes.'
          : 'Update ThroughPlan Local MCP to its newest version (see throughplan.tech/connect), then restart your agent.',
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);
it('door: an equal contract with a different digest proceeds', async () => {
  const fetch = vi.fn(async (input: string | URL | Request) =>
    response(isHandshake(input) ? { ...handshake(), digest: 'f'.repeat(64) } : envelope({})),
  );
  const result = await createTools(config(), async () => tokenValue(), fetch).callTool(
    'read_today',
    {},
  );
  expect(valueOf(result).ok).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
});
it('door: escaped credential echoes are refused after JSON decoding too', async () => {
  const token = tokenValue();
  const fetch = vi.fn(async (input: string | URL | Request) =>
    isHandshake(input)
      ? response(handshake())
      : new Response(
          JSON.stringify(envelope({ untrusted_text: token })).replace(
            token,
            [...token]
              .map((char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'))
              .join(''),
          ),
          { headers: { 'content-type': 'application/json' } },
        ),
  );
  const result = await createTools(config(), async () => token, fetch).callTool('read_today', {});
  expect(valueOf(result).error).toBe('bad_response');
  expect(JSON.stringify(result)).not.toContain(token);
});
it('door: a validated waiting UUID stays exactly on the configured origin', async () => {
  const id = randomUUID(),
    fetch = vi.fn(async (input: string | URL | Request) =>
      isHandshake(input)
        ? response(handshake())
        : response(refusal('proposal_waiting', { batch_id: id }), 409),
    );
  const result = await createTools(config(), async () => tokenValue(), fetch).callTool(
    'propose_changes',
    inputs.propose_changes,
  );
  expect(valueOf(result).review_url).toBe('https://throughplan.tech/planny/' + id);
});
