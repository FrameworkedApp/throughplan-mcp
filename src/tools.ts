import { createHash } from 'node:crypto';
import {
  DOOR_TOOLS,
  type DoorHandshake,
  type DoorScope,
  type DoorToolName,
} from '@throughplan/shared/agent-tools';
import { DOOR_CONTRACTS_ACCEPTED } from './contracts.ts';
import type { DoorConfig } from './config.ts';
import { createClient, type Fetch, type Reply } from './client.ts';
import { failureResult, successResult, type Failure, type ToolResult } from './results.ts';
import { isToken, type TokenSource } from './token.ts';
export function retrySeconds(value: string | null): number {
  const text = value?.trim() ?? '';
  if (!/^[0-9]+$/.test(text)) return 1;
  const seconds = Number(text);
  return seconds > 300 ? 300 : seconds >= 1 ? seconds : 1;
}
export function createTools(config: DoorConfig, tokenSource: TokenSource, fetch: Fetch) {
  const client = createClient(config, fetch);
  let seen: string | undefined, refused: string | undefined;
  let handshake: { digest: string; scopes: DoorHandshake['scopes'] } | undefined;
  let pending: { digest: string; promise: Promise<DoorHandshake['scopes'] | Failure> } | undefined;
  const backoffs = new Map<DoorScope, { digest: string; until: number; failure: Failure }>();
  const blocked = (scope: DoorScope, digest: string): Failure | undefined => {
    const value = backoffs.get(scope);
    if (!value || value.digest !== digest) return;
    const remaining = Math.ceil((value.until - Date.now()) / 1000);
    if (remaining <= 0) {
      backoffs.delete(scope);
      return;
    }
    return { ...value.failure, retry_after: Math.min(300, remaining) };
  };
  const failure = (
    reply: Exclude<Reply<unknown>, { kind: 'ok' }>,
    digest: string,
    scope: DoorScope,
  ): Failure => {
    if (reply.kind === 'failure') {
      if (reply.code === 'bad_response' && handshake?.digest === digest) handshake = undefined;
      return { error: reply.code };
    }
    if (reply.status === 401) {
      refused = digest;
      if (handshake?.digest === digest) handshake = undefined;
    }
    const result: Failure = {
      error: reply.error.error,
      ...(reply.error.details ? { details: reply.error.details } : {}),
    };
    if (reply.status === 429 || ([409, 503].includes(reply.status) && reply.retryAfter !== null)) {
      result.retry_after = retrySeconds(reply.retryAfter);
      if (seen === digest)
        backoffs.set(scope, {
          digest,
          until: Date.now() + result.retry_after * 1000,
          failure: result,
        });
    }
    return result;
  };
  const negotiate = async (
    token: string,
    digest: string,
  ): Promise<DoorHandshake['scopes'] | Failure> => {
    if (handshake?.digest === digest) return handshake.scopes;
    const wait = blocked('read', digest);
    if (wait) return wait;
    if (pending?.digest === digest) return pending.promise;
    const operation = {
      digest,
      promise: (async (): Promise<DoorHandshake['scopes'] | Failure> => {
        const reply = await client.handshake(token);
        if (reply.kind !== 'ok') {
          if (reply.kind === 'api' && reply.status === 404)
            return { error: 'contract_mismatch', mismatch: 'older' };
          return failure(reply, digest, 'read');
        }
        if (!DOOR_CONTRACTS_ACCEPTED.includes(reply.value.contract))
          return {
            error: 'contract_mismatch',
            mismatch:
              reply.value.contract < Math.min(...DOOR_CONTRACTS_ACCEPTED) ? 'older' : 'update',
          };
        if (seen === digest) handshake = { digest, scopes: reply.value.scopes };
        return reply.value.scopes;
      })(),
    };
    pending = operation;
    try {
      return await operation.promise;
    } finally {
      if (pending === operation) pending = undefined;
    }
  };
  return {
    async callTool(name: DoorToolName, raw: unknown): Promise<ToolResult> {
      let token: string | undefined;
      try {
        const entry = DOOR_TOOLS.find((tool) => tool.name === name);
        if (!entry) return failureResult({ error: 'validation_failed' }, config.origin);
        const parsed = entry.input.safeParse(raw);
        if (!parsed.success) return failureResult({ error: 'validation_failed' }, config.origin);
        try {
          token = await tokenSource(config.account);
        } catch {
          token = undefined;
        }
        if (!isToken(token)) {
          handshake = undefined;
          seen = undefined;
          backoffs.clear();
          return failureResult(
            { error: 'setup_needed', invalidEnvironmentToken: tokenSource.kind === 'environment' },
            config.origin,
          );
        }
        const digest = createHash('sha256').update(token).digest('hex');
        if (seen !== digest) {
          seen = digest;
          handshake = undefined;
          backoffs.clear();
        }
        if (refused === digest) return failureResult({ error: 'unauthenticated' }, config.origin);
        const wait = blocked(entry.scope, digest);
        if (wait) return failureResult(wait, config.origin);
        const scopes = await negotiate(token, digest);
        if ('error' in scopes) return failureResult(scopes, config.origin);
        if (!(scopes as readonly string[]).includes(entry.scope))
          return failureResult({ error: 'insufficient_scope' }, config.origin);
        const reply = await client.tool(token, name, parsed.data);
        return reply.kind === 'ok'
          ? successResult(reply.value, config.origin, name === 'propose_changes')
          : failureResult(failure(reply, digest, entry.scope), config.origin);
      } catch {
        return failureResult({ error: 'server_error' }, config.origin);
      } finally {
        // eslint-disable-next-line no-useless-assignment -- End this call's credential reference.
        token = undefined;
      }
    },
  };
}
