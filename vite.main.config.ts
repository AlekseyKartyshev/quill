import { defineConfig } from 'vite';
import { builtinModules } from 'node:module';
export default defineConfig({
  build: { rolldownOptions: {
    external: ['electron', ...builtinModules, ...builtinModules.map(name => `node:${name}`)],
    output: { format: 'cjs', entryFileNames: 'index.cjs' },
  } },
});
