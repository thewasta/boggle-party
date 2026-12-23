import { defineConfig } from 'tsup';

// Do not enable `dts`/`experimentalDts`: TypeScript 7 ships no classic JS API,
// which tsup's declaration emit requires. Type-check with `pnpm type-check` (tsc).
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'es2022',
  clean: true,
  sourcemap: true,
  splitting: false,
  minify: false,
});
