import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import type { Entry, Host } from './engine';
const exec = promisify(execFile);
export const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
export async function plist(file: string, key: string): Promise<string> {
  try { return (await exec('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, file])).stdout.trim(); } catch { return ''; }
}
export const macHost: Host = {
  async running(entry: Entry) {
    const { stdout } = await exec('/bin/ps', ['-axo', 'command=']);
    const prefix = path.join(entry.appPath, 'Contents') + '/';
    return stdout.split('\n').some(line => line.trimStart().startsWith(prefix));
  },
  async stop(entry: Entry) {
    if (!await macHost.running(entry)) return;
    const script = 'on run argv\nset targetPath to item 1 of argv\ntell application targetPath to quit\nend run';
    try { await exec('/usr/bin/osascript', ['-e', script, entry.appPath], { timeout: 25000 }); }
    catch { throw new Error('The app did not quit or its save dialog was cancelled. No profile files were changed.'); }
    for (let i = 0; i < 40; i++) { if (!await macHost.running(entry)) return; await delay(250); }
    throw new Error('The app or one of its helpers is still running. Quit it fully before switching. Nothing was switched.');
  },
  async launch(entry: Entry) {
    const id = await plist(path.join(entry.appPath, 'Contents', 'Info.plist'), 'CFBundleIdentifier');
    if (id !== entry.bundleId) throw new Error('The application identity changed.');
    await exec('/usr/bin/open', ['-a', entry.appPath]);
  }
};
