import { test, expect, beforeEach, afterEach } from 'bun:test';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { Engine, atomicJSON, exists, type Host } from '../src/engine';
let base: string, library: string, root: string, data: string, engine: Engine;
let launches: number;
const host: Host = { stop: async () => {}, running: async () => false, launch: async () => { launches++; } };
beforeEach(async () => {
  base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'profile-switcher-test-')));
  library = path.join(base, 'Library'); root = path.join(library, 'Application Support', 'Profile Switcher'); data = path.join(library, 'Application Support', 'FixtureApp');
  await fs.mkdir(data, { recursive: true }); await fs.mkdir(path.join(library, 'Caches'), { recursive: true });
  await fs.writeFile(path.join(data, 'settings.json'), 'personal-original'); launches = 0;
  engine = await new Engine(root, library, host).init();
});
afterEach(async () => { await fs.rm(base, { recursive: true, force: true }); });
const add = (paths = [data], bundleId = 'example.fixture') => engine.add({ name: 'Fixture', appPath: `/Applications/${bundleId}.app`, bundleId, paths, names: ['Personal', 'Work'] });
const read = () => fs.readFile(path.join(data, 'settings.json'), 'utf8');

test('expanded profiles persist without changing existing pair snapshots or live data', async () => {
  const e = await add(); const original = structuredClone(e);
  const bytes = await fs.readFile(engine.stateFile);
  const reopened = await new Engine(root, library, host).init();
  expect(reopened.get(e.id)).toEqual(original); expect(await fs.readFile(engine.stateFile)).toEqual(bytes);
  for (let i = 2; i < 128; i++) await engine.addProfile(e.id, `Profile ${i + 1}`);
  expect(e.profiles).toHaveLength(128); expect(e.profiles.slice(0, 2)).toEqual(original.profiles);
  expect(e.active).toBe(0); expect(await read()).toBe('personal-original'); expect(launches).toBe(0);
  const loaded = await new Engine(root, library, host).init();
  expect(loaded.get(e.id).profiles).toHaveLength(128); expect(loaded.state.version).toBe(2);
  await loaded.rename(e.id, e.profiles.map((_, i) => `Renamed ${i}`));
  expect((await new Engine(root, library, host).init()).get(e.id).profiles[127].name).toBe('Renamed 127');
});
test('arbitrary profile indexes round trip edited data and reject invalid targets', async () => {
  const e = await add(); await engine.addProfile(e.id, 'Third'); await engine.addProfile(e.id, 'Fourth');
  for (const target of [2, 3, 1]) { await engine.switch(e.id, target); await fs.mkdir(data, {recursive:true}); await fs.writeFile(path.join(data,'settings.json'), `value-${target}`); }
  for (const target of [0, 3, 2, 1, 3]) { await engine.switch(e.id, target); expect(await read()).toBe(target === 0 ? 'personal-original' : `value-${target}`); }
  for (const target of [-1, 4, 0.5, NaN, Infinity]) await expect(engine.switch(e.id, target)).rejects.toThrow('Invalid profile');
});
for (const point of ['after-backup-0', 'after-install-0', 'before-commit']) test(`third-profile rollback preserves actual previous profile at ${point}`, async () => {
  const e = await add(); await engine.addProfile(e.id, 'Third'); await engine.addProfile(e.id, 'Fourth');
  await engine.switch(e.id, 3); await fs.mkdir(data); await fs.writeFile(path.join(data,'settings.json'), 'fourth-edited');
  engine.fault = step => { if (step === point) throw new Error('interrupted'); };
  await expect(engine.switch(e.id, 2)).rejects.toThrow('interrupted');
  const reopened = await new Engine(root, library, host).init();
  expect(reopened.get(e.id).active).toBe(3); expect(await read()).toBe('fourth-edited');
});
test('new journal restores a non-binary previous index after restart', async () => {
  const e = await add(); await engine.addProfile(e.id, 'Third'); await engine.addProfile(e.id, 'Fourth');
  const backup = path.join(path.dirname(data), '.profiles-backup-restart-0'), stage = path.join(path.dirname(data), '.profiles-stage-restart-0');
  await fs.rename(data, backup); await fs.mkdir(data); await fs.writeFile(path.join(data,'settings.json'),'wrong');
  e.active = 2; await atomicJSON(engine.stateFile, engine.state);
  await atomicJSON(engine.journalFile, {entryId:e.id,target:2,previousActive:3,phase:'prepared',items:[{live:data,backup,stage,existed:true,installAttempted:true}]});
  const reopened = await new Engine(root, library, host).init(); expect(reopened.get(e.id).active).toBe(3); expect(await read()).toBe('personal-original');
});
test('registration accepts arbitrary profile counts and append validates names without mutation', async () => {
  const e = await engine.add({name:'Fixture',appPath:'/Applications/Fixture.app',bundleId:'example.fixture',paths:[data],names:Array.from({length:10},(_,i)=>`Profile ${i}`)});
  expect(e.profiles).toHaveLength(10);
  for (const name of ['', '   ', 'x'.repeat(41)]) await expect(engine.addProfile(e.id,name)).rejects.toThrow();
  expect(e.profiles).toHaveLength(10); expect(await read()).toBe('personal-original');
});

