# Profile Switcher

Profile Switcher is a macOS app for saving and switching between local profiles of compatible apps without changing macOS accounts. It saves the current settings, restores the selected profile and reopens the app.

[Download Profile Switcher](https://software.pcb-studios.com/profile-switcher/) · [Releases and checksums](https://github.com/suitablebat9/profile-switcher/releases/latest)

![Profile Switcher showing sample profiles](docs/images/profile-switcher.png)

## Features

- Save as many named profiles per app as needed, with no built-in profile limit.
- Switch profiles from the app or menu bar. The menu bar detects the foreground app and offers its profiles.
- Save the outgoing profile automatically before restoring another one.
- Choose which local settings files and folders belong to each profile.
- Keep recovery snapshots and recover from interrupted switches.

## Install

The Apple Silicon installer requires macOS 13 or later. It has been tested on macOS 27.2.1; other versions and Intel Macs have not been verified.

1. Download the DMG from the [website](https://software.pcb-studios.com/profile-switcher/) or [GitHub Releases](https://github.com/suitablebat9/profile-switcher/releases/latest).
2. Open the DMG and drag Profile Switcher to Applications.
3. Open the app and select **Add app** to configure your first profiles.

Downloads require access to the private repository. Releases are locally signed, not Apple-notarized. If macOS blocks the app, follow [Apple's instructions](https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unidentified-developer-mh40616/mac) only if you trust the source.

## Use

- **Add app:** Select an installed application, name the initial profiles and review its detected settings files or folders. The first profile keeps the current settings; the second starts empty.
- **Add location:** Include additional app-specific data from Application Support or Caches during setup.
- **Add profile:** Create more fresh profiles without changing the active settings.
- **Switch:** Save any open documents, then choose a profile. Profile Switcher quits the selected app gracefully, saves its files, restores the destination profile and reopens it.
- **Rename, Backups and Data & compatibility:** Manage profile names, view snapshots and review selected locations.
- **Menu bar:** Switch the foreground app or select **Create profiles…**. Closing the window leaves the menu bar running. Choose **Quit Profile Switcher** to exit.

## Compatibility and storage

Profile Switcher separates selected local files, not the entire macOS identity. Keychain credentials, cloud settings, standalone preference files, shared background services and files outside the selected locations remain shared. Separate account sign-ins are not guaranteed.

Sandboxed apps, symbolic links, special files and secret environment files are refused. The selected app must quit fully before replacement; Profile Switcher never force-quits it. Foreground detection uses app identity and does not require Accessibility permission.

Bambu Studio has a dedicated adapter for its configuration and profile directories, with plugins, logs and caches left shared. Existing local profiles can be imported using the [legacy Bambu import guide](docs/bambu-import.md).

Snapshots stay on the Mac and are not separately encrypted. They may contain session data and accumulate as profiles are switched. See [storage and recovery](docs/storage-and-recovery.md) for backup and recovery details.

Existing profile pairs load unchanged. Adding more profiles upgrades the profile database to version 2; use the current app version, since older releases refuse this format. The legacy pair importer refuses expanded profiles.

## Development

Build on macOS with [Bun](https://bun.sh/) and Xcode Command Line Tools.

```sh
git clone https://github.com/suitablebat9/profile-switcher.git
cd profile-switcher
bun install --frozen-lockfile
bun run typecheck
bun test
bun run build
bun run start
```

Quit an installed copy before running from source; both copies use the same profile store. The tests use disposable fixtures. For packaging, development and release details, see [development notes](docs/development.md) and [changelog](CHANGELOG.md).

Profile Switcher uses Electron, React and TypeScript. Packaged apps include Electron and Chromium license notices. No project license has been selected.
