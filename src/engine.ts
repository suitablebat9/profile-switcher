import * as fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export type Profile = { name: string; snapshot: string | null; savedAt: string | null };
export type Entry = { id: string; name: string; appPath: string; bundleId: string; paths: string[]; profiles: Profile[]; active: number; lastSwitched: string | null; compatibilityNote?: string };
type State = { version: 1 | 2; apps: Entry[] };
type Item = { live: string; stage: string; backup: string; existed: boolean; installAttempted: boolean };
type Journal = { entryId: string; target: number; previousActive?: number; items: Item[]; phase: 'prepared' | 'committed' };
export interface Host { stop(app: Entry): Promise<void>; launch(app: Entry): Promise<void>; running(app: Entry): Promise<boolean>; }
export const exists = async (p: string) => { try { await fs.lstat(p); return true; } catch (e: any) { if (e.code === 'ENOENT') return false; throw e; } };
export async function atomicJSON(p: string, value: unknown) {
  const temp = `${p}.${randomUUID()}.tmp`;
  const f = await fs.open(temp, 'wx', 0o600);
  try { await f.writeFile(JSON.stringify(value, null, 2)); await f.sync(); } finally { await f.close(); }
  await fs.rename(temp, p);
  const d = await fs.open(path.dirname(p), 'r'); try { await d.sync(); } finally { await d.close(); }
}
const within = (p: string, root: string) => p.startsWith(root + path.sep);
export class Engine {
  state: State = { version: 1, apps: [] };
  busy = false;
  recoveryMessage = '';
  constructor(public root: string, public library: string, public host: Host, public fault?: (step: string) => void) {}
  get stateFile() { return path.join(this.root, 'state.json'); }
  get journalFile() { return path.join(this.root, 'transaction.json'); }
  async init() {
    await fs.mkdir(this.root, { recursive: true, mode: 0o700 }); await fs.chmod(this.root, 0o700);
    if (await exists(this.stateFile)) {
      this.state = JSON.parse(await fs.readFile(this.stateFile, 'utf8'));
      if (![1, 2].includes(this.state.version) || !Array.isArray(this.state.apps)) throw new Error('Unsupported profile database. Your files have not been changed.');
      for (const entry of this.state.apps) if (!Array.isArray(entry.profiles) || !entry.profiles.length || !Number.isSafeInteger(entry.active) || entry.active < 0 || entry.active >= entry.profiles.length) throw new Error('Invalid profile database. Your files have not been changed.');
    }
    await this.recover();
    return this;
  }
  async exclusive<T>(work: () => Promise<T>): Promise<T> {
    if (this.busy) throw new Error('Another operation is in progress. Please wait.');
    this.busy = true; try { return await work(); } finally { this.busy = false; }
  }
  async validatePath(input: string) {
    const p = path.resolve(input), lib = path.resolve(this.library);
    const rel = path.relative(lib, p).split(path.sep);
    const allowed = (rel.length >= 2 && ['Application Support', 'Caches'].includes(rel[0]));
    if (!allowed || rel.some(v => !v || v.startsWith('.') || v === '..') || p.includes('\0')) throw new Error('Choose an app-specific folder inside ~/Library/Application Support or Caches. Preferences plists, shared Library roots, and sandbox containers are not supported.');
    if (rel.length === 2 && ['Google', 'Microsoft', 'Adobe', 'Apple', 'Mozilla', 'BraveSoftware'].includes(rel[1])) throw new Error('Choose the specific app folder inside this shared vendor folder.');
    if (p === this.root || within(this.root, p) || within(p, this.root)) throw new Error('Profile Switcher cannot manage its own storage.');
    // Validate every existing ancestor. A missing leaf is fine; its parent must exist.
    let cursor = lib;
    if (await fs.realpath(lib) !== lib) throw new Error('The Library folder must not be a symbolic link.');
    for (const part of rel) {
      cursor = path.join(cursor, part);
      if (await exists(cursor) && (await fs.lstat(cursor)).isSymbolicLink()) throw new Error('Symbolic-link data locations are not supported.');
    }
    await this.inspect(p);
    return p;
  }
  async inspect(p: string): Promise<void> {
    if (!await exists(p)) return;
    const s = await fs.lstat(p);
    if (s.isSymbolicLink()) throw new Error('This data contains symbolic links. Switching is blocked to protect files outside this profile.');
    if (!s.isFile() && !s.isDirectory()) throw new Error('This data contains sockets or special files. Close background services or choose another location.');
    const n = path.basename(p);
    if (n === '.env' || n.startsWith('.env.') || ['.ssh', '.gnupg'].includes(n)) throw new Error('Secret configuration files cannot be included.');
    if (s.isDirectory()) for (const name of await fs.readdir(p)) await this.inspect(path.join(p, name));
  }
  async validateEntry(entry: Entry) {
    if (!entry.paths.length || entry.paths.length > 20) throw new Error('Choose between 1 and 20 app-specific data locations.');
    for (const p of entry.paths) {
      await this.validatePath(p);
      for (const other of this.state.apps) if (other.id !== entry.id && other.paths.some(q => q === p || within(q, p) || within(p, q))) throw new Error(`That location overlaps data managed by ${other.name}. Sharing it would mix profiles.`);
    }
    if (new Set(entry.paths).size !== entry.paths.length) throw new Error('A data location was selected more than once.');
    if (entry.paths.some((p, i) => entry.paths.some((q, k) => i !== k && (within(p, q) || within(q, p))))) throw new Error('Choose separate data locations, not a folder and its parent.');
  }
  async snapshot(entry: Entry) {
    const id = randomUUID(); const dir = path.join(this.root, 'snapshots', entry.id, id);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const present: boolean[] = [];
    for (let i = 0; i < entry.paths.length; i++) {
      const p = entry.paths[i]; await this.inspect(p); present.push(await exists(p));
      if (present[i]) await fs.cp(p, path.join(dir, String(i)), { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true });
    }
    await atomicJSON(path.join(dir, 'manifest.json'), { paths: entry.paths, present });
    return { snapshot: id, savedAt: new Date().toISOString() };
  }
  async add(input: { name: string; appPath: string; bundleId: string; paths: string[]; names: string[]; compatibilityNote?: string }) {
    return this.exclusive(async () => {
      if (this.state.apps.some(a => a.appPath === input.appPath || a.bundleId === input.bundleId)) throw new Error('This application is already added.');
      if (!input.names.length || input.names.some(n => typeof n !== 'string' || !n.trim() || n.length > 40)) throw new Error('Give each profile a name, up to 40 characters.');
      const entry: Entry = { id: randomUUID(), name: input.name, appPath: input.appPath, bundleId: input.bundleId, paths: input.paths.map(p => path.resolve(p)), active: 0, lastSwitched: null, profiles: input.names.map(name => ({ name: name.trim(), snapshot: null, savedAt: null })) };
      if (input.compatibilityNote) entry.compatibilityNote = input.compatibilityNote;
      await this.validateEntry(entry);
      await this.host.stop(entry);
      if (await this.host.running(entry)) throw new Error('The application is still running. No profile data was changed.');
      Object.assign(entry.profiles[0], await this.snapshot(entry));
      const before = structuredClone(this.state);
      this.state.apps.push(entry);
      if (entry.profiles.length !== 2) this.state.version = 2;
      try { await atomicJSON(this.stateFile, this.state); } catch (e) { this.state = before; throw e; }
      return entry;
    });
  }
  async rename(id: string, names: string[]) {
    return this.exclusive(async () => {
      const entry = this.get(id);
      if (names.length !== entry.profiles.length || names.some(n => typeof n !== 'string' || !n.trim() || n.length > 40)) throw new Error('Give each profile a name, up to 40 characters.');
      const before = structuredClone(this.state);
      entry.profiles.forEach((p, i) => { p.name = names[i].trim(); });
      try { await atomicJSON(this.stateFile, this.state); } catch (e) { this.state = before; throw e; }
    });
  }
  get(id: string) { const e = this.state.apps.find(a => a.id === id); if (!e) throw new Error('Application not found.'); return e; }
  async addProfile(id: string, name: string) {
    return this.exclusive(async () => {
      if (await exists(this.journalFile)) await this.recover();
      const entry = this.get(id);
      if (typeof name !== 'string' || !name.trim() || name.length > 40) throw new Error('Give the profile a name, up to 40 characters.');
      const before = structuredClone(this.state);
      entry.profiles.push({ name: name.trim(), snapshot: null, savedAt: null });
      this.state.version = 2;
      try { await atomicJSON(this.stateFile, this.state); } catch (error) { this.state = before; throw error; }
      return entry;
    });
  }
  async recover() {
    if (!await exists(this.journalFile)) return;
    const j: Journal = JSON.parse(await fs.readFile(this.journalFile, 'utf8'));
    const entry = this.get(j.entryId);
    if (await this.host.running(entry)) throw new Error('A switch was interrupted and the affected app is running. Quit that app and reopen Profile Switcher to recover safely.');
    const validIndex = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) < entry.profiles.length;
    if (!validIndex(j.target)) throw new Error('Invalid recovery profile. No files changed.');
    const previousActive = j.previousActive ?? (entry.profiles.length === 2 ? (j.target === 0 ? 1 : 0) : undefined);
    if (!validIndex(previousActive) || previousActive === j.target) throw new Error('Invalid previous recovery profile. No files changed.');
    await this.validateEntry(entry);
    // Journal values must match known paths; never trust arbitrary paths from a damaged journal.
    if (j.items.length !== entry.paths.length) throw new Error('Invalid recovery journal. No files changed.');
    for (let i = 0; i < j.items.length; i++) {
      const x = j.items[i], live = entry.paths[i], parent = path.dirname(live);
      if (x.live !== live || path.dirname(x.stage) !== parent || path.dirname(x.backup) !== parent || !path.basename(x.stage).startsWith('.profiles-stage-') || !path.basename(x.backup).startsWith('.profiles-backup-')) throw new Error('Invalid recovery locations. No files changed.');
    }
    if (j.phase !== 'committed') {
      for (const x of [...j.items].reverse()) {
        if (await exists(x.backup)) {
          await fs.rm(x.live, { recursive: true, force: true }); await fs.rename(x.backup, x.live);
        } else if (!x.existed && x.installAttempted) await fs.rm(x.live, { recursive: true, force: true });
      }
      // The old state file remains authoritative until the commit journal is durable.
      if (entry.active === j.target) { entry.active = previousActive; await atomicJSON(this.stateFile, this.state); }
      this.recoveryMessage = 'Recovered the previous profile after an interrupted switch.';
    }
    for (const x of j.items) { await fs.rm(x.stage, { recursive: true, force: true }); await fs.rm(x.backup, { recursive: true, force: true }); }
    await fs.rm(this.journalFile);
  }
  async switch(id: string, target: number) {
    return this.exclusive(async () => {
      if (await exists(this.journalFile)) await this.recover();
      const e = this.get(id);
      if (!Number.isSafeInteger(target) || target < 0 || target >= e.profiles.length) throw new Error('Invalid profile.');
      if (e.active === target) return { launched: false, message: 'This profile is already active.' };
      await this.validateEntry(e);
      await this.host.stop(e);
      if (await this.host.running(e)) throw new Error('The application is still running. Nothing was switched.');
      Object.assign(e.profiles[e.active], await this.snapshot(e));
      await atomicJSON(this.stateFile, this.state); // Save outgoing edits before any replacement.
      const snapshot = e.profiles[target].snapshot;
      let present = e.paths.map(() => false), dir = '';
      if (snapshot) {
        if (!/^[0-9a-f-]{36}$/.test(snapshot)) throw new Error('Invalid saved profile identifier.');
        dir = path.join(this.root, 'snapshots', e.id, snapshot);
        const m = JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8'));
        if (JSON.stringify(m.paths) !== JSON.stringify(e.paths) || m.present.length !== e.paths.length) throw new Error('Saved profile locations do not match. Nothing was switched.');
        present = m.present;
      }
      const token = randomUUID();
      const j: Journal = { entryId: id, target, previousActive: e.active, phase: 'prepared', items: [] };
      try {
        for (let i = 0; i < e.paths.length; i++) {
          const live = e.paths[i], parent = path.dirname(live);
          const x = { live, stage: path.join(parent, `.profiles-stage-${token}-${i}`), backup: path.join(parent, `.profiles-backup-${token}-${i}`), existed: await exists(live), installAttempted: false };
          j.items.push(x);
          if (present[i]) { const source = path.join(dir, String(i)); await this.inspect(source); await fs.cp(source, x.stage, { recursive: true, force: false, errorOnExist: true, preserveTimestamps: true }); }
        }
        await atomicJSON(this.journalFile, j);
        if (await this.host.running(e)) throw new Error('The app restarted in the background. Switching was cancelled.');
        for (let i = 0; i < j.items.length; i++) {
          const x = j.items[i];
          if (x.existed) await fs.rename(x.live, x.backup);
          this.fault?.(`after-backup-${i}`);
          x.installAttempted = true; await atomicJSON(this.journalFile, j);
          if (present[i]) await fs.rename(x.stage, x.live);
          this.fault?.(`after-install-${i}`);
        }
        e.active = target; e.lastSwitched = new Date().toISOString(); await atomicJSON(this.stateFile, this.state);
        this.fault?.('before-commit');
        j.phase = 'committed'; await atomicJSON(this.journalFile, j);
      } catch (error) {
        if (await exists(this.journalFile)) await this.recover();
        else for (const x of j.items) await fs.rm(x.stage, { recursive: true, force: true });
        throw error;
      }
      await this.recover(); // A committed transaction only cleans staging; it never rolls back.
      try { await this.host.launch(e); return { launched: true, message: `Switched to ${e.profiles[target].name}.` }; }
      catch { return { launched: false, message: 'Profile switched and saved, but the application could not open. Open it from Finder.' }; }
    });
  }
}
