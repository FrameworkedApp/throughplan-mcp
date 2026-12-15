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
it('door: read 429 returns remaining bounded seconds locally while withdraw remains independent', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2030-03-05T00:00:00Z'));
  const token = tokenValue();
  let limited = true;
  const fetch = vi.fn(async (input: string | URL | Request) =>
    isHandshake(input)
      ? response(handshake())
      : String(input).endsWith('read_today') && limited
        ? response(refusal('rate_limited', { kind: 'limit' }), 429, { 'retry-after': '30' })
        : response(envelope({})),
  );
  const tools = createTools(config(), async () => token, fetch);
  expect(valueOf(await tools.callTool('read_today', {})).retry_after).toBe(30);
  expect(fetch).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1000);
  expect(valueOf(await tools.callTool('read_today', {})).retry_after).toBe(29);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(valueOf(await tools.callTool('withdraw_proposal', inputs.withdraw_proposal)).ok).toBe(
    true,
  );
  expect(fetch).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(29000);
  limited = false;
  expect(valueOf(await tools.callTool('read_today', {})).ok).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(4);
});
it.each([
  ['99999999', 300],
  ['abc', 1],
  ['0', 1],
  ['-2', 1],
  ['1.5', 1],
] as const)(
  'door: Retry-After %s is %s, remains bounded under clock rollback, and expires',
  async (header, seconds) => {
    vi.useFakeTimers();
    const start = new Date('2030-03-05T00:00:00Z');
    vi.setSystemTime(start);
    const token = tokenValue();
    let limited = true;
    const fetch = vi.fn(async (input: string | URL | Request) =>
      isHandshake(input)
        ? response(handshake())
        : limited
          ? response(refusal('rate_limited', { kind: 'limit' }), 429, { 'retry-after': header })
          : response(envelope({})),
    );
    const tools = createTools(config(), async () => token, fetch);
    expect(valueOf(await tools.callTool('read_today', {})).retry_after).toBe(seconds);
    vi.setSystemTime(new Date(start.getTime() - 60000));
    const bounded = valueOf(await tools.callTool('read_today', {})).retry_after as number;
    expect(bounded).toBeGreaterThanOrEqual(1);
    expect(bounded).toBeLessThanOrEqual(300);
    vi.setSystemTime(new Date(start.getTime() + seconds * 1000));
    limited = false;
    expect(valueOf(await tools.callTool('read_today', {}))).not.toHaveProperty('retry_after');
    expect(fetch).toHaveBeenCalledTimes(3);
  },
);
it.each([409, 503])(
  'door: HTTP %s with Retry-After retains its code/details on local blocked calls',
  async (status) => {
    vi.useFakeTimers();
    const token = tokenValue(),
      code = status === 409 ? 'planny_busy' : 'operation_timeout';
    const fetch = vi.fn(async (input: string | URL | Request) =>
      isHandshake(input)
        ? response(handshake())
        : response(refusal(code), status, { 'retry-after': '2' }),
    );
    const tools = createTools(config(), async () => token, fetch);
    const first = valueOf(await tools.callTool('read_today', {}));
    expect(first).toMatchObject({ error: code, retry_after: 2 });
    expect(valueOf(await tools.callTool('read_outline', {}))).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(2);
  },
);
it('door: nonretryable refusal omits retry_after even with an unrelated header', async () => {
  const token = tokenValue(),
    fetch = vi.fn(async (input: string | URL | Request) =>
      isHandshake(input)
        ? response(handshake())
        : response(
            refusal('operation_refused', { refused: [{ reason: 'unknown_reference' }] }),
            422,
            { 'retry-after': '30' },
          ),
    );
  const value = valueOf(
    await createTools(config(), async () => token, fetch).callTool('read_today', {}),
  );
  expect(value.error).toBe('operation_refused');
  expect(value).not.toHaveProperty('retry_after');
});
