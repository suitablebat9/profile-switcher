import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { Engine, exists } from './src/engine';
import { macHost, delay } from './src/mac-host';
import { createBundle, sealBundle } from './bundle';
const base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'profile-switcher-native-')));
const bundle = path.join(base, 'Switch Test.app');
await createBundle(bundle, 'Switch Test', 'local.profileswitcher.testfixture');
const library = path.join(base, 'Library'), data = path.join(library, 'Application Support', 'Fixture Editor'), shell = path.join(base, 'shell'), ready = path.join(base, 'ready');
await fs.mkdir(data, { recursive: true }); await fs.mkdir(shell, { recursive: true });
await fs.writeFile(path.join(data, 'settings.json'), JSON.stringify({ profile: 'personal' }));
const appDir = path.join(bundle, 'Contents', 'Resources', 'app'); await fs.mkdir(appDir, { recursive: true });
const built = await Bun.build({ entrypoints: ['test/native-fixture.ts'], outdir: appDir, naming: 'main.cjs', format: 'cjs', target: 'node', external: ['electron'] }); if (!built.success) throw new Error('Fixture build failed.');
await fs.writeFile(path.join(appDir, 'package.json'), JSON.stringify({ name: 'switch-test', main: 'main.cjs' }));
await fs.writeFile(path.join(appDir, 'config.json'), JSON.stringify({ data, shell, ready }));
await fs.rm(path.join(bundle, 'Contents', 'Resources', 'default_app.asar'), { force: true });
await sealBundle(bundle);
const engine = await new Engine(path.join(library, 'Application Support', 'Profile Switcher'), library, macHost).init();
if (engine.state.apps.length) throw new Error('Use a fresh native fixture directory for this probe.');
const e = await engine.add({ name: 'Fixture Editor', appPath: bundle, bundleId: 'local.profileswitcher.testfixture', paths: [data], names: ['Personal', 'Work'] });
async function waitReady() { for (let i = 0; i < 100; i++) { if (await exists(ready) && await macHost.running(e)) return; await delay(100); } throw new Error('Fixture app failed to start.'); }
const read = async () => JSON.parse(await fs.readFile(path.join(data, 'settings.json'), 'utf8'));
try {
  await macHost.launch(e); await waitReady(); await fs.rm(ready);
  const b = await engine.switch(e.id, 1); if (!b.launched) throw new Error(b.message); await waitReady(); await fs.rm(ready);
  if ((await read()).profile !== 'fresh') throw new Error('The second profile did not start empty.');
  await fs.writeFile(path.join(data, 'settings.json'), JSON.stringify({ profile: 'work' }));
  const a = await engine.switch(e.id, 0); if (!a.launched) throw new Error(a.message); await waitReady(); await fs.rm(ready);
  const restoredA = await read(); if (restoredA.profile !== 'personal' || restoredA.quitSaved !== true) throw new Error('Outgoing quit flush or personal restore failed.');
  await engine.switch(e.id, 1); await waitReady();
  const restoredB = await read(); if (restoredB.profile !== 'work' || restoredB.quitSaved !== true) throw new Error('Work profile did not restore after a real quit.');
  console.log(JSON.stringify({ nativeHost: 'PASS', gracefulQuit: 'PASS', relaunch: 'PASS', roundTrip: 'PASS', quitTimeWrites: 'PASS', scope: 'disposable Electron fixture only' }, null, 2));
} finally { await macHost.stop(e); }
