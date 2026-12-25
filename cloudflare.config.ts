import { defineConfig } from 'cf/config';
export default defineConfig({ worker: {
  name: 'pcbstudios-profile-switcher', compatibilityDate: '2026-12-24',
  workersDev: true, previewUrls: false,
  assets: { htmlHandling: 'auto-trailing-slash', notFoundHandling: '404-page' }
} });
