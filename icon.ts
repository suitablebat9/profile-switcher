import sharp from 'sharp';
import * as fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect x="80" y="80" width="864" height="864" rx="190" fill="#17191f"/><rect x="81" y="81" width="862" height="862" rx="190" fill="none" stroke="#424651" stroke-width="3"/><g fill="none" stroke="#b7c5ff" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"><path d="M285 376h454m-115-115 115 115-115 115"/><path d="M739 648H285m115-115L285 648l115 115"/></g></svg>`;
await fs.mkdir('dist/AppIcon.iconset', { recursive: true });
for (const size of [16, 32, 128, 256, 512]) {
  await sharp(Buffer.from(svg)).resize(size).png().toFile(`dist/AppIcon.iconset/icon_${size}x${size}.png`);
  await sharp(Buffer.from(svg)).resize(size * 2).png().toFile(`dist/AppIcon.iconset/icon_${size}x${size}@2x.png`);
}
execFileSync('/usr/bin/iconutil', ['-c', 'icns', 'dist/AppIcon.iconset', '-o', 'dist/AppIcon.icns']);
console.log('Built application icon.');
