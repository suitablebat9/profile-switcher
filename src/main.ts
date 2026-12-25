import { app, BrowserWindow, ipcMain, dialog, Menu, nativeImage, shell, Tray } from 'electron';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { Engine, exists, type Entry } from './engine';
import { macHost, plist } from './mac-host';
import { bambuLocations } from './adapters';
import { matchingApp } from './foreground';
const exec = promisify(execFile);
app.setName('Profile Switcher');
const testMode = process.argv.includes('--fixture');
const fixtureHome = process.env.PROFILE_SWITCHER_FIXTURE_ROOT;
if (testMode && (!fixtureHome || !path.resolve(fixtureHome).includes('/work/'))) throw new Error('Fixture mode requires a disposable work directory.');
if (testMode) app.setPath('userData', path.join(fixtureHome!, 'shell'));
const library = testMode ? path.join(fixtureHome!, 'Library') : path.join(os.homedir(), 'Library');
const root = path.join(library, 'Application Support', 'Profile Switcher');
let win: BrowserWindow;
let engine: Engine;
let fatal = '';
let pending: { appPath: string; bundleId: string; name: string; icon: string; paths: string[]; sandboxed: boolean; compatibilityNote?: string } | null = null;
let mutation = false;
let quitting = false;
let tray: Tray;
type Foreground = { name: string; bundleId: string; appPath: string };
let foreground: Foreground | null = null;
async function detectForeground() {
  const script = 'ObjC.import("AppKit"); var a=$.NSWorkspace.sharedWorkspace.frontmostApplication; JSON.stringify({name:ObjC.unwrap(a.localizedName),bundleId:ObjC.unwrap(a.bundleIdentifier),appPath:ObjC.unwrap(a.bundleURL.path),pid:Number(a.processIdentifier)})';
  const { stdout } = await exec('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script], { timeout: 3000 });
  const value = JSON.parse(stdout);
  if (typeof value.appPath !== 'string' || !value.appPath.endsWith('.app') || typeof value.bundleId !== 'string') throw new Error('No application detected.');
  if (value.pid !== process.pid && value.bundleId !== 'local.profileswitcher.desktop') foreground = value;
  return foreground;
}
async function trayAction(work: () => Promise<void>) {
  if (mutation || engine?.busy || fatal) return;
  mutation = true;
  try { await work(); win.webContents.send('profiles-updated', await view()); }
  catch (e: any) { dialog.showErrorBox('Profile Switcher', e.message || 'Operation failed.'); }
  finally { mutation = false; }
}
async function showTray() {
  let current: Foreground | null;
  try { current = testMode && process.argv.includes('--tray-create-check') ? {name:'Brave Browser',bundleId:'com.brave.Browser',appPath:'/Applications/Brave Browser.app'} : testMode && process.argv.includes('--tray-check') ? { ...engine.state.apps[0] } : await detectForeground(); } catch { current = null; }
  const entry = matchingApp(engine?.state.apps || [], current);
  const locked = mutation || engine?.busy || !!fatal;
  const items: Electron.MenuItemConstructorOptions[] = [{ label: current?.name || 'No active application', enabled: false }];
  if (entry) {
    for (const [i, profile] of entry.profiles.entries()) items.push({ label: profile.name, type: 'checkbox', checked: entry.active === i, enabled: !locked && entry.active !== i, click: () => void trayAction(async () => { const m = await metadata(entry.appPath); if (m.bundleId !== entry.bundleId) throw new Error('The app identity changed.'); if (await confirmSwitch(entry, i)) { const result = await engine.switch(entry.id, i); if (!result.launched) throw new Error(result.message); } }) });
    items.push({ label: 'Add profile…', enabled: !locked, click: () => { if (mutation || engine?.busy || fatal) return; win.show(); win.focus(); win.webContents.send('new-profile', entry.id); } });
  }
  else if (current) { const target = current; items.push({ label: 'Create profiles…', enabled: !locked, click: () => void trayAction(async () => { const draft = await prepareApp(target.appPath); win.show(); win.focus(); win.webContents.send('setup-app', draft); }) }); }
  items.push({ type: 'separator' }, { label: 'Open Profile Switcher', click: () => { win.show(); win.focus(); } }, { label: 'Quit Profile Switcher', enabled: !locked, click: () => app.quit() });
  const menu = Menu.buildFromTemplate(items);
  tray.popUpContextMenu(menu);
  if (testMode && process.argv.some(arg => ['--tray-check', '--tray-create-check'].includes(arg))) {
    console.log('Native tray fixture:', JSON.stringify(menu.items.map(i => ({label:i.label,enabled:i.enabled,checked:i.checked}))));
    setTimeout(() => { tray.closeContextMenu(); const item = menu.items.filter(i => i.type === 'checkbox' && i.enabled).at(-1) || menu.items.find(i => i.label === 'Create profiles…'); item?.click(item, win, {} as any); }, 1000);
  }
}
async function metadata(appPath: string) {
  if (!path.isAbsolute(appPath) || !appPath.endsWith('.app') || await fs.realpath(appPath) !== appPath) throw new Error('Choose an installed application, not an alias.');
  const file = path.join(appPath, 'Contents', 'Info.plist');
  const bundleId = await plist(file, 'CFBundleIdentifier');
  const executable = await plist(file, 'CFBundleExecutable');
  if (!/^[A-Za-z0-9][A-Za-z0-9.-]+$/.test(bundleId) || !executable || executable.includes('/')) throw new Error('This application has invalid bundle metadata.');
  if (bundleId === 'local.profileswitcher.desktop' || appPath === app.getPath('exe').split('/Contents/')[0]) throw new Error('Profile Switcher cannot manage itself.');
  const name = await plist(file, 'CFBundleDisplayName') || await plist(file, 'CFBundleName') || path.basename(appPath, '.app');
  return { name, bundleId, executable };
}
const host = {
  running: async (entry: Entry) => testMode ? false : macHost.running(entry),
  stop: async (entry: Entry) => { if (!testMode) await macHost.stop(entry); },
  async launch(entry: Entry) {
    if (testMode) return;
    const m = await metadata(entry.appPath);
    if (m.bundleId !== entry.bundleId) throw new Error('The application identity changed.');
    await macHost.launch(entry);
  }
};
const icons = new Map<string, string>();
async function icon(p: string) {
  if (!icons.has(p)) {
    try {
      const file = await plist(path.join(p, 'Contents', 'Info.plist'), 'CFBundleIconFile');
      const filename = file.endsWith('.icns') ? file : `${file}.icns`;
      if (!file || path.basename(filename) !== filename) return '';
      const image = nativeImage.createFromPath(path.join(p, 'Contents', 'Resources', filename));
      icons.set(p, image.isEmpty() ? '' : image.resize({ width: 64 }).toDataURL());
    } catch { icons.set(p, ''); }
  }
  return icons.get(p) || '';
}
async function view() {
  return { apps: await Promise.all((engine?.state.apps || []).map(async e => ({ ...e, icon: await icon(e.appPath) }))), root, fatal, recovery: engine?.recoveryMessage || '', fixture: testMode };
}
async function chooseApp() {
  const chosen = await dialog.showOpenDialog(win, { title: 'Add an application', defaultPath: '/Applications', properties: ['openFile'], filters: [{ name: 'Mac applications', extensions: ['app'] }] });
  if (chosen.canceled) return null;
  return prepareApp(chosen.filePaths[0]);
}
async function prepareApp(appPath: string) {
  const m = await metadata(appPath);
  let sandboxed = false;
  try { const r = await exec('/usr/bin/codesign', ['-d', '--entitlements', ':-', appPath]); sandboxed = /<key>com\.apple\.security\.app-sandbox<\/key>\s*<true\s*\/>/.test(r.stdout); } catch { /* no entitlement claim */ }
  const candidates = new Set([m.name, path.basename(appPath, '.app'), m.bundleId]);
  if (/bambu/i.test(m.name)) candidates.add('BambuStudio');
  const known: Record<string, string> = { 'com.microsoft.VSCode': 'Code', 'com.todesktop.230313mzl4w4u92': 'Cursor', 'com.spotify.client': 'Spotify', 'com.google.Chrome': 'Google/Chrome', 'com.brave.Browser': 'BraveSoftware/Brave-Browser', 'org.mozilla.firefox': 'Firefox', 'com.obsproject.obs-studio': 'obs-studio' };
  if (known[m.bundleId]) candidates.add(known[m.bundleId]);
  const paths: string[] = [];
  for (const c of candidates) {
    const p = path.join(library, 'Application Support', c);
    if (await exists(p)) { try { await engine.validatePath(p); paths.push(p); } catch { /* shown as unsupported, never implicitly included */ } }
  }
  const adapter = !sandboxed && /bambu/i.test(m.name) ? await bambuLocations(engine, library) : null;
  pending = { appPath, bundleId: m.bundleId, name: m.name, icon: await icon(appPath), paths: sandboxed ? [] : adapter?.paths.length ? adapter.paths : [...new Set(paths)], sandboxed, compatibilityNote: adapter?.compatibilityNote };
  return pending;
}
async function confirmSwitch(entry: Entry, target: number) {
  win.show();
  const answer = await dialog.showMessageBox(win, { type: 'question', title: 'Switch profile', message: `Switch ${entry.name} to ${entry.profiles[target].name}?`, detail: 'Save open documents first. The app will quit, its selected local data will be saved, and the other profile will open. Keychain, cloud settings, and files outside the selected folders are shared. Do not launch the app separately during switching.', buttons: ['Switch profile', 'Cancel'], defaultId: 0, cancelId: 1 });
  return answer.response === 0;
}
function handlers() {
  const route = (name: string, fn: (...args: any[]) => Promise<any>, writes = false) => ipcMain.handle(name, async (event, ...args) => {
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw new Error('Untrusted request.');
    if (name !== 'state' && fatal) return { ok: false, error: fatal };
    if (writes && mutation) return { ok: false, error: 'Another operation is in progress.' };
    if (writes) mutation = true;
    try { return { ok: true, value: await fn(...args) }; } catch (e: any) { return { ok: false, error: e.message || 'Operation failed. Your saved profiles are retained.' }; } finally { if (writes) mutation = false; }
  });
  route('state', view);
  route('choose-app', chooseApp, true);
  route('choose-data', async () => {
    if (!pending) throw new Error('Choose an application first.');
    if (pending.sandboxed) throw new Error('Sandboxed apps are not supported in this version. Their containers and credentials cannot be switched safely.');
    const r = await dialog.showOpenDialog(win, { title: 'Choose this app’s settings file or folder', defaultPath: path.join(library, 'Application Support'), properties: ['openFile', 'openDirectory', 'showHiddenFiles'] });
    if (r.canceled) return null;
    return await engine.validatePath(r.filePaths[0]);
  }, true);
  route('add', async (payload: unknown) => {
    if (!pending || pending.sandboxed) throw new Error('Choose a supported application first.');
    const p = payload as { names: string[]; paths: string[] };
    if (!Array.isArray(p?.names) || p.names.some(n => typeof n !== 'string') || !Array.isArray(p.paths) || p.paths.some(n => typeof n !== 'string')) throw new Error('Invalid profile details.');
    const result = await dialog.showMessageBox(win, { type: 'question', message: `Set up ${pending.name}?`, detail: 'The app will quit so its existing data can be saved as the first profile. The second profile starts fresh. Only the folders shown in setup are included. No existing Bambu scripts or saved folders are imported automatically.', buttons: ['Save first profile', 'Cancel'], cancelId: 1, defaultId: 0 });
    if (result.response !== 0) return null;
    await engine.add({ ...pending, paths: p.paths, names: p.names }); pending = null;
    return view();
  }, true);
  route('switch', async (id: string, target: number) => {
    if (typeof id !== 'string' || !Number.isSafeInteger(target)) throw new Error('Invalid profile.');
    const e = engine.get(id);
    if (target < 0 || target >= e.profiles.length) throw new Error('Invalid profile.');
    const m = await metadata(e.appPath); if (m.bundleId !== e.bundleId) throw new Error('The app identity changed. Switching was blocked.');
    if (target === e.active || !await confirmSwitch(e, target)) return null;
    const result = await engine.switch(id, target); return { ...result, state: await view() };
  }, true);
  route('rename', async (id: string, names: string[]) => { if (typeof id !== 'string' || !Array.isArray(names) || names.some(n => typeof n !== 'string')) throw new Error('Invalid names.'); await engine.rename(id, names); return view(); }, true);
  route('add-profile', async (id: string, name: string) => { if (typeof id !== 'string' || typeof name !== 'string') throw new Error('Invalid profile details.'); await engine.addProfile(id, name); return view(); }, true);
  route('open-active', async (id: string) => { await host.launch(engine.get(id)); return null; }, true);
  route('backups', async () => { const error = await shell.openPath(root); if (error) throw new Error(error); return null; });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { win?.show(); win?.focus(); });
  app.on('before-quit', event => { if (mutation || engine?.busy) event.preventDefault(); else quitting = true; });
  app.whenReady().then(async () => {
    await detectForeground().catch(() => {});
    try {
      engine = await new Engine(root, library, host).init();
      if (testMode && !engine.state.apps.length) {
        const fake = path.join(library, 'Application Support', 'Demo Studio'); await fs.mkdir(fake, { recursive: true }); await fs.writeFile(path.join(fake, 'settings.json'), '{"theme":"personal"}');
        await engine.add({ name: 'Demo Studio', appPath: '/Applications/BambuStudio.app', bundleId: 'com.bambulab.bambu-studio', paths: [fake], names: ['Personal', 'Work'] });
      }
      if (testMode && process.argv.includes('--many-profiles')) {
        const entry = engine.state.apps[0];
        while (entry.profiles.length < 8) await engine.addProfile(entry.id, `Profile ${entry.profiles.length + 1}`);
      }
    } catch (e: any) { fatal = e.message; }
    const assets = path.join(app.getAppPath(), 'dist');
    const compactTest = testMode && process.argv.includes('--compact-test');
    win = new BrowserWindow({ width: compactTest ? 640 : 780, height: compactTest ? 520 : 590, minWidth: 640, minHeight: 520, title: 'Profile Switcher', titleBarStyle: 'hiddenInset', backgroundColor: '#17191f', webPreferences: { preload: path.join(assets, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    win.on('close', event => { if (!quitting) { event.preventDefault(); if (!mutation && !engine?.busy) win.hide(); } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.session.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !details.url.startsWith('file:') && !details.url.startsWith('data:') && !details.url.startsWith('devtools:') }));
    handlers();
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Profile Switcher', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { type: 'separator' }, { role: 'quit' }] }, { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }, { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'front' }] }]));
    await win.loadFile(path.join(assets, 'index.html'));
    const trayImage = nativeImage.createFromPath(path.join(assets, 'tray.png')).resize({ width: 18, height: 18 }); trayImage.setTemplateImage(true);
    tray = new Tray(trayImage); tray.setToolTip('Profile Switcher');
    tray.on('click', () => void showTray()); tray.on('right-click', () => void showTray());
    if (testMode && process.argv.some(arg => ['--tray-check', '--tray-create-check'].includes(arg))) setTimeout(() => void showTray(), 1500);
    void detectForeground().catch(() => {});
    let detecting = false;
    const watcher = setInterval(async () => { if (detecting) return; detecting = true; try { await detectForeground(); } catch { /* a closed or unidentified app is resolved again when the menu opens */ } finally { detecting = false; } }, 1500);
    app.once('will-quit', () => clearInterval(watcher));
  });
  app.on('activate', () => { win?.show(); });
  app.on('window-all-closed', () => {});
}
