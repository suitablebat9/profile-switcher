import * as fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { Engine, atomicJSON, exists, type Entry, type Profile } from './engine';

// Hash opaque bytes only. Account contents never enter logs or the migration result.
export async function digestPaths(paths: string[]) {
  const hash = createHash('sha256');
  async function add(p: string, relative: string): Promise<void> {
    hash.update(JSON.stringify(relative));
    if (!await exists(p)) { hash.update('missing'); return; }
    const stat = await fs.lstat(p);
    if (stat.isSymbolicLink()) { hash.update('link:' + await fs.readlink(p)); return; }
    if (stat.isDirectory()) { hash.update('directory'); for (const name of (await fs.readdir(p)).sort()) await add(path.join(p, name), `${relative}/${name}`); }
    else if (stat.isFile()) { hash.update(`file:${stat.size}:`); for await (const bytes of createReadStream(p)) hash.update(bytes); }
    else throw new Error('Unsupported special file in source data.');
  }
  for (let i = 0; i < paths.length; i++) await add(paths[i], String(i));
  return hash.digest('hex');
}
type Receipt = {
  version: 1; entryId: string; roots: [string, string]; sourceDigests: [string, string];
  selectedDigests: [string, string]; imported: [Profile, Profile]; originalActive: 0 | 1;
  beforeLive: { snapshot: string; savedAt: string }; previousState: unknown;
  phase: 'staged' | 'other-active' | 'complete'; completedAt?: string;
};
export async function importExistingPair(engine: Engine, id: string, roots: [string, string], receiptFile: string, fault?: (step: string) => void) {
  let e = engine.get(id);
  if (e.profiles.length !== 2 || ![0, 1].includes(e.active)) throw new Error('The legacy pair import requires an application with exactly two profiles. Existing profiles were not changed.');
  if (await engine.host.running(e)) throw new Error('Quit the application before importing profiles.');
  await engine.validateEntry(e);
  if (roots[0] === roots[1]) throw new Error('Choose two different source folders.');
  for (const root of roots) {
    if (!await exists(root) || !(await fs.lstat(root)).isDirectory() || (await fs.lstat(root)).isSymbolicLink()) throw new Error('A source profile folder is missing or is a symbolic link.');
    if (e.paths.some(p => p === root || p.startsWith(root + '/'))) throw new Error('A source must be separate from the active data.');
  }
  const names = e.paths.map(p => path.basename(p));
  if (new Set(names).size !== names.length) throw new Error('Import locations must have distinct file names.');
  const sourcePaths = roots.map(root => names.map(name => path.join(root, name))) as [string[], string[]];
  for (const locations of sourcePaths) for (const p of locations) await engine.validatePath(p);
  let receipt: Receipt;
  if (await exists(receiptFile)) {
    receipt = JSON.parse(await fs.readFile(receiptFile, 'utf8'));
    if (receipt.entryId !== id || JSON.stringify(receipt.roots) !== JSON.stringify(roots)) throw new Error('This import record belongs to different profiles.');
  } else {
    const sourceDigests = await Promise.all(roots.map(p => digestPaths([p]))) as [string, string];
    const selectedDigests = await Promise.all(sourcePaths.map(p => digestPaths(p))) as [string, string];
    const previousState = structuredClone(engine.state);
    const beforeLive = await engine.snapshot(e);
    const imported: Profile[] = [];
    for (let i = 0; i < 2; i++) {
      const snapshot = await engine.snapshot({ ...e, paths: sourcePaths[i] });
      const dir = path.join(engine.root, 'snapshots', e.id, snapshot.snapshot);
      const manifest = JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8'));
      await atomicJSON(path.join(dir, 'manifest.json'), { ...manifest, paths: e.paths });
      if (await digestPaths(e.paths.map((_, j) => path.join(dir, String(j)))) !== selectedDigests[i]) throw new Error('A copied source profile did not verify. Active files were not changed.');
      imported.push({ name: i === 0 ? 'Personal' : 'School', ...snapshot });
    }
    receipt = { version: 1, entryId: id, roots, sourceDigests, selectedDigests, imported: imported as [Profile, Profile], originalActive: e.active as 0 | 1, beforeLive, previousState, phase: 'staged' };
    await fs.mkdir(path.dirname(receiptFile), { recursive: true, mode: 0o700 }); await atomicJSON(receiptFile, receipt);
  }
  for (let i = 0; i < 2; i++) if (await digestPaths([roots[i]]) !== receipt.sourceDigests[i]) throw new Error('A source profile changed during import. Originals are retained; import is paused.');
  const active = receipt.originalActive, other = active === 0 ? 1 : 0;
  if (receipt.phase !== 'complete') {
    // Two normal, journaled restores avoid replacing a live profile outside the switching engine.
    // Import snapshots are committed before their restore; every original snapshot stays on disk.
    if (e.active === active && e.profiles[active].snapshot !== receipt.imported[active].snapshot) {
      e.profiles[other] = receipt.imported[other]; await atomicJSON(engine.stateFile, engine.state);
      await engine.switch(id, other);
      e = engine.get(id);
      if (await digestPaths(e.paths) !== receipt.selectedDigests[other]) throw new Error('The first imported profile did not restore correctly.');
      receipt.phase = 'other-active'; await atomicJSON(receiptFile, receipt); fault?.('after-first-restore');
    }
    if (e.active === other) {
      e.profiles[active] = receipt.imported[active]; await atomicJSON(engine.stateFile, engine.state);
      await engine.switch(id, active); e = engine.get(id);
    }
    if (e.active !== active || await digestPaths(e.paths) !== receipt.selectedDigests[active]) throw new Error('The original active profile did not restore correctly.');
    for (let i = 0; i < 2; i++) {
      const p = e.profiles[i]; if (!p.snapshot) throw new Error('An imported profile is missing.');
      const dir = path.join(engine.root, 'snapshots', id, p.snapshot);
      if (await digestPaths(e.paths.map((_, j) => path.join(dir, String(j)))) !== receipt.selectedDigests[i]) throw new Error('An imported profile failed its saved-data comparison.');
    }
    for (let i = 0; i < 2; i++) if (await digestPaths([roots[i]]) !== receipt.sourceDigests[i]) throw new Error('A source changed during verification.');
    receipt.phase = 'complete'; receipt.completedAt = new Date().toISOString(); await atomicJSON(receiptFile, receipt);
  }
  return { imported: ['Personal', 'School'], active: e.profiles[e.active].name, sourcesUnchanged: true, savedProfilesVerified: true, previousLiveBackedUp: true };
}
