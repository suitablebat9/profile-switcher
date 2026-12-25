import './build';
import { cp, mkdir } from 'node:fs/promises';
await mkdir('site/public/profile-switcher', { recursive: true });
await cp('site/dist', 'site/public/profile-switcher', { recursive: true });
await cp('site/dist/_headers', 'site/public/_headers');
await cp('site/dist/404.html', 'site/public/404.html');
