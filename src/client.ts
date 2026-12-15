import type { z } from 'zod';
import {
  DOOR_HANDSHAKE_PATH,
  doorPath,
  doorHandshakeSchema,
  doorErrorSchema,
  doorReadResponseSchema,
  doorReadProposalResponseSchema,
  doorProposeResponseSchema,
  doorWithdrawResponseSchema,
  type DoorHandshake,
  type DoorError,
  type DoorToolName,
} from '@throughplan/shared/agent-tools';
import type { DoorConfig } from './config.ts';
export const RESPONSE_MAX_BYTES = 128 * 1024;
export const REQUEST_TIMEOUT_MS = 20_000;
export type Fetch = typeof globalThis.fetch;
export type TransportCode = 'unreachable' | 'timeout' | 'bad_response';
export type Reply<T> =
  | { kind: 'ok'; value: T }
  | { kind: 'api'; status: number; error: DoorError; retryAfter: string | null }
  | { kind: 'failure'; code: TransportCode };
class Timeout extends Error {}
class BadResponse extends Error {}
const redirectFailure = (error: unknown) =>
  error instanceof Error &&
  error.cause instanceof Error &&
  error.cause.message === 'unexpected redirect';
export function createClient(config: DoorConfig, fetch: Fetch) {
  async function request<T>(
    token: string,
    path: string,
    method: 'GET' | 'POST',
    schema: z.ZodType<T>,
    input?: unknown,
  ): Promise<Reply<T>> {
    const controller = new AbortController();
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new Timeout());
      }, REQUEST_TIMEOUT_MS);
    });
    const receive = async (): Promise<Reply<T>> => {
      let response: Response;
      try {
        response = await fetch(config.origin + path, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
            ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
          },
          credentials: 'omit',
          redirect: 'error',
          signal: controller.signal,
          ...(method === 'POST' ? { body: JSON.stringify(input) } : {}),
        });
      } catch (error) {
        if (timedOut) throw new Timeout();
        return { kind: 'failure', code: redirectFailure(error) ? 'bad_response' : 'unreachable' };
      }
      try {
        if (
          response.redirected ||
          (response.status >= 300 && response.status < 400) ||
          response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !==
            'application/json' ||
          Number(response.headers.get('content-length')) > RESPONSE_MAX_BYTES
        )
          throw new BadResponse();
        const chunks: Uint8Array[] = [];
        let bytes = 0;
        if (response.body) {
          reader = response.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.byteLength;
            if (bytes > RESPONSE_MAX_BYTES) throw new BadResponse();
            chunks.push(value);
          }
        }
        const body = new Uint8Array(bytes);
        let offset = 0;
        for (const chunk of chunks) {
          body.set(chunk, offset);
          offset += chunk.byteLength;
        }
        const text = new TextDecoder('utf-8', { fatal: true }).decode(body);
        if (text.includes(token)) throw new BadResponse();
        const raw: unknown = JSON.parse(text);
        if (JSON.stringify(raw).includes(token)) throw new BadResponse();
        if (response.status === 200) {
          const parsed = schema.safeParse(raw);
          if (!parsed.success) throw new BadResponse();
          return { kind: 'ok', value: parsed.data };
        }
        if (response.status < 400 || response.status > 599) throw new BadResponse();
        const parsed = doorErrorSchema.safeParse(raw);
        if (!parsed.success) throw new BadResponse();
        return {
          kind: 'api',
          status: response.status,
          error: parsed.data,
          retryAfter: response.headers.get('retry-after'),
        };
      } catch {
        if (timedOut) throw new Timeout();
        return { kind: 'failure', code: 'bad_response' };
      } finally {
        if (!reader && response.body) void response.body.cancel().catch(() => {});
      }
    };
    try {
      return await Promise.race([receive(), expired]);
    } catch (error) {
      return { kind: 'failure', code: error instanceof Timeout ? 'timeout' : 'bad_response' };
    } finally {
      clearTimeout(timer);
      if (reader) void reader.cancel().catch(() => {});
    }
  }
  return {
    handshake: (token: string): Promise<Reply<DoorHandshake>> =>
      request(token, DOOR_HANDSHAKE_PATH, 'GET', doorHandshakeSchema),
    tool: (token: string, name: DoorToolName, input: unknown): Promise<Reply<unknown>> => {
      const schema: z.ZodType<unknown> =
        name === 'read_proposal'
          ? doorReadProposalResponseSchema
          : name === 'propose_changes'
            ? doorProposeResponseSchema
            : name === 'withdraw_proposal'
              ? doorWithdrawResponseSchema
              : doorReadResponseSchema;
      return request(token, doorPath(name), 'POST', schema, input);
    },
  };
}
