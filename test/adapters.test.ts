import { test, expect } from 'bun:test';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Engine } from '../src/engine';
import { bambuLocations } from '../src/adapters';
test('Bambu adapter includes settings files and directories without switching linked plugins', async () => {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'bambu-adapter-'))), library = path.join(root, 'Library'), base = path.join(library, 'Application Support', 'BambuStudio');
  try {
    await fs.mkdir(path.join(base, 'plugins'), { recursive: true }); await fs.symlink('/Applications', path.join(base, 'plugins', 'external'));
    await fs.writeFile(path.join(base, 'BambuStudio.conf'), 'fixture settings'); await fs.mkdir(path.join(base, 'user'));
    const engine = await new Engine(path.join(library, 'Application Support', 'Profile Switcher'), library, { stop: async () => {}, running: async () => false, launch: async () => {} }).init();
    await expect(engine.validatePath(base)).rejects.toThrow('symbolic links');
    const result = await bambuLocations(engine, library);
    expect(result.paths).toEqual([path.join(base, 'BambuStudio.conf'), path.join(base, 'user')]); expect(result.compatibilityNote).toContain('plugins');
    const e = await engine.add({ name: 'Bambu', appPath: '/Applications/Fixture.app', bundleId: 'example.fixture', paths: result.paths, names: ['Personal', 'School'], compatibilityNote: result.compatibilityNote });
    await engine.switch(e.id, 1); expect(await fs.lstat(path.join(base, 'plugins', 'external')).then(s => s.isSymbolicLink())).toBe(true);
    await engine.switch(e.id, 0); expect(await fs.readFile(path.join(base, 'BambuStudio.conf'), 'utf8')).toBe('fixture settings');
    expect(engine.get(e.id).compatibilityNote).toContain('plugins');
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
