import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerZIP } from '@electron-forge/maker-zip';
import { VitePlugin } from '@electron-forge/plugin-vite';
import path from 'node:path';

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    executableName: 'Quill',
    icon: path.resolve('assets/quill'),
    extraResource: [path.resolve('assets/quill.png')],
    ...(process.env.QUILL_ELECTRON_CACHE ? { download: { cacheRoot: process.env.QUILL_ELECTRON_CACHE } } : {}),
  },
  rebuildConfig: {},
  makers: [new MakerZIP({}, ['win32', 'darwin', 'linux'])],
  plugins: [new VitePlugin({
    build: [
      { entry: 'src/main/index.ts', config: 'vite.main.config.ts', target: 'main' },
      { entry: 'src/preload/index.ts', config: 'vite.preload.config.ts', target: 'preload' },
    ],
    renderer: [{ name: 'main_window', config: 'vite.renderer.config.ts' }],
  })],
};
export default config;
