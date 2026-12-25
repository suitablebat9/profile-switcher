import { test, expect, beforeAll } from 'bun:test';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { handle } from '../site/serve';
const directory = path.resolve('site/dist');
beforeAll(async () => { await import('../site/build'); }, 120_000);
test('download links and access note match the release contract', async () => {
  const html = await fs.readFile(path.join(directory, 'index.html'), 'utf8'), release = await Bun.file('site/release.json').json();
  expect(html).toContain(`https://github.com/suitablebat9/profile-switcher/releases/download/v${release.version}/${release.file}`);
  if (release.private) expect(html).toContain('GitHub repository access is required'); else expect(html).not.toContain('GitHub repository access is required');
  expect(html.toLowerCase()).not.toContain('bambu'); expect(html).toContain('Not Apple-notarized'); expect(html).toContain('Apple Silicon');
  expect(html).not.toContain('works with every app'); expect(release.sha256).toMatch(/^[a-f0-9]{64}$/);
});
test('relative assets and internal anchors resolve', async () => {
  const html = await fs.readFile(path.join(directory, 'index.html'), 'utf8');
  for (const match of html.matchAll(/(?:href|src)="\.\/([^"]+)"/g)) await fs.access(path.join(directory, match[1]));
  for (const match of html.matchAll(/href="#([^"]+)"/g)) expect(html).toContain(`id="${match[1]}"`);
});
test('root and mounted route serve the same page; missing paths return 404', async () => {
  const root = await handle(new Request('http://localhost/')), mounted = await handle(new Request('http://localhost/profile-switcher/'));
  expect(root.status).toBe(200); expect(await root.text()).toBe(await mounted.text());
  const missing = await handle(new Request('http://localhost/profile-switcher/no-such-page'));
  expect(missing.status).toBe(404); expect(await missing.text()).toContain('Page not found.');
  expect((await handle(new Request('http://localhost/profile-switcher'))).status).toBe(308);
});
test('metadata, social card and no-script policy are present', async () => {
  const html = await fs.readFile(path.join(directory, 'index.html'), 'utf8'), social = await sharp(path.join(directory, 'social.png')).metadata();
  expect(html).toContain('https://software.pcb-studios.com/profile-switcher/'); expect(html).toContain('summary_large_image'); expect(social.width).toBe(1200); expect(social.height).toBe(630);
  expect(html).not.toContain('<script'); expect((await handle(new Request('http://localhost/'))).headers.get('Content-Security-Policy')).toContain("script-src 'none'");
});
