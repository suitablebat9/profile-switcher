import * as fs from 'node:fs/promises';
import sharp from 'sharp';
await fs.mkdir('dist', { recursive: true });
await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 18 18"><g fill="none" stroke="black" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5h14m-4-4 4 4-4 4M16 13H2m4-4-4 4 4 4"/></g></svg>')).png().toFile('dist/tray.png');
for (const entry of ['main', 'preload']) {
  const result = await Bun.build({ entrypoints: [`src/${entry}.ts`], outdir: 'dist', naming: `${entry}.cjs`, target: 'node', format: 'cjs', external: ['electron'], minify: false });
  if (!result.success) throw new Error(result.logs.join('\n'));
}
const result = await Bun.build({ entrypoints: ['src/renderer.ts'], outdir: 'dist', target: 'browser', minify: true });
if (!result.success) throw new Error(result.logs.join('\n'));
await fs.copyFile('src/style.css', 'dist/style.css');
await fs.writeFile('dist/index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>Profile Switcher</title><link rel="stylesheet" href="style.css"></head><body><div id="app"></div><script src="renderer.js"></script></body></html>`);
console.log('Built desktop app, sandboxed preload, and local renderer.');
