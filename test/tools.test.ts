import { randomUUID } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import {
  DOOR_TOOLS,
  doorPath,
  DOOR_HANDSHAKE_PATH,
  doorErrorSchema,
} from '@throughplan/shared/agent-tools';
import { createTools } from '../src/tools.ts';
import {
  config,
  envelope,
  handshake,
  inputs,
  isHandshake,
  proposal,
  refusal,
  response,
  tokenValue,
  valueOf,
} from './fixture.ts';
afterEach(() => vi.useRealTimers());
it('door: missing/malformed tokens and invalid arguments never request or echo values; a later stored token works', async () => {
  let token: string | undefined;
  const fetch = vi.fn(async (input: string | URL | Request) =>
    response(isHandshake(input) ? handshake() : envelope({})),
  );
  const source = vi.fn(async () => token),
    tools = createTools(config(), source, fetch);
  for (const value of [undefined, '', 'fictional-malformed-token']) {
    token = value;
    expect(valueOf(await tools.callTool('read_today', {})).error).toBe('setup_needed');
  }
  expect(fetch).not.toHaveBeenCalled();
  const canary = 'fictional-argument-canary';
  expect(valueOf(await tools.callTool('read_today', { [canary]: canary }))).toMatchObject({
    error: 'validation_failed',
  });
  expect(JSON.stringify(await tools.callTool('read_today', { [canary]: canary }))).not.toContain(
    canary,
  );
  expect(fetch).not.toHaveBeenCalled();
  token = tokenValue();
  expect(valueOf(await tools.callTool('read_today', {})).ok).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
});
it('door: ten calls with the refused token make one request; changed token makes a new handshake/request', async () => {
  let token = tokenValue(),
    revoked = true;
  const fetch = vi.fn(async (input: string | URL | Request) =>
    revoked
      ? response(refusal('unauthenticated'), 401)
      : response(isHandshake(input) ? handshake() : envelope({})),
  );
  const source = vi.fn(async () => token),
    tools = createTools(config(), source, fetch);
  for (let i = 0; i < 10; i++)
    expect(valueOf(await tools.callTool('read_today', {})).error).toBe('unauthenticated');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(source).toHaveBeenCalledTimes(10);
  token = tokenValue();
  revoked = false;
  expect(valueOf(await tools.callTool('read_today', {})).ok).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(3);
});
it('door: all twelve catalog calls use only bearer/catalog paths, one handshake, no cookies or query and redirect refusal', async () => {
  const token = tokenValue();
  const fetch = vi.fn(async (input: string | URL | Request) =>
    response(
      isHandshake(input)
        ? handshake()
        : String(input).endsWith('propose_changes')
          ? proposal()
          : String(input).endsWith('read_proposal')
            ? envelope({ proposal: null })
            : envelope({}),
    ),
  );
  const tools = createTools(config(), async () => token, fetch);
  for (const entry of DOOR_TOOLS)
    expect((await tools.callTool(entry.name, inputs[entry.name])).isError).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(13);
  expect(fetch.mock.calls[0]![0]).toBe('https://throughplan.tech' + DOOR_HANDSHAKE_PATH);
  expect(fetch.mock.calls.slice(1).map((call) => call[0])).toEqual(
    DOOR_TOOLS.map((tool) => 'https://throughplan.tech' + doorPath(tool.name)),
  );
  for (const [url, init] of fetch.mock.calls as unknown as [string, RequestInit][]) {
    const headers = new Headers(init.headers);
    expect(headers.get('authorization')).toBe('Bearer ' + token);
    expect(headers.has('cookie')).toBe(false);
    expect(headers.get('accept')).toBe('application/json');
    expect(init.credentials).toBe('omit');
    expect(init.redirect).toBe('error');
    expect(new URL(url).search).toBe('');
    if (init.method === 'POST') expect(headers.get('content-type')).toBe('application/json');
  }
});
it('door: concurrent calls share an in-flight handshake without storing raw token state', async () => {
  const held = Promise.withResolvers<Response>(),
    token = tokenValue();
  const fetch = vi.fn(async (input: string | URL | Request) =>
    isHandshake(input) ? held.promise : response(envelope({})),
  );
  const tools = createTools(config(), async () => token, fetch),
    a = tools.callTool('read_today', {}),
    b = tools.callTool('read_outline', {});
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  held.resolve(response(handshake()));
  expect((await a).isError).toBeUndefined();
  expect((await b).isError).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(JSON.stringify(tools)).not.toContain(token);
});
it('door: a failed handshake retries next call without calling a tool first', async () => {
  let first = true;
  const fetch = vi.fn(async (input: string | URL | Request) => {
    if (first) {
      first = false;
      return response({ fictional: 'not-a-handshake' });
    }
    return response(isHandshake(input) ? handshake() : envelope({}));
  });
  const tools = createTools(config(), async () => tokenValue(), fetch);
  expect(valueOf(await tools.callTool('read_today', {})).error).toBe('bad_response');
  expect(valueOf(await tools.callTool('read_today', {})).ok).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(3);
});
it('door: read-only scope is refused locally for writes, and a changed read-and-propose token re-handshakes', async () => {
  let token = tokenValue(),
    scopes: ReturnType<typeof handshake>['scopes'] = ['read'];
  const fetch = vi.fn(async (input: string | URL | Request) =>
    response(
      isHandshake(input)
        ? handshake(scopes)
        : String(input).endsWith('propose_changes')
          ? proposal()
          : envelope({}),
    ),
  );
  const tools = createTools(config(), async () => token, fetch);
  expect(valueOf(await tools.callTool('read_today', {})).ok).toBe(true);
  for (const name of ['propose_changes', 'withdraw_proposal'] as const)
    expect(valueOf(await tools.callTool(name, inputs[name])).error).toBe('insufficient_scope');
  expect(fetch).toHaveBeenCalledTimes(2);
  token = tokenValue();
  scopes = ['read', 'propose'];
  expect(valueOf(await tools.callTool('propose_changes', inputs.propose_changes)).ok).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(4);
});
it.each(doorErrorSchema.shape.error.options)(
  'door: API code %s has a fixed safe hint and validated details',
  async (error) => {
    const details = error === 'proposal_waiting' ? { batch_id: randomUUID() } : { kind: 'limit' };
    const fetch = vi.fn(async (input: string | URL | Request) =>
      response(
        isHandshake(input) ? handshake() : refusal(error, details),
        isHandshake(input) ? 200 : 422,
      ),
    );
    const token = tokenValue(),
      result = await createTools(config(), async () => token, fetch).callTool('read_today', {});
    expect(result.isError).toBe(true);
    const value = valueOf(result);
    expect(value).toMatchObject({ error, details, hint: expect.any(String) });
    expect(value.hint).not.toBe('');
    expect(JSON.stringify(value)).not.toContain('Fictional private server sentence.');
    expect(JSON.stringify(value)).not.toContain(token);
  },
);
it('door: only validated proposal ids create review URLs, with the sign-in hint and unchanged envelope', async () => {
  const id = randomUUID(),
    success = proposal(id);
  let waiting = false;
  const fetch = vi.fn(async (input: string | URL | Request) =>
    isHandshake(input)
      ? response(handshake())
      : waiting
        ? response(refusal('proposal_waiting', { batch_id: id }), 409)
        : response(success),
  );
  const tools = createTools(config('http://127.0.0.1:3001'), async () => tokenValue(), fetch);
  const proposed = valueOf(await tools.callTool('propose_changes', inputs.propose_changes));
  expect(proposed).toMatchObject({
    ...success,
    review_url: `http://127.0.0.1:3001/planny/${id}`,
    hint: expect.stringContaining('Sign in'),
  });
  waiting = true;
  const result = await tools.callTool('propose_changes', inputs.propose_changes);
  expect(result.isError).toBe(true);
  expect(valueOf(result)).toMatchObject({
    error: 'proposal_waiting',
    details: { batch_id: id },
    review_url: `http://127.0.0.1:3001/planny/${id}`,
  });
});
it('door: malformed arguments, source/fetch exceptions and credential echoes never escape in any result or thrown message', async () => {
  const token = tokenValue();
  const sources = [
    async () => {
      throw new Error('fictional-' + token);
    },
    async () => token,
  ];
  for (const source of sources)
    for (const kind of ['throw', 'success', 'error']) {
      const fetch = vi.fn(async (input: string | URL | Request) => {
        if (kind === 'throw') throw new Error('fictional-' + token);
        return isHandshake(input)
          ? response(handshake())
          : kind === 'success'
            ? response(envelope({ untrusted_text: token }))
            : response(
                {
                  error: 'operation_refused',
                  message: token,
                  details: { refused: [{ reason: 'unknown_reference', detail: token }] },
                },
                422,
              );
      });
      const tools = createTools(config(), source, fetch);
      const result = await tools.callTool('read_today', {});
      expect(result.isError).toBe(true);
      expect(JSON.stringify(result)).not.toContain(token);
      expect(
        JSON.stringify(await tools.callTool('read_today', { ['fictional-' + token]: token })),
      ).not.toContain(token);
    }
});
