import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ command }) => ({
  base: './',
  plugins: [react(), {
    name: 'quill-csp',
    transformIndexHtml: html => html.replace('__DEV_SCRIPT_POLICY__', command === 'serve' ? "'unsafe-inline'" : ''),
  }],
}));
