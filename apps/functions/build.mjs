import * as esbuild from 'esbuild';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = resolve(__dirname, 'dist');

if (existsSync(distDir)) {
  rmSync(distDir, { force: true, recursive: true });
}
mkdirSync(distDir, { recursive: true });

await esbuild.build({
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"
  },
  bundle: true,
  entryPoints: [join(__dirname, 'src', 'index.ts')],
  external: ['firebase-admin', 'firebase-admin/*', 'firebase-functions', 'firebase-functions/*'],
  format: 'esm',
  logLevel: 'info',
  outfile: join(distDir, 'index.mjs'),
  platform: 'node',
  sourcemap: true,
  target: 'node24'
});

const sourcePkg = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf-8'));

const deployPkg = {
  dependencies: {
    'firebase-admin': sourcePkg.dependencies['firebase-admin'],
    'firebase-functions': sourcePkg.dependencies['firebase-functions']
  },
  engines: sourcePkg.engines,
  main: 'index.mjs',
  name: sourcePkg.name,
  type: 'module',
  version: sourcePkg.version
};

writeFileSync(join(distDir, 'package.json'), `${JSON.stringify(deployPkg, null, 2)}\n`);
console.info('Functions ESM bundle ready at apps/functions/dist/index.mjs');
