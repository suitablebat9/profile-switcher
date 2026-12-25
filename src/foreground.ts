export type AppIdentity = { bundleId: string; appPath: string };
export function matchingApp<T extends AppIdentity>(apps: T[], foreground: AppIdentity | null): T | undefined {
  return foreground ? apps.find(app => app.bundleId === foreground.bundleId && app.appPath === foreground.appPath) : undefined;
}
