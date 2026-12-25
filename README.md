# Profile Switcher

Profile Switcher is a macOS app for keeping saved local setups of a compatible application, with no built-in limit on profile count. It saves the active settings, restores the selected profile, and reopens the app without switching macOS accounts.

![Profile Switcher showing two profiles with sample data](docs/images/profile-switcher.png)

## Get started

The menu bar icon detects the foreground application. Choose its saved profile to switch, or choose **Create profiles…** to open setup for that app. Closing the window keeps the menu bar available; **Quit Profile Switcher** exits. Foreground detection uses application identity only and needs no Accessibility permission.

Download the Apple Silicon installer from [GitHub Releases](https://github.com/suitablebat9/profile-switcher/releases/latest), open the DMG, and drag Profile Switcher into Applications. Release notes and a SHA-256 checksum are included. The repository is private, so downloads require GitHub repository access.

### Build from source

Build on macOS with [Bun](https://bun.sh/) and the Xcode command-line tools installed. The current build has been tested on Apple Silicon with macOS 27.2.1 and Bun 1.4.5. The Electron runtime requires macOS 13 or later; other macOS versions and Intel builds haven't been verified.

```sh
git clone https://github.com/suitablebat9/profile-switcher.git
cd profile-switcher
bun install --frozen-lockfile
bun run build
bun run start
```

Quit any installed copy before running from source. Development and installed copies use the same local profile store.

## Use

1. Click **Add app** and choose an installed application.
2. Name the initial profiles and review the detected settings files or folders. **Add location** selects additional app-specific data inside `~/Library/Application Support` or `~/Library/Caches`.

Use **Add profile** in the application or menu bar to create more profiles. Each starts fresh; creating it leaves the current profile and live files unchanged. All profiles appear in the list and menu bar. Storage use grows with the selected app data and retained snapshots.

Existing pairs load unchanged. Once profiles are added, the database uses version 2 so older releases refuse to open it rather than mishandle additional profiles. Keep the current app version when using expanded profiles. The legacy Personal / School import command supports pair-only entries and refuses expanded entries without changing them.
3. Confirm setup. The first profile keeps the current settings; the second starts empty.
4. Click **Switch** beside the other profile. Save any open documents when the app asks, then let it quit and reopen.

**Rename** changes profile names. **Backups** opens saved snapshots. **Data & compatibility** lists the locations included in that app's profiles.

Snapshots are retained on each switch, so disk usage grows over time. There is no automatic cleanup. See [storage and recovery](docs/storage-and-recovery.md) before changing saved data manually.

## Compatibility

Profiles separate the selected local files. They don't create separate macOS identities or guarantee a separate login for every app. Keychain credentials, cloud settings, standalone macOS preference files, shared background services, and files elsewhere remain shared.

Sandboxed apps are refused in this version. Selected data containing symbolic links, special files, or secret environment files is also refused. Apps must quit fully before their files can be replaced; the switcher never force-quits them.

Bambu Studio has an adapter for its configuration files and profile directories. Plugins, logs, and caches stay shared. A separate [legacy Bambu import command](docs/bambu-import.md) can import an existing Personal / School pair.

## Development

```sh
bun run typecheck
bun test
```

The suite covers profile round trips, interrupted transactions, path restrictions, concurrent operations, Bambu imports, interface copy, and palette contrast. It uses disposable fixtures, not configured application profiles.

For a real macOS quit/relaunch test against a disposable application:

```sh
bun native-check.ts
```

To build a locally signed disk image:

```sh
bun run build
bun icon.ts
bun run package
```

The installer is written to `release/Profile Switcher.dmg`. Open it and drag the app into Applications. `PROFILE_SWITCHER_OUTPUT_DIR` selects a different output directory. Builds use the architecture of the installed Electron dependency and are ad-hoc signed, not Apple notarized.

See [development notes](docs/development.md) for the source layout and packaging details.

## Download website

The matching static download page is in `site/`. Run `bun run site:build` and `bun run site:serve` to preview it at `http://127.0.0.1:4320/profile-switcher/`. See [website notes](docs/website.md) for release metadata and hosting requirements.

## Dependencies

The app uses Electron. Bun builds the TypeScript sources, and Sharp renders the application icon during packaging. Packaged apps include Electron and Chromium license notices. No project license has been selected.