test('registration saves current files, creates empty second profile, and persists names', async () => {
  const e = await add(); expect(e.active).toBe(0); expect(e.profiles[0].snapshot).toBeTruthy(); expect(e.profiles[1].snapshot).toBeNull();
  expect(await read()).toBe('personal-original');
  const reopened = await new Engine(root, library, host).init(); expect(reopened.state.apps[0].profiles.map(p => p.name)).toEqual(['Personal', 'Work']);
});
test('A → B → A → B saves each outgoing edit and restores distinct content', async () => {
  const e = await add(); await fs.writeFile(path.join(data, 'settings.json'), 'personal-edited');
  await engine.switch(e.id, 1); expect(await exists(data)).toBe(false);
  await fs.mkdir(data); await fs.writeFile(path.join(data, 'settings.json'), 'work-edited');
  await engine.switch(e.id, 0); expect(await read()).toBe('personal-edited');
  await fs.writeFile(path.join(data, 'settings.json'), 'personal-again');
  await engine.switch(e.id, 1); expect(await read()).toBe('work-edited');
  await engine.switch(e.id, 0); expect(await read()).toBe('personal-again'); expect(launches).toBe(4);
  expect(await exists(engine.journalFile)).toBe(false);
});
test('multiple folders switch together and preserve missing locations', async () => {
  const cache = path.join(library, 'Caches', 'example.fixture');
  const e = await add([data, cache]); await engine.switch(e.id, 1);
  await fs.mkdir(data); await fs.writeFile(path.join(data, 'settings.json'), 'work'); await fs.mkdir(cache); await fs.writeFile(path.join(cache, 'cache'), 'work-cache');
  await engine.switch(e.id, 0); expect(await read()).toBe('personal-original'); expect(await exists(cache)).toBe(false);
  await engine.switch(e.id, 1); expect(await fs.readFile(path.join(cache, 'cache'), 'utf8')).toBe('work-cache');
});
for (const point of ['after-backup-0', 'after-install-0', 'before-commit']) {
  test(`fault at ${point} rolls back original files and active profile`, async () => {
    const e = await add(); engine.fault = p => { if (p === point) throw new Error('injected failure'); };
    await expect(engine.switch(e.id, 1)).rejects.toThrow('injected failure');
    expect(await read()).toBe('personal-original'); expect(engine.get(e.id).active).toBe(0); expect(await exists(engine.journalFile)).toBe(false);
    expect((await new Engine(root, library, host).init()).get(e.id).active).toBe(0);
  });
}
test('failure during a multi-location switch rolls back every location', async () => {
  const second = path.join(library, 'Caches', 'Fixture'); await fs.mkdir(second); await fs.writeFile(path.join(second, 'value'), 'old');
  const e = await add([data, second]); engine.fault = p => { if (p === 'after-backup-1') throw new Error('second folder failure'); };
  await expect(engine.switch(e.id, 1)).rejects.toThrow(); expect(await read()).toBe('personal-original'); expect(await fs.readFile(path.join(second, 'value'), 'utf8')).toBe('old');
});
test('startup recovery restores an interrupted transaction from its journal', async () => {
  const e = await add(); const backup = path.join(path.dirname(data), '.profiles-backup-fixture-0'), stage = path.join(path.dirname(data), '.profiles-stage-fixture-0');
  await fs.rename(data, backup); await fs.mkdir(data); await fs.writeFile(path.join(data, 'settings.json'), 'interrupted-target');
  e.active = 1; await atomicJSON(engine.stateFile, engine.state);
  await atomicJSON(engine.journalFile, { entryId: e.id, target: 1, phase: 'prepared', items: [{ live: data, backup, stage, existed: true, installAttempted: true }] });
  const recovered = await new Engine(root, library, host).init(); expect(await read()).toBe('personal-original'); expect(recovered.get(e.id).active).toBe(0); expect(recovered.recoveryMessage).toContain('Recovered');
});
test('committed journal cleanup preserves the new active data', async () => {
  const e = await add(); const backup = path.join(path.dirname(data), '.profiles-backup-fixture-0'), stage = path.join(path.dirname(data), '.profiles-stage-fixture-0');
  await fs.cp(data, backup, { recursive: true }); await fs.writeFile(path.join(data, 'settings.json'), 'committed-target'); e.active = 1; await atomicJSON(engine.stateFile, engine.state);
  await atomicJSON(engine.journalFile, { entryId: e.id, target: 1, phase: 'committed', items: [{ live: data, backup, stage, existed: true, installAttempted: true }] });
  const recovered = await new Engine(root, library, host).init(); expect(await read()).toBe('committed-target'); expect(recovered.get(e.id).active).toBe(1); expect(await exists(backup)).toBe(false);
});
test('recovery refuses to overwrite an app that is still running', async () => {
  const e = await add(); await atomicJSON(engine.journalFile, { entryId: e.id, items: [] });
  await expect(new Engine(root, library, { ...host, running: async () => true }).init()).rejects.toThrow('running'); expect(await read()).toBe('personal-original');
});
test('tampered journal cannot redirect recovery outside registered paths', async () => {
  const e = await add(); await atomicJSON(engine.journalFile, { entryId: e.id, phase: 'prepared', target: 1, items: [{ live: data, backup: path.join(base, 'victim'), stage: path.join(base, 'stage'), existed: true }] });
  await expect(new Engine(root, library, host).init()).rejects.toThrow('Invalid recovery'); expect(await read()).toBe('personal-original');
});
test('shared roots, containers, preference files, and own storage are refused', async () => {
  for (const p of [library, path.dirname(data), root, path.join(library, 'Containers', 'example.fixture'), path.join(library, 'Preferences', 'example.fixture.plist'), path.join(base, 'outside'), path.join(library, 'Application Support', 'Google')]) await expect(engine.validatePath(p)).rejects.toThrow();
});
test('nested app-specific paths are accepted; overlap with another registration is refused', async () => {
  const nested = path.join(library, 'Application Support', 'Vendor', 'App'); await fs.mkdir(nested, { recursive: true });
  expect(await engine.validatePath(nested)).toBe(nested);
  await add([nested]); await expect(add([path.dirname(nested)], 'example.other')).rejects.toThrow('overlaps');
});
test('duplicate and overlapping locations within a registration are refused', async () => {
  await expect(add([data, data])).rejects.toThrow('more than once');
  const child = path.join(data, 'child'); await fs.mkdir(child); await expect(add([data, child])).rejects.toThrow('parent');
});
test('symlink inside managed data cannot escape into another directory', async () => {
  const victim = path.join(base, 'outside'); await fs.mkdir(victim); await fs.writeFile(path.join(victim, 'private'), 'untouched'); await fs.symlink(victim, path.join(data, 'link'));
  await expect(add()).rejects.toThrow('symbolic links'); expect(await fs.readFile(path.join(victim, 'private'), 'utf8')).toBe('untouched');
});
test('a symlink ancestor is refused even when its target looks app-specific', async () => {
  const vendor = path.join(library, 'Application Support', 'Vendor'); await fs.symlink(base, vendor); await expect(engine.validatePath(path.join(vendor, 'App'))).rejects.toThrow('Symbolic');
});
test('secret env files are excluded by refusing registration', async () => {
  await fs.writeFile(path.join(data, '.env'), 'DO_NOT_COPY=fixture'); await expect(add()).rejects.toThrow('Secret');
});
test('quit cancellation and persistent processes cause no replacement', async () => {
  const e = await add(); engine.host = { ...host, stop: async () => { throw new Error('cancelled'); } };
  await expect(engine.switch(e.id, 1)).rejects.toThrow('cancelled'); expect(await read()).toBe('personal-original');
  engine.host = { ...host, running: async () => true }; await expect(engine.switch(e.id, 1)).rejects.toThrow('still running'); expect(await read()).toBe('personal-original');
});
test('an app restarting after staging cancels without touching active files', async () => {
  const e = await add(); let calls = 0; engine.host = { ...host, running: async () => ++calls > 1 };
  await expect(engine.switch(e.id, 1)).rejects.toThrow('running'); expect(await read()).toBe('personal-original'); expect(e.active).toBe(0);
});
test('concurrent operations are refused while quit is pending', async () => {
  const e = await add(); let release!: () => void; engine.host = { ...host, stop: () => new Promise<void>(resolve => { release = resolve; }) };
  const first = engine.switch(e.id, 1); await new Promise(r => setTimeout(r, 20));
  await expect(engine.switch(e.id, 1)).rejects.toThrow('in progress'); release(); await first;
});
test('launch failure reports saved switch without claiming an app opened', async () => {
  const e = await add(); engine.host = { ...host, launch: async () => { throw new Error('not installed'); } }; const r = await engine.switch(e.id, 1);
  expect(r.launched).toBe(false); expect(r.message).toContain('could not open'); expect(engine.get(e.id).active).toBe(1);
});
test('profile rename persists and rejects empty names', async () => {
  const e = await add(); await engine.rename(e.id, ['Home', 'School']); expect((await new Engine(root, library, host).init()).get(e.id).profiles[1].name).toBe('School');
  await expect(engine.rename(e.id, ['', 'School'])).rejects.toThrow();
});
test('snapshot copies are private and previous versions are retained', async () => {
  const e = await add(), old = e.profiles[0].snapshot!; await engine.switch(e.id, 1);
  expect(await exists(path.join(root, 'snapshots', e.id, old, 'manifest.json'))).toBe(true); expect((await fs.stat(root)).mode & 0o077).toBe(0);
});
