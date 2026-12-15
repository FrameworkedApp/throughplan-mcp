import { expect, it } from 'vitest';
import { failureResult, type Failure } from '../src/results.ts';
import { valueOf } from './fixture.ts';

const cases: readonly [Failure, string][] = [
  [
    { error: 'setup_needed' },
    "Create a Local MCP token in ThroughPlan's Settings and set THROUGHPLAN_TOKEN, or store it in the macOS Keychain.",
  ],
  [
    { error: 'setup_needed', invalidEnvironmentToken: true },
    "THROUGHPLAN_TOKEN is set but is not a Local MCP token. Create one in ThroughPlan's Settings and paste it without spaces or quotes.",
  ],
  [
    { error: 'unauthenticated' },
    'Create a new Local MCP token in Settings, replace the stored one, then reconnect.',
  ],
  [{ error: 'insufficient_scope' }, 'Create a token with Local MCP: read and propose in Settings.'],
  [
    { error: 'bad_response' },
    'Try again. If it continues, update ThroughPlan Local MCP to its newest version.',
  ],
  [
    { error: 'contract_mismatch', mismatch: 'update' },
    'Update ThroughPlan Local MCP to its newest version (see throughplan.tech/connect), then restart your agent.',
  ],
  [
    { error: 'contract_mismatch', mismatch: 'older' },
    'ThroughPlan is being updated. Try again in a few minutes.',
  ],
  [
    { error: 'unreachable' },
    'Check the connection and whether ThroughPlan is running, then try again.',
  ],
  [{ error: 'timeout' }, 'Try again. The request did not finish in time.'],
  [{ error: 'server_error' }, 'Try again. If it continues, open ThroughPlan.'],
  [{ error: 'validation_failed' }, 'Check the tool arguments and try again.'],
  [{ error: 'operation_refused' }, 'Read the relevant items, adjust the proposal and try again.'],
  [{ error: 'proposal_waiting' }, 'Open Review changes to apply or discard the waiting proposal.'],
  [{ error: 'planny_busy' }, 'Wait, then try again.'],
  [{ error: 'rate_limited' }, 'Wait, then try again.'],
  [{ error: 'operation_timeout' }, 'Wait, then try again.'],
  [{ error: 'plan_lock_timeout' }, 'Wait, then try again.'],
];
it.each(cases)('door: the %j hint is pinned word for word', (failure, hint) => {
  const result = failureResult(failure, 'https://throughplan.tech');
  expect(valueOf(result)).toEqual({ error: failure.error, hint });
  expect(hint).not.toMatch(/Claude Code|rebuild|build the door/i);
});
