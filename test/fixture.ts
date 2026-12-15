import { randomBytes, randomUUID } from 'node:crypto';
import {
  DOOR_CONTRACT,
  DOOR_DIGEST,
  DOOR_HANDSHAKE_PATH,
  DOOR_NOTICE,
  type DoorHandshake,
  type DoorToolName,
} from '@throughplan/shared/agent-tools';
import { configure } from '../src/config.ts';
export const tokenValue = () => 'tpt_' + randomBytes(32).toString('base64url');
export const response = (
  value: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
export const envelope = (data: unknown = {}) => ({ ok: true, notice: DOOR_NOTICE, data });
export const handshake = (scopes: DoorHandshake['scopes'] = ['read', 'propose']) => ({
  contract: DOOR_CONTRACT,
  digest: DOOR_DIGEST,
  scopes,
});
export const refusal = (error = 'rate_limited', details?: unknown) => ({
  error,
  message: 'Fictional private server sentence.',
  ...(details ? { details } : {}),
});
export function config(origin = 'https://throughplan.tech') {
  const result = configure(
    'darwin',
    { nodeVersion: '26.13.0', hasTemporal: true },
    { THROUGHPLAN_ORIGIN: origin },
  );
  if (!result.ok) throw new Error('Fictional door configuration failed');
  return result.value;
}
export const isHandshake = (input: string | URL | Request) =>
  String(input).endsWith(DOOR_HANDSHAKE_PATH);
export const proposal = (id = randomUUID()) =>
  envelope({
    batch_id: id,
    count: 1,
    moved: { blocks: 0, eta_changed: 0, milestones_at_risk: 0, pins_flagged: 0 },
    replan_from: '2030-03-06',
  });
export const inputs: Record<DoorToolName, unknown> = {
  find_objects: { text: 'fictional' },
  read_capacity: { from: '2030-03-05', to: '2030-03-06' },
  read_outline: {},
  read_placements: { from: '2030-03-05', to: '2030-03-06' },
  read_roadmap: {},
  read_status: {},
  read_structure: { venture: 'fictional-venture' },
  read_today: {},
  read_year: { year: 2030 },
  read_proposal: {},
  propose_changes: {
    operations: [
      {
        op: 'upsert_venture',
        intent: 'update',
        params: { slug: 'fictional-venture', name: 'Fictional rename' },
      },
    ],
  },
  withdraw_proposal: { batch_id: randomUUID() },
};
export const valueOf = (result: { content: { text: string }[] }) =>
  JSON.parse(result.content[0]!.text) as Record<string, unknown>;
