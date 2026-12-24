import * as fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { exists } from './src/engine';
import { macHost, plist } from './src/mac-host';
const result = JSON.parse(await fs.readFile('.package-result.json', 'utf8'));
const target = '/Applications/Profile Switcher.app', token = randomUUID();
const staging = `/Applications/.Profile-Switcher-${token}.app`, backup = `/Applications/.Profile-Switcher-previous-${token}.app`;
const hadPrevious = await exists(target);
if (hadPrevious) {
  const id = await plist(path.join(target, 'Contents', 'Info.plist'), 'CFBundleIdentifier');
  if (id !== 'local.profileswitcher.desktop') throw new Error('An unrelated app occupies the install path. Refusing overwrite.');
  if (await macHost.running({ appPath: target } as any)) throw new Error('Quit Profile Switcher before updating.');
}
await fs.cp(result.app, staging, { recursive: true, verbatimSymlinks: true });
execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', staging]);
if (hadPrevious) await fs.rename(target, backup);
try { await fs.rename(staging, target); } catch (e) { if (hadPrevious) await fs.rename(backup, target); throw e; }
execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', target]);
if (hadPrevious) await fs.rm(backup, { recursive: true }); // Regenerable previous program bundle only; profile data is elsewhere.
console.log('Installed and signature-verified /Applications/Profile Switcher.app');
