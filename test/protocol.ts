import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stdioToken } from './stdio-token.ts';
import { pathToFileURL } from 'node:url';
const physical = realpathSync(
  createRequire(import.meta.url).resolve('@modelcontextprotocol/server'),
);
const sdkRequire = createRequire(pathToFileURL(physical));
const core = await import(
  pathToFileURL(sdkRequire.resolve('@modelcontextprotocol/core/internal')).href
);
function removeTemporal() {
  if (!Reflect.deleteProperty(globalThis, 'Temporal'))
    throw new Error('Fictional Temporal removal failed');
}
export const serverInfoMetaKey = core.SERVER_INFO_META_KEY;
export type Frame = { id?: number; result?: Record<string, unknown>; error?: unknown };
export async function peer(
  era: 'modern' | 'legacy',
  origin: string,
  options: { node?: string; withoutTemporal?: boolean; entry?: string } = {},
) {
  const folder = mkdtempSync(join(tmpdir(), 'fictional-door-startup-'));
  const preload = join(folder, 'startup.mjs');
  let entry = options.entry;
  if (!entry) {
    const built = spawnSync(
      process.execPath,
      [
        'build.mjs',
        '--dev',
        '--outdir',
        folder,
        ...(process.env.FICTIONAL_DOOR_SHARED
          ? ['--shared', process.env.FICTIONAL_DOOR_SHARED]
          : []),
      ],
      { cwd: new URL('../', import.meta.url), encoding: 'utf8' },
    );
    if (built.status !== 0) {
      rmSync(folder, { recursive: true, force: true });
      throw new Error('Fictional development bundle failed to build');
    }
    entry = join(folder, 'index.js');
  }
  writeFileSync(
    preload,
    `import { registerHooks } from 'node:module';
    ${options.withoutTemporal ? `(${removeTemporal.toString()})();` : ''}
    const native = globalThis.Temporal !== undefined;
    registerHooks({resolve(specifier, context, next) {
      if (specifier === 'temporal-polyfill/global' || /(?:^|\\/)boot[.]js$/.test(specifier)) {
        if (process.env.THROUGHPLAN_TOKEN !== undefined) throw Error('Fictional capture ordering failed');
      }
      if (native && specifier === 'temporal-polyfill/global') throw Error('Fictional native Temporal loaded a polyfill');
      if (/(?:^|\\/)boot[.]js$/.test(specifier) && globalThis.Temporal === undefined) throw Error('Fictional Temporal boot ordering failed');
      return next(specifier, context);
    }});`,
  );

  const child = spawn(
    options.node ?? process.env.FICTIONAL_DOOR_NODE ?? process.execPath,
    ['--import', preload, entry],
    {
      cwd: new URL('../', import.meta.url),
      env: { ...process.env, THROUGHPLAN_ORIGIN: origin, THROUGHPLAN_TOKEN: stdioToken() },
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  );
  let stdout = '',
    stderr = '',
    buffer = '',
    nextId = 0;
  const frames: Frame[] = [],
    pending = new Map<
      number,
      {
        resolve(frame: Frame): void;
        reject(error: Error): void;
        timer: ReturnType<typeof setTimeout>;
      }
    >();
  const closed = new Promise<number | null>((resolve) => child.on('exit', resolve));
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
    buffer += chunk;
    for (;;) {
      const index = buffer.indexOf('\n');
      if (index === -1) break;
      const line = buffer.slice(0, index);
      buffer = buffer.slice(index + 1);
      try {
        const frame = JSON.parse(line) as Frame;
        frames.push(frame);
        if (typeof frame.id === 'number') {
          const waiter = pending.get(frame.id);
          if (waiter) {
            clearTimeout(waiter.timer);
            pending.delete(frame.id);
            waiter.resolve(frame);
          }
        }
      } catch {
        for (const waiter of pending.values()) {
          clearTimeout(waiter.timer);
          waiter.reject(new Error('Fictional stdout was not JSON-RPC'));
        }
        pending.clear();
      }
    }
  });
  child.on('error', () => {
    for (const waiter of pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error('Fictional peer failed to spawn'));
    }
    pending.clear();
  });
  const meta = {
    [core.PROTOCOL_VERSION_META_KEY]: '2026-07-28',
    [core.CLIENT_INFO_META_KEY]: { name: 'fictional-client', version: '1.0.0' },
    [core.CLIENT_CAPABILITIES_META_KEY]: {},
  };
  const request = (method: string, params: Record<string, unknown> = {}): Promise<Frame> =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Fictional protocol peer timed out'));
      }, 10000);
      pending.set(id, { resolve, reject, timer });
      child.stdin.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id,
          method,
          params: era === 'modern' ? { ...params, _meta: meta } : params,
        }) + '\n',
      );
    });
  try {
    const opened = await request(
      era === 'modern' ? 'server/discover' : 'initialize',
      era === 'modern'
        ? {}
        : {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'fictional-client', version: '1.0.0' },
          },
    );
    if (!opened.result) throw new Error('Fictional opening failed');
    if (era === 'legacy')
      child.stdin.write(
        JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n',
      );
    return {
      opened,
      request,
      frames,
      get stdout() {
        return stdout;
      },
      get stderr() {
        return stderr;
      },
      async close() {
        child.stdin.end();
        const timer = setTimeout(() => child.kill('SIGTERM'), 2000);
        try {
          const code = await closed;
          if (code !== 0) throw new Error('Fictional peer did not close cleanly');
        } finally {
          clearTimeout(timer);
          for (const waiter of pending.values()) clearTimeout(waiter.timer);
          pending.clear();
          rmSync(folder, { recursive: true, force: true });
        }
      },
    };
  } catch (error) {
    child.stdin.end();
    child.kill('SIGTERM');
    await closed;
    rmSync(folder, { recursive: true, force: true });
    throw error;
  }
}
