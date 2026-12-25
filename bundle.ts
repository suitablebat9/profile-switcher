import * as fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
export async function createBundle(output: string, name: string, identifier: string) {
  if (process.platform !== 'darwin') throw new Error('macOS is required to package this application.');
  try { await fs.access('node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'); }
  catch {
    // Electron can install its binary lazily. Packaging must also work before the first app launch.
    execFileSync(process.execPath, [path.resolve('node_modules/electron/install.js')], { stdio: 'inherit' });
  }
  await fs.cp('node_modules/electron/dist/Electron.app', output, { recursive: true, verbatimSymlinks: true });
  const contents = path.join(output, 'Contents'), info = path.join(contents, 'Info.plist');
  const version = (await Bun.file('package.json').json()).version;
  for (const [key, value] of Object.entries({ CFBundleName: name, CFBundleDisplayName: name, CFBundleIdentifier: identifier, CFBundleShortVersionString: version, CFBundleVersion: version })) execFileSync('/usr/libexec/PlistBuddy', ['-c', `Set :${key} ${value}`, info]);
  await fs.rm(path.join(contents, 'Resources', 'default_app.asar'), { force: true });
  await fs.copyFile('node_modules/electron/dist/LICENSE', path.join(contents, 'Resources', 'Electron-LICENSE'));
  await fs.copyFile('node_modules/electron/dist/LICENSES.chromium.html', path.join(contents, 'Resources', 'Chromium-LICENSES.html'));
  const appDir = path.join(contents, 'Resources', 'app'); await fs.mkdir(appDir, { recursive: true }); return appDir;
}
export async function sealBundle(bundle: string) {
  // Build outside synced folders: the file provider otherwise reintroduces Finder metadata after signing.
  for (const attribute of ['com.apple.FinderInfo', 'com.apple.ResourceFork']) {
    try { execFileSync('/usr/bin/xattr', ['-dr', attribute, bundle], { stdio: 'pipe' }); } catch { /* absent attributes */ }
  }
  execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'pipe' });
  execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle], { stdio: 'pipe' });
  async function links(dir: string): Promise<void> {
    for (const name of await fs.readdir(dir)) {
      const file = path.join(dir, name), stat = await fs.lstat(file);
      if (stat.isSymbolicLink()) { const target = await fs.realpath(file); if (!target.startsWith(bundle + '/')) throw new Error('App contains a link outside its bundle.'); }
      else if (stat.isDirectory()) await links(file);
    }
  }
  await links(bundle);
}
