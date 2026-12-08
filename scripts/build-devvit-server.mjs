import fs from 'node:fs';
import { build } from 'esbuild';

fs.rmSync('dist-server', { recursive: true, force: true });

await build({
  entryPoints: ['src/server/index.ts'],
  outfile: 'dist-server/index.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  minify: true,
  sourcemap: false,
});

console.log('Built clean minified Devvit server -> dist-server/index.cjs');
