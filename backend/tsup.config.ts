import { defineConfig } from 'tsup';

// Lambda bundle: one CommonJS file (dist/handler.js). Dependencies stay in
// node_modules, except ESM-only packages, which must be bundled so they get
// converted to CommonJS (require() of an ES module fails on the Lambda runtime).
export default defineConfig({
    entry: ['src/handler.ts'],
    format: ['cjs'],
    outDir: 'dist',
    splitting: false,
    noExternal: ['jose'],
});
