import { app, BrowserWindow } from 'electron';
import * as fs from 'node:fs';
import path from 'node:path';
const config = JSON.parse(fs.readFileSync(path.join(app.getAppPath(), 'config.json'), 'utf8'));
app.setPath('userData', config.shell);
let win: BrowserWindow;
app.whenReady().then(() => {
  fs.mkdirSync(config.data, { recursive: true });
  if (!fs.existsSync(path.join(config.data, 'settings.json'))) fs.writeFileSync(path.join(config.data, 'settings.json'), JSON.stringify({ profile: 'fresh' }));
  win = new BrowserWindow({ width: 320, height: 180, title: 'Disposable switch test', show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  fs.writeFileSync(config.ready, 'ready');
});
app.on('before-quit', () => {
  const p = path.join(config.data, 'settings.json'); const value = JSON.parse(fs.readFileSync(p, 'utf8')); value.quitSaved = true; fs.writeFileSync(p, JSON.stringify(value));
});
