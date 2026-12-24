import path from 'node:path';
import { exists, type Engine } from './engine';
export async function bambuLocations(engine: Engine, library: string) {
  const base = path.join(library, 'Application Support', 'BambuStudio');
  // Select data, not the app's linked binary frameworks. The same symlink validation still applies.
  const names = ['BambuStudio.conf', 'BambuNetworkEngine.conf', 'user', 'printers', 'system', 'certs', 'hms'];
  const paths: string[] = [];
  for (const name of names) {
    const p = path.join(base, name);
    if (await exists(p)) { await engine.validatePath(p); paths.push(p); }
  }
  return { paths, compatibilityNote: 'Bambu plugins, logs and caches remain shared.' };
}
