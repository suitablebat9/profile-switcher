import { defineConfig, triggers } from 'cf/config';
export default defineConfig({ worker: {
  name: 'pcbstudios-profile-switcher', compatibilityDate: '2026-12-24',
  workersDev: false, previewUrls: false,
  triggers: [triggers.fetch({ pattern: 'software.pcb-studios.com/profile-switcher*', zone: 'pcb-studios.com' })],
  assets: { htmlHandling: 'auto-trailing-slash', notFoundHandling: '404-page' }
} });
