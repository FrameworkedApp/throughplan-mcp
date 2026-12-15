import { expect, it } from 'vitest';
import { DOOR_CONTRACT } from '@throughplan/shared/agent-tools';
import { DOOR_CONTRACTS_ACCEPTED } from '../src/contracts.ts';

it('door: the accepted contracts contain the repository contract', () => {
  expect(DOOR_CONTRACTS_ACCEPTED).toContain(DOOR_CONTRACT);
  expect(DOOR_CONTRACTS_ACCEPTED.length).toBeGreaterThan(0);
  expect(new Set(DOOR_CONTRACTS_ACCEPTED).size).toBe(DOOR_CONTRACTS_ACCEPTED.length);
  expect(DOOR_CONTRACTS_ACCEPTED.every((value) => Number.isSafeInteger(value) && value > 0)).toBe(
    true,
  );
});
