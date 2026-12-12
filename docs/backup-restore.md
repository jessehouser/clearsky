# Backup and restore

What to keep:
1. **The data folder** (Docker volume `clearsky-data`, install.sh `/var/lib/clearsky`): database, snapshots, photos, reward images.
2. **The key file** (`secret.key`; Docker keeps it in the data volume, install.sh in `/etc/clearsky`). Without it, saved
   sign-ins (calendars, cameras, music) can't be decrypted and have to be entered again. Store a copy somewhere safe and offline.

**In the app**: Settings → Backup & Restore downloads a JSON export (chores, rewards, meals, recipes, settings; optionally
history and images). Sign-ins, tokens and the PIN are never exported. Importing takes a snapshot first.

**Whole-volume backup (Docker)**
```sh
docker compose stop
docker run --rm -v clearsky_clearsky-data:/data -v "$PWD":/out alpine tar czf /out/clearsky-data.tgz -C /data .
docker compose start
```
(The volume name is `<project>_clearsky-data`; check with `docker volume ls`.)

**Restore**: stop the hub, put the data folder (and key) back, start it. Snapshots in `backups/` can replace the database file directly.
