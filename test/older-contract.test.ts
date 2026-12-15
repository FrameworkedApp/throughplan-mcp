import { expect, it, vi } from 'vitest';
import { createTools } from '../src/tools.ts';
import { config, handshake, response, tokenValue, valueOf } from './fixture.ts';
vi.mock('../src/contracts.ts', () => ({ DOOR_CONTRACTS_ACCEPTED: [2] }));
it('door: a future client contract 2 refuses a valid lower server contract 1 before tools', async () => {
  const fetch = vi.fn(async () => response({ ...handshake(), contract: 1 }));
  const value = valueOf(
    await createTools(config(), async () => tokenValue(), fetch).callTool('read_today', {}),
  );
  expect(value).toMatchObject({
    error: 'contract_mismatch',
    hint: 'ThroughPlan is being updated. Try again in a few minutes.',
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});
