# Upgrading

Every start checks the database version. Before any migration it writes a snapshot to `<data>/backups/clearsky-premigrate-*.db`.
A database written by a newer version refuses to start on older code; install the newer version or restore a snapshot.

**Docker**
```sh
docker compose pull && docker compose up -d          # published image
git pull && docker compose up -d --build             # building from this repo
```

**install.sh**
```sh
git pull && sudo ./install.sh --upgrade               # snapshot -> update app and packages -> restart -> health check
```

**Rolling back**: stop the hub, copy the snapshot over the database (`clearsky.db`), start the older version.
