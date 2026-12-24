# Import an existing Bambu pair

`import-bambu.ts` imports selected settings from these existing folders:

```text
~/Library/Application Support/PersonalBambuStudio
~/Library/Application Support/SchoolBambuStudio
```

The folders must already contain the intended Personal and School setups. This command does not sign into Bambu accounts or create a second account.

## Before importing

Add Bambu Studio to Profile Switcher first. Name its first profile **Personal** and its second **School**, then quit both applications. The import command refuses a different profile pairing, unexpected data locations, or a running application.

The import restores saved source settings into the active Bambu data locations. Current live settings are preserved in a separate recovery snapshot, and previous Profile Switcher snapshots are retained. Both source folders remain unchanged.

Run from the repository root after installing dependencies:

```sh
bun import-bambu.ts
```

Reopen Profile Switcher after the command completes. The profile that was active before import remains active, now with its imported settings.

## Included data

The command uses the settings locations already selected by the Bambu adapter:

```text
BambuStudio.conf
BambuNetworkEngine.conf
user/
printers/
system/
certs/
hms/
```

Locations missing from a source remain absent in that imported profile. Plugins, logs, caches, and data outside these locations stay shared. Credentials held by Keychain or cloud services aren't migrated. Saved account sessions may require a new sign-in.

The command verifies copied data and source preservation without logging account-file contents. Its private receipt is stored under `imports/bambu-existing.json` in the local profile store. If the process is interrupted, quit both apps and rerun the command to resume from that receipt.

After migration, use Profile Switcher for these data locations. A separate folder-switching command can overwrite changes that Profile Switcher hasn't saved yet.
