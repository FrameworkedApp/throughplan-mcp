import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { DOOR_TOOLS, doorDescription, DOOR_NOTICE } from '@throughplan/shared/agent-tools';
import { peer, serverInfoMetaKey } from './protocol.ts';
import { DOOR_VERSION } from '../src/version.ts';
import { stdioToken } from './stdio-token.ts';
import { handshake, envelope, proposal } from './fixture.ts';
type Listed = {
  name: string;
  description: string;
  annotations?: { readOnlyHint?: boolean };
  inputSchema: unknown;
  _meta?: Record<string, unknown>;
};
for (const era of ['modern', 'legacy'] as const)
  for (const withoutTemporal of [false, true])
    it(`door: spawned ${era} opening (polyfill=${withoutTemporal}) lists the exact tools and returns only protocol plus safe diagnostics`, async () => {
      const requests: {
          path: string;
          headers: Record<string, string | string[] | undefined>;
          body: unknown;
        }[] = [],
        id = randomUUID();
      const server = createServer(async (req, res) => {
        let body = '';
        for await (const chunk of req) body += String(chunk);
        requests.push({
          path: req.url ?? '',
          headers: req.headers,
          body: body ? JSON.parse(body) : null,
        });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify(
            req.url === '/api/v1/door'
              ? handshake()
              : req.url?.endsWith('propose_changes')
                ? proposal(id)
                : envelope({ fictional: { untrusted_text: 'Fictional today' } }),
          ),
        );
      });
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      let client: Awaited<ReturnType<typeof peer>> | undefined;
      try {
        client = await peer(era, origin, { withoutTemporal });
        const result = client.opened.result!;
        const info =
          era === 'legacy'
            ? result.serverInfo
            : (result._meta as Record<string, unknown>)?.[serverInfoMetaKey];
        expect(info).toMatchObject({ name: 'throughplan', version: DOOR_VERSION });
        const capabilities = client.opened.result!.capabilities as Record<string, unknown>;
        expect(capabilities).not.toHaveProperty('resources');
        expect(capabilities).not.toHaveProperty('prompts');
        const listed = await client.request('tools/list');
        const tools = listed.result!.tools as Listed[];
        expect(tools.map((tool) => tool.name)).toEqual(DOOR_TOOLS.map((tool) => tool.name));
        expect(tools.map((tool) => tool.description)).toEqual(DOOR_TOOLS.map(doorDescription));
        expect(tools.filter((tool) => tool.annotations?.readOnlyHint === true)).toHaveLength(10);
        expect(tools.map((tool) => tool.inputSchema)).toEqual(
          DOOR_TOOLS.map((entry) =>
            z.toJSONSchema(entry.input, { io: 'input', target: 'draft-2020-12' }),
          ),
        );
        for (const tool of tools) {
          expect(tool._meta ?? {}).not.toHaveProperty('anthropic/requiresUserInteraction');
          expect(tool).not.toHaveProperty('outputSchema');
        }
        const canary = 'fictional-refused-argument-canary';
        const invalid = await client.request('tools/call', {
          name: 'read_today',
          arguments: { [canary]: canary },
        });
        expect(invalid.result!.isError).toBe(true);
        expect(JSON.stringify(invalid)).not.toContain(canary);
        expect(requests).toHaveLength(0);
        const nested = await client.request('tools/call', {
          name: 'propose_changes',
          arguments: { operations: [{ op: canary, params: { [canary]: canary } }] },
        });
        expect(nested.result!.isError).toBe(true);
        expect(JSON.stringify(nested)).not.toContain(canary);
        expect(requests).toHaveLength(0);
        const today = await client.request('tools/call', { name: 'read_today', arguments: {} });
        const content = today.result!.content as { type: string; text: string }[];
        expect(content).toHaveLength(1);
        expect(JSON.parse(content[0]!.text)).toEqual({
          ok: true,
          notice: DOOR_NOTICE,
          data: { fictional: { untrusted_text: 'Fictional today' } },
        });
        const proposed = await client.request('tools/call', {
          name: 'propose_changes',
          arguments: { operations: [{ op: 'replan_today', params: {} }] },
        });
        const value = JSON.parse((proposed.result!.content as { text: string }[])[0]!.text);
        expect(value.review_url).toBe(`${origin}/planny/${id}`);
        expect(value.hint).toContain('Sign in');
        expect(requests.map((request) => request.path)).toEqual([
          '/api/v1/door',
          '/api/v1/door/tools/read_today',
          '/api/v1/door/tools/propose_changes',
        ]);
        for (const request of requests) {
          expect(request.headers.authorization).toBe('Bearer ' + stdioToken());
          expect(request.headers.cookie).toBeUndefined();
        }
        await client.close();
        const frames = client.stdout
          .trimEnd()
          .split('\n')
          .map((line) => JSON.parse(line));
        expect(frames.length).toBe(client.frames.length);
        for (const frame of frames) expect(frame.jsonrpc).toBe('2.0');
        expect(client.stdout).not.toContain(stdioToken());
        expect(client.stderr).not.toContain(stdioToken());
        expect(client.stderr).not.toContain(canary);
        expect(client.stderr).not.toContain('Fictional today');
        const diagnostics = client.stderr.trimEnd().split('\n');
        expect(diagnostics).toHaveLength(2);
        for (const line of diagnostics)
          expect(line).toMatch(/^(?:read_today|propose_changes) ok [0-9]+$/);
        client = undefined;
      } finally {
        if (client) await client.close();
        await new Promise<void>((resolve, reject) =>
          server.close((error) => (error ? reject(error) : resolve())),
        );
      }
    }, 20000);
