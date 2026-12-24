# Storage and recovery

Profile Switcher stores its database and snapshots in `~/Library/Application Support/Profile Switcher`.

The store has private directory permissions, but it isn't a separately encrypted vault. Selected app data can contain session information. Treat snapshots like the original application data: keep them private and out of Git repositories, issue attachments, and shared folders.

## Switching

Before switching, the target application must quit. The switcher captures its selected data in a new snapshot, prepares the incoming data, and records a transaction before replacing live files. The active profile changes only after replacement succeeds.

Each snapshot includes the file data and a manifest recording which locations existed. A fresh profile can intentionally have no data at a selected location.

## Interrupted switches

On startup, an unfinished transaction restores the previous live files before another switch is allowed. A committed transaction only clears temporary staging files.

If the affected app is still running, quit it and reopen Profile Switcher. Recovery waits rather than replacing files under a running app.

If recovery reports a damaged manifest or invalid location, keep the store intact. Do not edit `state.json`, transaction records, or snapshot manifests to bypass the error. Preserve a copy of the whole store before investigating.

## Backups

Snapshots are retained without automatic pruning. **Backups** opens their location. Manually removing a snapshot that is still referenced by a profile makes that profile unavailable, so arbitrary snapshot deletion isn't a supported cleanup method.

Replacing or uninstalling the application bundle doesn't remove the profile store. Data outside the selected locations is never part of a profile snapshot.
