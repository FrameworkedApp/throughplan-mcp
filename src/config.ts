import { DEVELOPMENT } from './dev.ts';
export const DEFAULT_ORIGIN = 'https://throughplan.tech';
export type DoorConfig = { origin: string; account: string; loopback: boolean };
export type Runtime = { nodeVersion: string; hasTemporal: boolean };
export type Environment = Readonly<Record<string, string | undefined>>;
export type Configuration = { ok: true; value: DoorConfig } | { ok: false; line: string };
export function configure(_platform: string, runtime: Runtime, env: Environment): Configuration {
  const major = Number(runtime.nodeVersion.split('.')[0]);
  if (!Number.isSafeInteger(major) || major < 22)
    return {
      ok: false,
      line: 'Run ThroughPlan Local MCP with Node 22 or later.',
    };
  const origin = env.THROUGHPLAN_ORIGIN ?? DEFAULT_ORIGIN;
  const local = /^http:\/\/(localhost|127[.]0[.]0[.]1):([0-9]{1,5})$/.exec(origin);
  const port = Number(local?.[2]);
  const loopback = local?.[0] === origin && port >= 1 && port <= 65535;
  if (origin !== DEFAULT_ORIGIN && (!DEVELOPMENT || !loopback))
    return {
      ok: false,
      line: 'Set THROUGHPLAN_ORIGIN to the production origin or a loopback HTTP origin with a port.',
    };
  if (!loopback && env.NODE_TLS_REJECT_UNAUTHORIZED === '0')
    return { ok: false, line: 'Enable TLS verification before starting ThroughPlan Local MCP.' };
  return {
    ok: true,
    value: {
      origin,
      account: loopback ? `${local![1]}:${local![2]}` : 'throughplan.tech',
      loopback,
    },
  };
}
