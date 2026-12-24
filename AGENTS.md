# Project notes

Profile Switcher is a macOS Electron application. The main behavior is saving one app's selected local data before restoring its other profile.

## Working on the app

- Preserve the existing snapshot and transaction formats unless a tested migration is included.
- Keep file replacement behind path validation, graceful-quit checks, and the recovery journal.
- Keep the renderer sandboxed and IPC narrow. Account data belongs in the local profile store, never the repository.
- Use Bun for dependencies, builds, and tests. `bun run typecheck`, `bun test`, and `bun run build` are the standard code checks.
- UI changes need native rendered inspection as well as code checks. Include long content, keyboard focus, and the minimum window size.

## Documentation

Write for someone starting from a clean clone. Use direct descriptions, actual commands, supported platforms, useful relative links, and synthetic examples. Keep documentation concise and separate ordinary usage from development and migration details.

Do not add account snapshots, local receipts, personal paths, secret configuration, handoff notes, or private infrastructure documentation. Do not choose a project license or publish a release without the maintainer's authorization.
