# Backups and export

Demain keeps everything in one SQLite file, `demain.db`, in the data volume (or `/var/lib/demain` on a systemd installation without Docker, see [SYSTEMD.md](SYSTEMD.md), or the folder set by `DEMAIN_DATA_DIR`). There are three ways to keep a copy of it, described in [ARCHITECTURE.md](ARCHITECTURE.md#backups). The first two are on the **Backup and export** page of the app, the third is done on the host.

| | Encrypted snapshot | JSON export | Volume backup |
| --- | --- | --- | --- |
| Purpose | Restore, and keep off-site | Leave Demain, inspect the data | Restore the whole volume |
| Encrypted | Always, with a password you choose | Optional, same password-based encryption | No: protect the file yourself |
| App can stay running | Yes | Yes | No, stop the container first |
| Restorable | Yes | No | Yes |

None of this replaces disk encryption on the host (see [ADR-005](ARCHITECTURE.md#adr-005-encryption-at-rest-delegated-to-the-host)): the database file in the volume is not encrypted.

## Encrypted snapshot

The **Encrypted snapshot** form downloads a `.dmbk` file. The password is typed twice and must have 12 characters at least. **If the password is lost, nobody can open the snapshot**, Demain included.

The copy is taken with SQLite's online backup, so the app keeps running and a write in progress cannot tear it. It is made in a private folder next to the database (`.snapshot-*`), encrypted, and removed. If Demain stops in the middle, the folder it leaves is deleted at the next start.

### File format, version 1

All integers are big-endian. The 44 header bytes are authenticated by AES-GCM, so none of them can be changed without the decryption failing.

| Offset | Size | Field |
| --- | --- | --- |
| 0 | 8 | Magic `DEMAINBK` |
| 8 | 1 | Format version (`1`) |
| 9 | 1 | Payload kind: `1` database snapshot, `2` JSON export |
| 10 | 4 | argon2id memory, in KiB (65 536) |
| 14 | 1 | argon2id passes (3) |
| 15 | 1 | argon2id lanes (1) |
| 16 | 16 | argon2id salt, random |
| 32 | 12 | AES-256-GCM nonce, random |
| 44 | n | Ciphertext |
| 44 + n | 16 | AES-256-GCM tag |

The key (32 bytes) is derived from the password with argon2id. The parameters are read from the file, so raising the cost later keeps old files readable, and they are capped (256 MiB, 10 passes, 4 lanes) so that a crafted file cannot exhaust the server. A format version this release does not know is refused.

### Restoring

Use the **Restore a snapshot** form: choose the file, type its password and your current Demain password (a stolen session is not enough to erase the data), then confirm in the dialog that opens on the safe answer. A brand-new instance needs its account first, see [Rebuilding after losing the volume](#rebuilding-after-losing-the-volume).

Before anything is replaced, Demain checks that:

- the password is right and the file is intact;
- the file is a SQLite database made by Demain, and passes SQLite's integrity and foreign key checks;
- it does not come from a newer release than the one running (update Demain first);
- the overflow chains between accounts are valid (no cycle, same currency, no archived target).

If a check fails, nothing is changed. Otherwise the whole database is replaced, **your account and password included**, and what was there is kept as `before-restore.db` in the data folder until the next restore. It is an unencrypted copy: once you are sure of the restore, delete it with **Delete the copy**, in the last section of the page, which shows the date of the copy and is there only while the file exists ([Delete all data](#deleting-all-data) removes it too). A snapshot from an older release gets the missing migrations applied. Every session is closed, so you sign in again with the credentials the snapshot holds.

### Rebuilding after losing the volume

1. Start Demain on a new, empty volume (see the README, "Installation") and create the account with the setup token.
2. Sign in, open **Backup and export** and restore the snapshot. The account of the snapshot replaces the temporary one.

## JSON export

The **JSON export** form downloads `demain-export-YYYY-MM-DD.json`. It is meant for leaving Demain or inspecting the data, not for restoring: restoring goes through the snapshot.

- **Not encrypted by default.** The page says so. Typing a password (twice) encrypts the file with the same format as the snapshot, with payload kind `2`; it is then named `.json.enc`.
- **Amounts are integers in minor units**, always next to their currency code: `{ "minorUnits": -1234, "currency": "EUR" }` is -12.34 EUR. There is no decimal number anywhere. An exchange `rate` is an exact integer: 1 `base` is worth `rate / 100000000` `quote`.
- **The credentials of the account are not exported**: no password hash, no second-factor secret or backup code, no session. Neither is the import fingerprint Demain uses to recognize a movement imported twice, nor the digest that guards the undo of an imported file. Bank connections, bank accounts and rows set aside are not exported either, nor is the import alias of a transaction or the setting of a connection in progress (`bank_pending_authorization`): they hold a technical session and internal keys.
- Dates are `YYYY-MM-DD` calendar days, instants are ISO 8601 in UTC, and the two legs of a transfer reference each other through `transferCounterpartId`.
- **The original label of an imported transaction** is in `importContentKey`, even after you edit the label. It is one text, `row:<date>|<amount in minor units>|<label>|<rank>`, with the label in lower case and its repeated spaces reduced to one, and the rank telling identical movements of one file apart. It is null when no imported movement is behind the transaction, such as one entered by hand.
- **Planned items** are exported as three tables: `plannedItems`, `plannedItemVersions` (the schedule and the amount from a date on) and `occurrenceOverrides` (a cancelled or modified occurrence, identified by its `nominalDate`). The amounts of versions and overrides carry the currency of the account of the item, and the matching tolerance `matchAmountToleranceBp` is an integer in basis points (500 is 5 percent). The occurrences themselves are computed, so they are not exported. A transaction that settles an occurrence carries `plannedItemId` and `occurrenceDate` (both null otherwise), and `categoryFromPlannedItem` tells whether its category came from the planned item.
- **Scenarios** are exported as two tables: `scenarios` and `modifications` (each with its scenario, its optional parent life event and its position in its list). The `parameters` of a modification are exported as stored: the parsed JSON, or the stored text itself when it is not JSON or holds a number too large for JSON. Amounts inside them stay plain integers in minor units, in the currency of the account they name. `valid` is always present: `false` when the parameters no longer pass the schema of their type, in which case the simulations ignore the modification. A planned item created by the validation of a scenario carries `sourceScenarioId` while that scenario exists (null otherwise). The simulation settings are `estimateOverrides` (the monthly amount set for an estimate line, in the currency of its account, a null `categoryId` being the uncategorized line) and the estimation window, which is the setting `simulation.estimationWindow` of the `settings` table.

The format is defined by [export.schema.json](export.schema.json) (JSON Schema, draft 2020-12), which carries a description of every field. `schemaVersion` is `7` (version 2 added the planned item tables and the three transaction fields above, version 3 the scenario tables, `estimateOverrides` and `sourceScenarioId`, version 4 the `validationRecord` of a scenario, version 5 the `color` of a category, version 6 the `importContentKey` of a transaction, version 7 the format `bank` of an import batch); any change to the fields is a new version, and a test keeps the schema file in step with the code that writes the export.

### Regenerating the schema

The schema is generated from `src/export/export-schema.ts`. After changing that file, run from the root of the repository:

```sh
node --input-type=module -e "
import { z } from 'zod';
import { writeFileSync } from 'node:fs';
import { exportSchema } from './src/export/export-schema.ts';
writeFileSync('docs/export.schema.json', JSON.stringify(z.toJSONSchema(exportSchema), null, 2) + '\n');
"
```

## Volume backup

This backs up the whole volume, the database included. It also holds `enable-banking.json`, the private key of the bank sync, when there is one: the snapshot and the JSON export never do. The container is stopped first: copying a SQLite file while the app is writing can give an inconsistent copy, and with no writer it cannot. The procedure only needs Docker, run it from the folder of your `compose.yaml`.

Find the volume name first (it is prefixed by the name of the folder that holds `compose.yaml`):

```sh
docker volume ls | grep demain-data
```

Back up:

```sh
docker compose stop demain
docker run --rm -v VOLUME_NAME:/data:ro -v "$PWD":/backup alpine:3 \
  tar czf /backup/demain-volume-$(date +%F).tgz -C /data .
docker compose start demain
```

Restore into an empty volume (the stack is stopped, and the volume holds nothing you want to keep):

```sh
docker compose down
docker volume rm VOLUME_NAME
docker volume create VOLUME_NAME
docker run --rm -v VOLUME_NAME:/data -v "$PWD":/backup:ro alpine:3 \
  tar xzf /backup/demain-volume-YYYY-MM-DD.tgz -C /data
docker compose up -d
```

The archive keeps the owner of the files (the unprivileged user of the image), which is why the restore runs as root in a throwaway container. The archive is **not encrypted** and holds the database as is: store it on an encrypted disk, or encrypt it yourself.

Before an upgrade, take either an encrypted snapshot or this volume backup. The copy described below is made on its own, but it stays in the same volume: it does not replace a backup.

## Copies made before an upgrade

When a new version has database migrations to apply, Demain first copies the database into the data folder, as `before-migration-<timestamp>.db` (the time is in UTC, for example `before-migration-2026-12-24T09-30-00-000Z.db`). The copy is taken with SQLite's online backup.

- The three newest copies are kept, the older ones are deleted once the migrations are applied.
- A new database, or a start with no migration to apply, makes no copy.
- If the copy fails (disk full, for example), no migration is applied and Demain stops with a message in the log.
- If a migration fails, it is rolled back and the copy, identical to the database, is removed. The previous version still starts on this database.

These copies are **not encrypted**, like `before-restore.db`. Only the user the app runs as can read them. Delete them once you are sure of the upgrade. [Delete all data](#deleting-all-data) removes them too.

### Automatic rollback after an update from Settings

When an update is started from Settings with the optional Docker updater ([Updating from Settings](INSTALLATION.md#updating-from-settings)) or the optional systemd update service ([Updating from Settings](SYSTEMD.md#updating-from-settings), and manual updates through `deploy/systemd/install.sh`), and the new version fails to become healthy, the updater rolls back automatically:

- It stops `demain`.
- If the new version created a `before-migration-*.db` copy, the updater puts the oldest new copy back in place of `demain.db` and moves the replaced database (and its `demain.db-wal` file, if present) aside as `failed-update.db` (and `failed-update.db-wal`). If no migration ran, the database is kept untouched and no `failed-update.db` file is created.
- With Docker, it retags the previous image (`before-update`) as `latest`; with systemd, it repoints `/opt/demain/current` to the previous release. It then starts `demain` again.

`failed-update.db` is **not encrypted**. It is removed automatically at the start of the next update, and removed by [Delete all data](#deleting-all-data).

If anything was entered during the short time the new version ran before failing its health check, it lives only in `failed-update.db` and not in the restored database. To recover or inspect it:

1. Back up the data first so nothing is overwritten (archive the volume as in [Volume backup](#volume-backup), or with systemd stop `demain` and copy `/var/lib/demain`).
2. Copy `failed-update.db` (and `failed-update.db-wal`, if present) out of the data folder while `demain` is stopped. With Docker:

   ```sh
   docker compose stop demain
   docker run --rm -v VOLUME_NAME:/data:ro -v "$PWD":/backup alpine:3 \
     sh -c 'cp /data/failed-update.db* /backup/'
   docker compose start demain
   ```

   With systemd, copy `/var/lib/demain/failed-update.db*` while `demain` is stopped (`sudo systemctl stop demain`), then run `sudo systemctl start demain`.

3. Inspect the copy with `sqlite3`, or open a copy of it with a fixed release that supports its schema version (do not try to start the older Demain release on it, because an older release refuses a database migrated by a newer one).

### Going back to the previous version

An older version cannot read a database migrated by a newer one. It refuses to start, changes nothing, and its log names the copy to restore. **What was entered since that copy is lost**: to keep it, run the newer version again.

1. Stop the app and archive the volume, which keeps the current database (`VOLUME_NAME` is found as in [Volume backup](#volume-backup)). The app must stay stopped until step 4.

   ```sh
   docker compose stop demain
   docker run --rm -v VOLUME_NAME:/data:ro -v "$PWD":/backup alpine:3 \
     tar czf /backup/demain-volume-$(date +%F).tgz -C /data .
   ```

2. In `compose.yaml`, replace the tag of the image with the version you want to go back to.
3. Put the copy in place of the database, with the name given by the log of the older version (`docker compose logs demain`) or, if you have not started it, the newest name in the list of the first command:

   ```sh
   docker compose run --rm --no-deps demain ls /data
   docker compose run --rm --no-deps demain sh -c \
     'cd /data && rm -f demain.db-wal demain.db-shm && cp COPY_NAME demain.db'
   ```

4. Start the app: `docker compose up -d`.

Without Docker, stop the app, run the command between the quotes in the folder set by `DEMAIN_DATA_DIR`, and start the older version. On a systemd installation, the data folder is `/var/lib/demain` (run the command as user `demain`, see [Going back by hand](SYSTEMD.md#going-back-by-hand)).

## Deleting all data

**Delete all data**, in the Danger zone at the bottom of Settings, empties Demain after asking for your current password. It cannot be undone, so download a snapshot or an export first if you may want the data again.

It erases the accounts, transactions, imports, bank connections with their accounts and rows set aside, recorded balances, planned items, simulations, categories, rules, exchange rates and settings (the theme and the language stay, they are kept in cookies). Your password and second factor are kept and you stay signed in. Your other devices are signed out.

The copies of the database that Demain keeps in the data folder are removed: `before-restore.db`, `failed-update.db`, `before-migration-*.db`, `before-migration.partial.db` (and their SQLite side files) and leftover `.snapshot-*` folders. The private file of the bank sync, `enable-banking.json`, is removed too. The database file is then rewritten (`VACUUM`) and its write-ahead log truncated, so that the erased rows do not stay readable in it.

If Demain says that traces may remain, the data is gone from the app but one of these steps failed. Delete all data again to retry; the logs (`docker compose logs demain`) give the reason.

Demain cannot erase downloaded snapshots and exports, volume archives, backups made by the host, or the physical traces an SSD may keep. To remove the account as well, see [Starting again from empty](INSTALLATION.md#starting-again-from-empty).

## What was tested

The snapshot (creation, restore in the same instance and in a new one, every refusal listed above) and the JSON export (validity against the schema, planned items, scenarios and simulation settings, absence of credentials, encryption) are covered by automated tests in `tests/export/`. The copies made before an upgrade and the refusal of a newer database are covered by `tests/instrumentation-node.test.ts`. Deleting all data (what is erased and kept, the copies removed, the rewritten database file) is covered by `tests/export/erase-data.test.ts`. Deleting `before-restore.db` from the page is covered by `tests/export/data-copies.test.ts` and `e2e/before-restore-copy.spec.ts`, and the cleanup at startup by `tests/instrumentation-node.test.ts`. The update protocol, file handling, Docker commands and rollback logic are covered by `tests/domain/update-protocol.test.ts`, `tests/storage/update-files.test.ts`, `tests/updater/docker.test.ts` and `tests/updater/updater.test.ts`. The volume procedure was run by hand with Docker: a volume holding a migrated database was archived, deleted, restored into a new volume with the commands above, and the database read back with its integrity check and its data intact. The updater was also exercised on real Docker Compose projects by `updater/trial.sh` against a local registry across five scenarios: a successful update with a migration, a new image that migrates and never becomes healthy, a failing migration, an unreachable registry (no network), and the updater killed mid-update during restart and started again; in every scenario, data written before the update (including what was still only in the write-ahead log) and database integrity were preserved.
