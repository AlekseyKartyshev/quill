import { defineConfig } from 'vite';
// A sandboxed preload must be one CommonJS bundle, with only Electron external.
export default defineConfig({
  build: { rolldownOptions: {
    external: ['electron'],
    output: { format: 'cjs', entryFileNames: 'preload.cjs', codeSplitting: false },
  } },
});
