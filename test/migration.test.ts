import { test, expect } from 'bun:test';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Engine, exists } from '../src/engine';
import { importExistingPair } from '../src/migration';
async function fixture() {
  const base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'profile-import-'))), library = path.join(base, 'Library'), support = path.join(library, 'Application Support');
  const data = path.join(support, 'BambuStudio'), roots = [path.join(support, 'PersonalBambuStudio'), path.join(support, 'SchoolBambuStudio')] as [string, string];
  for (const p of [data, ...roots]) await fs.mkdir(p, { recursive: true });
  for (const [p, value] of [[data, 'recent-live'], [roots[0], 'legacy-personal'], [roots[1], 'legacy-school']]) await fs.writeFile(path.join(p, 'BambuStudio.conf'), value);
  // Excluded plugin links do not enter the managed profile.
  await fs.symlink('/Applications', path.join(roots[0], 'plugins'));
  const engine = await new Engine(path.join(support, 'Profile Switcher'), library, { stop: async () => {}, running: async () => false, launch: async () => {} }).init();
  const e = await engine.add({ name: 'Bambu', bundleId: 'example.bambu', appPath: '/Applications/Fixture.app', names: ['Personal', 'School'], paths: [path.join(data, 'BambuStudio.conf'), path.join(data, 'hms')] });
  return { base, roots, data, engine, e, receipt: path.join(engine.root, 'imports', 'bambu.json') };
}
test('imports both existing profiles, retains current live settings, preserves source copies', async () => {
  const f = await fixture();
  try {
    const oldSnapshot = f.e.profiles[0].snapshot!;
    const result = await importExistingPair(f.engine, f.e.id, f.roots, f.receipt);
    expect(result.savedProfilesVerified).toBe(true); expect(result.active).toBe('Personal');
    expect(await fs.readFile(path.join(f.data, 'BambuStudio.conf'), 'utf8')).toBe('legacy-personal');
    await f.engine.switch(f.e.id, 1); expect(await fs.readFile(path.join(f.data, 'BambuStudio.conf'), 'utf8')).toBe('legacy-school');
    await f.engine.switch(f.e.id, 0); expect(await fs.readFile(path.join(f.data, 'BambuStudio.conf'), 'utf8')).toBe('legacy-personal');
    const receipt = JSON.parse(await fs.readFile(f.receipt, 'utf8'));
    expect(await fs.readFile(path.join(f.engine.root, 'snapshots', f.e.id, receipt.beforeLive.snapshot, '0'), 'utf8')).toBe('recent-live');
    expect(await exists(path.join(f.engine.root, 'snapshots', f.e.id, oldSnapshot))).toBe(true);
    expect(await fs.readFile(path.join(f.roots[0], 'BambuStudio.conf'), 'utf8')).toBe('legacy-personal'); expect(await fs.readFile(path.join(f.roots[1], 'BambuStudio.conf'), 'utf8')).toBe('legacy-school');
  } finally { await fs.rm(f.base, { recursive: true, force: true }); }
});
test('an interrupted import resumes from its receipt without losing either profile', async () => {
  const f = await fixture();
  try {
    await expect(importExistingPair(f.engine, f.e.id, f.roots, f.receipt, () => { throw new Error('interrupted'); })).rejects.toThrow('interrupted');
    const reopened = await new Engine(f.engine.root, f.engine.library, f.engine.host).init();
    const result = await importExistingPair(reopened, f.e.id, f.roots, f.receipt);
    expect(result.active).toBe('Personal'); expect(await fs.readFile(path.join(f.data, 'BambuStudio.conf'), 'utf8')).toBe('legacy-personal');
    await reopened.switch(f.e.id, 1); expect(await fs.readFile(path.join(f.data, 'BambuStudio.conf'), 'utf8')).toBe('legacy-school');
  } finally { await fs.rm(f.base, { recursive: true, force: true }); }
});
test('a running app blocks import before changing files', async () => {
  const f = await fixture();
  try { f.engine.host.running = async () => true; await expect(importExistingPair(f.engine, f.e.id, f.roots, f.receipt)).rejects.toThrow('Quit'); expect(await fs.readFile(path.join(f.data, 'BambuStudio.conf'), 'utf8')).toBe('recent-live'); }
  finally { await fs.rm(f.base, { recursive: true, force: true }); }
});
test('pair import refuses expanded profiles without changing their state or live files', async () => {
  const f = await fixture();
  try {
    await f.engine.addProfile(f.e.id, 'Third');
    const before = await fs.readFile(f.engine.stateFile);
    await expect(importExistingPair(f.engine, f.e.id, f.roots, f.receipt)).rejects.toThrow('exactly two');
    expect(await fs.readFile(f.engine.stateFile)).toEqual(before);
    expect(await fs.readFile(path.join(f.data, 'BambuStudio.conf'), 'utf8')).toBe('recent-live');
  } finally { await fs.rm(f.base, { recursive: true, force: true }); }
});
