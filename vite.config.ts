import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';
process.env.PROFILE_SWITCHER_SITE_URL ||= 'https://software.pcb-studios.com/profile-switcher/';
await import('./site/prepare-host');
export default defineConfig({ publicDir: 'site/public', build: { outDir: 'site/host-dist', rollupOptions: { input: 'site/host.html' } }, plugins: [cloudflare()] });
