import { expect, it, vi } from 'vitest';
import { configure } from '../src/config.ts';

vi.mock('../src/dev.ts', () => ({ DEVELOPMENT: false }));
const runtime = { nodeVersion: '22.0.0', hasTemporal: false };
it('door: the public switch admits only the exact production origin', () => {
  expect(configure('win32', runtime, {}).ok).toBe(true);
  expect(configure('linux', runtime, { THROUGHPLAN_ORIGIN: 'https://throughplan.tech' }).ok).toBe(
    true,
  );
  for (const origin of [
    'http://localhost:3010',
    'http://127.0.0.1:3010',
    'https://foreign.example',
  ]) {
    expect(configure('darwin', runtime, { THROUGHPLAN_ORIGIN: origin })).toEqual({
      ok: false,
      line: 'Set THROUGHPLAN_ORIGIN to the production origin or a loopback HTTP origin with a port.',
    });
  }
  expect(configure('linux', runtime, { NODE_TLS_REJECT_UNAUTHORIZED: '0' })).toEqual({
    ok: false,
    line: 'Enable TLS verification before starting ThroughPlan Local MCP.',
  });
});
