import process from 'node:process';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'));
function packageAt(name, require) {
  let folder = dirname(realpathSync(require.resolve(name)));
  for (;;) {
    const manifest = join(folder, 'package.json');
    if (existsSync(manifest) && readJSON(manifest).name === name)
      return { folder, manifest: readJSON(manifest) };
    const parent = dirname(folder);
    if (parent === folder) throw new Error(`Package metadata missing: ${name}`);
    folder = parent;
  }
}
export function runtimeNotice() {
  const inventory = readJSON(
    existsSync(join(root, 'test/runtime-dependencies.json'))
      ? join(root, 'test/runtime-dependencies.json')
      : join(root, 'runtime-dependencies.json'),
  );
  const remaining = new Map(inventory.map((entry) => [entry.name, entry.version]));
  const packages = new Map();
  const pending = [createRequire(join(root, 'package.json'))];
  while (pending.length && remaining.size) {
    const require = pending.shift();
    for (const [name, version] of remaining) {
      let found;
      try {
        found = packageAt(name, require);
      } catch {
        continue;
      }
      if (found.manifest.version !== version) throw new Error(`Runtime version differs: ${name}`);
      const license = ['LICENSE', 'LICENSE.md', 'LICENSE.txt'].find((file) =>
        existsSync(join(found.folder, file)),
      );
      if (!license) throw new Error(`License text missing: ${name}`);
      packages.set(
        name,
        `${name}@${version} (${found.manifest.license})\n\n${readFileSync(join(found.folder, license), 'utf8').trim()}\n`,
      );
      remaining.delete(name);
      pending.push(createRequire(join(found.folder, 'package.json')));
    }
  }
  if (remaining.size)
    throw new Error(`Runtime licenses missing: ${[...remaining.keys()].join(', ')}`);
  return inventory.map(({ name }) => packages.get(name)).join('\n---\n\n');
}
export async function buildDoor({
  outdir = join(root, 'dist-public'),
  shared = join(root, '../../packages/shared/src/agent-tools/index.ts'),
  dev = false,
} = {}) {
  outdir = resolve(outdir);
  shared = resolve(shared);
  const result = await build({
    absWorkingDir: root,
    entryPoints: ['src/index.ts'],
    outfile: join(outdir, 'index.js'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    minify: false,
    sourcemap: false,
    legalComments: 'none',
    metafile: true,
    logLevel: 'silent',
    alias: { '@throughplan/shared/agent-tools': shared },
    plugins: dev
      ? []
      : [
          {
            name: 'public-origin',
            setup(context) {
              context.onResolve({ filter: /^\.\/dev\.ts$/ }, ({ resolveDir }) => ({
                path: join(resolveDir, 'dev.public.ts'),
              }));
            },
          },
        ],
  });
  mkdirSync(outdir, { recursive: true });
  writeFileSync(join(outdir, 'NOTICE'), runtimeNotice());
  return result.metafile;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const options = {};
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dev') options.dev = true;
    else if ((arg === '--outdir' || arg === '--shared') && args[i + 1]) {
      const value = args[++i];
      options[arg === '--outdir' ? 'outdir' : 'shared'] = isAbsolute(value)
        ? value
        : resolve(value);
    } else throw new Error(`Unknown or incomplete build option: ${arg}`);
  }
  await buildDoor(options);
}
