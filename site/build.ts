import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { css } from './style';

const directory = path.dirname(fileURLToPath(import.meta.url)), out = path.join(directory, 'dist');
const release = JSON.parse(await fs.readFile(path.join(directory, 'release.json'), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(release.version) || !/^Profile-Switcher-[\d.]+-arm64\.dmg$/.test(release.file)) throw new Error('Invalid release metadata.');
const repository = 'https://github.com/suitablebat9/profile-switcher';
const canonical = new URL(process.env.PROFILE_SWITCHER_SITE_URL || 'https://software.pcb-studios.com/profile-switcher/');
if (canonical.protocol !== 'https:' || canonical.username || canonical.password || canonical.search || canonical.hash || !canonical.pathname.endsWith('/')) throw new Error('The canonical URL must be HTTPS with a trailing slash and no credentials.');
const download = `${repository}/releases/download/v${release.version}/${release.file}`;
const releasePage = `${repository}/releases/tag/v${release.version}`;
const link = (href: string, label: string, className?: string) => h('a', { href, className }, label);
const question = (title: string, body: string) => h('details', null, h('summary', null, title), h('p', null, body));
const sourceItems = [
  ['Saved profiles', 'Keep separate local settings for personal, school, or work use. Add as many profiles as you need, name them, and switch from the app or menu bar.'],
  ['Save before switching', 'The app quits before its selected data is saved. The other profile is restored, then the app reopens. Interrupted switches have a recovery journal.'],
  ['Choose the included data', 'Review detected settings files and folders when adding an app. Bambu Studio has its own adapter, with plugins, logs, and caches left shared.']
];
const content = h('div', { className: 'site' },
  h('header', { className: 'nav' }, link('https://pcb-studios.com', 'PCBStudios', 'brand'), h('span', { className: 'nav-divider', 'aria-hidden': true }, '/'), h('span', { className: 'nav-product' }, 'Profile Switcher'), link(repository, 'GitHub ↗', 'nav-source')),
  h('main', null,
    h('section', { className: 'hero' },
      h('div', { className: 'hero-copy' }, h('div', { className: 'eyebrow' }, h('img', { src: './icon.png', width: 28, height: 28, alt: '' }), 'For macOS'),
        h('h1', null, 'Your profiles,', h('br'), 'your apps.'),
        h('p', { className: 'lede' }, 'Save separate settings for compatible Mac apps, with no built-in profile limit. Switch without changing macOS accounts.'),
        h('div', { className: 'actions' }, link(download, 'Download for Mac ↓', 'download'), link('#install', 'Install', 'install-link')),
        h('p', { className: 'requirements' }, `v${release.version} · Apple Silicon · macOS 13+`),
        h('p', { className: 'signing-note' }, 'Not Apple-notarized. ', link('#install', 'Installation notes.')),
        release.private ? h('p', { className: 'signing-note' }, 'GitHub repository access is required to download.') : null),
      h('figure', { className: 'app-figure' }, h('a', { href: './app-preview.png', 'aria-label': 'Open the full-size app screenshot' }, h('img', { className: 'app-preview', src: './app-preview.png', alt: 'Profile Switcher with School active and Personal saved, using sample app data.', width: 1280, height: 1040 })), h('figcaption', null, 'Actual app · sample profiles'))),
    h('section', { className: 'features' }, h('h2', null, 'What it does'), h('dl', { className: 'feature-list' }, ...sourceItems.map(([title, description]) => h('div', { key: title }, h('dt', null, title), h('dd', null, description))))),
    h('section', { id: 'install', className: 'installation' },
      h('div', { className: 'install-intro' }, h('h2', null, 'Install'), h('p', null, 'Apple Silicon Mac · macOS 13 or later.'), h('p', null, 'Tested on macOS 27.2.1. Other macOS versions have not been verified.')),
      h('div', { className: 'install-body' }, h('ol', null,
        h('li', null, h('strong', null, 'Open the DMG.'), h('p', null, 'Download the installer from GitHub, open it, and drag Profile Switcher to Applications.')),
        h('li', null, h('strong', null, 'Add an application.'), h('p', null, 'Name the initial profiles and review the selected data locations. Your current settings become the first profile. Use Add profile to create more fresh profiles whenever you need them.')),
        h('li', null, h('strong', null, 'Choose a profile.'), h('p', null, 'Save any open documents, then switch. Use Profile Switcher instead of another folder-switching command for the same data.'))),
        h('aside', { className: 'install-note' }, h('strong', null, 'If macOS blocks the app'), h('p', null, 'This release is locally signed, not Apple-notarized. Only open it if you trust the source. ', link('https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unidentified-developer-mh40616/mac', 'See Apple’s instructions.'))))),
    h('section', { className: 'questions' }, h('h2', null, 'Before you use it'),
      question('Does it work with every app?', 'No. It switches selected local files, not the whole macOS identity. Keychain credentials, cloud settings, standalone macOS preference files, shared background services, and data elsewhere remain shared. Sandboxed apps and unsafe data locations are refused.'),
      question('Where are my profiles stored?', 'Snapshots stay in Profile Switcher’s local Application Support folder. They can contain app session data, so treat them as private. They are not separately encrypted, and snapshots are retained on every switch without automatic cleanup.'),
      question('What happens if a switch is interrupted?', 'The recovery journal restores the previous files before another switch is allowed. If the target app is still running, quit it and reopen Profile Switcher. Original source folders used for an import are left unchanged.'),
      question('Can I import my existing Bambu setups?', 'The source repository includes a command for an existing Personal / School pair. It retains the current live settings in a recovery snapshot, copies supported settings from both source folders, and verifies the result. Plugins, logs, and caches remain shared.')),
    h('section', { className: 'closing' }, h('h2', null, 'Get Profile Switcher'), link(download, 'Download for Mac ↓', 'download'), link(releasePage, 'Release notes & checksum', 'release-link'))),
  h('footer', null, h('span', null, 'Profile Switcher by PCBStudios'), h('div', null, link('https://software.pcb-studios.com/cursor-clip/', 'Cursor Clip'), link('https://software.pcb-studios.com/cursor-keep/', 'Cursor Keep'), link(repository, 'GitHub'))));

function page(body: ReactNode, title: string, missing = false) {
  return '<!doctype html>' + renderToStaticMarkup(h('html', { lang: 'en' }, h('head', null,
    h('meta', { charSet: 'utf-8' }), h('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }), h('title', null, title),
    h('meta', { name: 'description', content: 'Keep separate local setups for compatible Mac apps, with no built-in profile limit. Switch with automatic saving and recovery.' }),
    !missing ? h('link', { rel: 'canonical', href: canonical.href }) : h('meta', { name: 'robots', content: 'noindex' }),
    h('link', { rel: 'icon', href: './icon.png' }), h('link', { rel: 'stylesheet', href: './style.css' }),
    !missing ? h('meta', { property: 'og:title', content: title }) : null,
    !missing ? h('meta', { property: 'og:description', content: 'Saved profiles for compatible Mac apps, with no built-in profile limit and automatic saving before each switch.' }) : null,
    !missing ? h('meta', { property: 'og:type', content: 'website' }) : null,
    !missing ? h('meta', { property: 'og:url', content: canonical.href }) : null,
    !missing ? h('meta', { property: 'og:image', content: new URL('social.png', canonical).href }) : null,
    !missing ? h('meta', { property: 'og:image:width', content: '1200' }) : null,
    !missing ? h('meta', { property: 'og:image:height', content: '630' }) : null,
    !missing ? h('meta', { name: 'twitter:card', content: 'summary_large_image' }) : null), h('body', null, body)));
}
await fs.mkdir(out, { recursive: true });
await fs.copyFile(path.join(directory, '..', 'docs', 'images', 'profile-switcher.png'), path.join(out, 'app-preview.png'));
await fs.copyFile(path.join(directory, 'assets', 'icon.png'), path.join(out, 'icon.png'));
const social = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#17191f"/><text x="76" y="94" fill="#a8adbb" font-family="Arial,sans-serif" font-size="23">PCBStudios · macOS</text><text x="72" y="280" fill="#f2f3f5" font-family="Arial,sans-serif" font-size="76" font-weight="600">Profile Switcher</text><text x="76" y="350" fill="#a8adbb" font-family="Arial,sans-serif" font-size="30">Saved profiles for compatible Mac apps.</text><g fill="none" stroke="#b7c5ff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"><path d="M805 458h265m-55-55 55 55-55 55M1070 548H805m55-55-55 55 55 55"/></g></svg>`;
await sharp(Buffer.from(social)).png().toFile(path.join(out, 'social.png'));
await fs.writeFile(path.join(out, 'index.html'), page(content, 'Profile Switcher — Profiles for your Mac apps'));
await fs.writeFile(path.join(out, '404.html'), page(h('main', { className: 'not-found' }, h('h1', null, 'Page not found.'), link(canonical.pathname, 'Back to Profile Switcher')), 'Page not found — Profile Switcher', true));
await fs.writeFile(path.join(out, 'style.css'), css);
await fs.writeFile(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${new URL('sitemap.xml', canonical).href}\n`);
await fs.writeFile(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${canonical.href}</loc></url></urlset>`);
await fs.writeFile(path.join(out, '_headers'), "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Content-Security-Policy: default-src 'self'; img-src 'self'; style-src 'self'; script-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'\n  Strict-Transport-Security: max-age=31536000\n");
console.log(out);
