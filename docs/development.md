# Development notes

## Source layout

| Location | Purpose |
| --- | --- |
| `src/engine.ts` | Snapshots, path validation, journaled file replacement, and recovery |
| `src/mac-host.ts` | macOS process checks, graceful quit, and launch |
| `src/adapters.ts` | App-specific data detection |
| `src/migration.ts` | Existing-profile import with retained recovery state |
| `src/main.ts` | Electron window, native dialogs, and validated IPC handlers |
| `src/preload.ts` | Narrow renderer API |
| `src/renderer.ts`, `src/style.css` | Interface and states |
| `test/` | Disposable filesystem and interface checks |

The renderer is sandboxed with context isolation and no Node integration. Its local content policy blocks remote resources. Privileged operations stay in the main process, where requests are checked against the main frame.

## Build and package

Use the lockfile when installing dependencies:

```sh
bun install --frozen-lockfile
bun run typecheck
bun test
bun run build
bun icon.ts
bun run package
```

Packaging requires macOS tools including `PlistBuddy`, `iconutil`, `codesign`, and `hdiutil`. It stages the application outside synced folders because file providers can add Finder metadata that invalidates code signatures. Framework links are preserved as relative links inside the bundle.

The generated app is ad-hoc signed and checked with `codesign --verify --deep --strict`. The disk image is verified before the build exits. Apple notarization and distribution signing aren't configured.

`bun install.ts` installs the most recent local package into Applications. It refuses an unrelated application at the destination or a running Profile Switcher. The normal installation path is the disk image's Applications shortcut.

## Testing

`bun test` uses temporary directories and mock process lifecycle hooks. `bun native-check.ts` additionally creates a disposable Electron app, exercises graceful quit and relaunch, and checks that writes made during quit are saved in the outgoing profile. It does not use configured app data.

Keep test data synthetic. Do not attach application snapshots, authentication files, local state databases, or import receipts to test reports or issues.

## Interface

Keep the profile list dominant and secondary controls in the bottom toolbar. Use the platform system font, opaque dark surfaces, readable light text, and a restrained active accent. Routine labels should name an app, a profile, a state, or an action. Put compatibility and recovery detail where it helps someone make a decision.

Check the empty view, many-profile view, long names, long data-location lists, errors, keyboard focus, reduced motion, and minimum window size when changing the interface. Setup and rename actions remain outside the scrollable dialog body.

For maintaining the download page, see [website build and hosting notes](website.md).
