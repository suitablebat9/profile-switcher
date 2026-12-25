import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';
export default defineConfig({ publicDir: 'site/public', build: { outDir: 'site/host-dist', rollupOptions: { input: 'site/host.html' } }, plugins: [cloudflare()] });
