import { expect, it, vi } from 'vitest';
import { createTools } from '../src/tools.ts';
import {
  config,
  envelope,
  handshake,
  isHandshake,
  response,
  tokenValue,
  valueOf,
} from './fixture.ts';

vi.mock('../src/contracts.ts', () => ({ DOOR_CONTRACTS_ACCEPTED: [1, 2] }));
it.each([1, 2])('door: a fixture accepted set proceeds at contract %s', async (contract) => {
  const fetch = vi.fn(async (input: string | URL | Request) =>
    response(
      isHandshake(input) ? { ...handshake(), contract, digest: 'f'.repeat(64) } : envelope({}),
    ),
  );
  const tools = createTools(config(), async () => tokenValue(), fetch);
  expect(valueOf(await tools.callTool('read_today', {})).ok).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
});
