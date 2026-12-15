import { McpServer } from '@modelcontextprotocol/server';
import type { Writable } from 'node:stream';
import { DOOR_TOOLS, doorDescription } from '@throughplan/shared/agent-tools';
import type { DoorConfig } from './config.ts';
import type { createTools } from './tools.ts';
import { failureResult, resultOutcome, type ToolResult } from './results.ts';
import { DOOR_VERSION } from './version.ts';
import { DOOR_INSTRUCTIONS } from './instructions.ts';
export function buildServer(
  config: DoorConfig,
  callTool: ReturnType<typeof createTools>['callTool'],
  stderr: Pick<Writable, 'write'>,
): McpServer {
  const server = new McpServer(
    { name: 'throughplan', version: DOOR_VERSION },
    { instructions: DOOR_INSTRUCTIONS },
  );
  for (const entry of DOOR_TOOLS) {
    server.registerTool(
      entry.name,
      {
        description: doorDescription(entry),
        inputSchema: {
          '~standard': {
            ...entry.input['~standard'],
            validate(input: unknown) {
              const parsed = entry.input.safeParse(input);
              return parsed.success
                ? { value: parsed.data }
                : { issues: [{ message: 'Invalid tool arguments.' }] };
            },
          },
        },
        ...(entry.scope === 'read' ? { annotations: { readOnlyHint: true } } : {}),
      },
      async (input: unknown) => {
        const start = performance.now();
        let result: ToolResult;
        try {
          result = await callTool(entry.name, input);
        } catch {
          result = failureResult({ error: 'server_error' }, config.origin);
        }
        try {
          stderr.write(
            `${entry.name} ${resultOutcome(result)} ${Math.max(0, Math.round(performance.now() - start))}\n`,
          );
        } catch {
          /* Reporting cannot change a tool result. */
        }
        return result;
      },
    );
  }
  return server;
}
