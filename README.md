# Clearsky

A self-hosted family calendar and home dashboard for a kitchen-wall touchscreen: shared calendar, chores and rewards, meal
planning, kitchen timers, cameras, weather radar and music, in one web app. Touch-first, it scales from a wall display to a
tablet or phone and ships seven themes.

![Weather radar and forecast](docs/screenshots/weather.png)

| Chores and rewards | Meals |
|---|---|
| ![Chores](docs/screenshots/chores.png) | ![Meals](docs/screenshots/meals.png) |

*(Screenshots use demo data.)*

## Quick start

**Docker Compose** (recommended)
```sh
git clone https://github.com/jessehouser/clearsky.git && cd clearsky
docker compose up -d            # open http://<this-host>:8000 and follow the setup wizard
```

**One-line install** (Debian/Ubuntu, VM, LXC or bare metal)
```sh
curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash
```
> The one-liner only works once this repository is public. Until then, clone it with your account and run
> `sudo bash install.sh` from inside the clone.

## What is in it

- **Calendar**: Google Calendar (service account or sign-in), plus read-only iCloud, CalDAV and iCal links
- **Chores and rewards**: assignments, points, weekly winners, reward picks
- **Meals**: week plan, recipes (import from a link), meal prep, groceries, kitchen timers
- **Cameras**: Frigate, RTSP (through the optional bundled go2rtc), MJPEG or snapshot URLs; layouts
- **Weather**: forecast (Open-Meteo), NEXRAD radar loop and NWS warnings, cached on the server
- **Music**: Plex, Jellyfin, Home Assistant speakers, Spotify (Advanced)
- **Settings**: tabs you can reorder or hide, themes, UI scale, on-screen keyboard, optional PIN, backup and restore (JSON)

## Install with Docker

- Everything lives in one volume (`clearsky-data` at `/data`): database, backups, photos, reward images, caches and `secret.key`.
  Back up the volume; without `secret.key`, saved sign-ins have to be re-entered.
- No reverse proxy is needed: the app serves its own WebSockets, streams, photos and upload limit (`HUB_MAX_BODY_MB`, default 20).
- Cameras without Frigate: copy `go2rtc.yaml.example` to `go2rtc.yaml`, set `CLEARSKY_GO2RTC_URL=http://go2rtc:1984`, then
  `docker compose --profile cameras up -d`. go2rtc stays on the internal network; add cameras in Settings as type RTSP.
- Prebuilt image (amd64 and arm64): set `CLEARSKY_IMAGE=ghcr.io/jessehouser/clearsky:main`, then `docker compose pull && docker compose up -d`.
- Upgrade: `git pull && docker compose up -d --build` (or pull the image). The database is snapshotted to `/data/backups`
  before any migration, and a newer database refuses to start on older code.
- Access is limited to the home network. Locked out? Set `HUB_NETGUARD=off` (or add a network to `HUB_ALLOW_CIDRS`) and restart.

## Install without Docker (Debian/Ubuntu/LXC)

```sh
sudo bash install.sh                 # from a clone: Python 3.11+, ffmpeg, user 'clearsky', /opt/clearsky, /etc/clearsky, /var/lib/clearsky, clearsky.service
sudo bash install.sh --upgrade       # snapshot the database, update app and packages, restart
curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash -s -- --upgrade
```

Options: `--port N`, `--with-nginx` (optional reverse proxy on :80), `--no-start` (containers without systemd), `--ref REF`,
`--yes` (no prompts; piped installs read prompts from the terminal and fall back to defaults). Safe to run again; it never
overwrites the config file or the key. The output ends with the URL and the first-run setup token.

### Troubleshooting the installer

- **"Permission denied" / "os error 13"**: run it with sudo (`sudo bash install.sh`, or `| sudo bash`); piping into plain `bash` as a normal user can't work.
  The installer checks this first and says so. Run it with `bash install.sh` if the file lost its executable bit (e.g. a ZIP download).
- **Windows**: install.sh is for Linux. Use Docker Desktop (`docker compose up -d`), or open an Ubuntu (WSL) terminal and work from the
  Linux filesystem (`cd ~`), not `/mnt/c`. A Windows checkout can turn scripts into CRLF line endings; the repo's `.gitattributes`
  keeps `*.sh` as LF, and if you already have a CRLF copy run `sed -i 's/\r$//' install.sh`.
- **noexec `/tmp` or `/opt`**: the installer picks a temp folder that allows running programs; if none exists, set `TMPDIR` to one.
- **Service won't start**: `journalctl -u clearsky -n 50`.

## Configure

Settings and sign-ins are made in the app. Environment options (paths, network access, optional integrations) are listed in
`.env.example` and the [configuration reference](docs/configuration.md). install.sh keeps them in `/etc/clearsky/clearsky.env`.

## Docs

[Configuration reference](docs/configuration.md) · [Upgrading](docs/upgrade.md) · [Backup and restore](docs/backup-restore.md) ·
Integrations: [Google Calendar](docs/integrations/google-calendar.md), [iCloud/CalDAV/iCal](docs/integrations/calendar-links.md),
[Frigate](docs/integrations/frigate.md), [RTSP/MJPEG cameras](docs/integrations/cameras-rtsp.md), [Plex](docs/integrations/plex.md),
[Jellyfin](docs/integrations/jellyfin.md), [Home Assistant](docs/integrations/home-assistant.md), [Spotify](docs/integrations/spotify.md)

[Contributing](CONTRIBUTING.md) (commits need a DCO sign-off) · [Security](SECURITY.md)

## License

Clearsky is free software under the GNU Affero General Public License, version 3 or (at your option) any later version
(SPDX: `AGPL-3.0-or-later`). See [LICENSE](LICENSE). If you run a modified version for others over a network, offer them
its source (Settings → About links to it).

Copyright (C) 2026 Jesse Houser

Bundled third-party files keep their own licenses: Leaflet (BSD-2-Clause, `app/static/vendor/leaflet/LICENSE`),
hls.js (Apache-2.0) and the fonts in `app/static/fonts` (SIL Open Font License 1.1, license texts beside them).
