# Clearsky

**Version 1.0**: the first major release.

**A self-hosted family calendar and home dashboard for the kitchen wall.** One web app for the shared calendar, chores and
rewards, meal planning, timers, cameras, weather radar and music. Touch-first, it runs on a wall display, a tablet or a phone,
and everything stays on your own network.

![Clearsky calendar on a wall display](docs/screenshots/hero.png)
<sub>All screenshots use demo data.</sub>

## Highlights

- **Calendar**: works locally out of the box with no external account (events are stored in the hub's own SQLite database), plus optional Google Calendar (two-way) and read-only iCloud, CalDAV and ICS links, with Month, Week, Day and Agenda views. Microsoft 365 / Outlook sign-in is planned; until then, use Outlook's published iCal link
- **Chores and rewards**: chores start unassigned (Anyone) and can be given to one or more people or rotated through the household; points, weekly winners and reward picks; a subtle completion celebration by default, with the full confetti reserved for the weekly winner fanfare; completion is rewarded, missed chores are never punished
- **Meals**: week plan with per-person meals (assign each meal to a household member or Everyone), Breakfast / Lunch / Dinner / Snack slots you can turn on or off, recipes (import from a link), groceries and kitchen timers
- **Cameras**: Frigate, RTSP (through the optional bundled go2rtc), MJPEG and snapshot URLs, with configurable layouts
- **Weather**: forecast, NEXRAD radar loop and NWS warnings, cached on the server
- **Media**: Plex, Jellyfin, Home Assistant speakers and Spotify, with a compact one-row mini player that keeps the track title and volume visible and never covers your content. Starting a music video pauses the regular music and hides the music bar until the video is closed. Unmuting a camera in full screen lowers the music to 5% without stopping it, and the volume comes back when the last unmuted camera is muted or closed. Plex and Jellyfin show a tab for each library you choose (Music, Movies, TV Shows with Shows → Seasons → Episodes, Music Videos, Photos), and Spotify playlists can be favorited, hidden and sorted manually or by last played
- **Made for the wall**: eight themes, optional automatic sunrise/sunset light/dark switching, UI scale from 50% to 150% (including 50%, 60% and 70%), on-screen keyboard, tabs you can reorder or hide, optional PIN, in-app confirm/alert/prompt dialogs (no native browser dialogs), and no device sniffing
- **Yours**: one SQLite database in one folder, secrets encrypted at rest, JSON backup and restore, home-network-only access by default

<table>
<tr>
<td width="33%"><img src="docs/screenshots/chores.png" alt="Chores"><br><sub>Chores</sub></td>
<td width="33%"><img src="docs/screenshots/meals.png" alt="Meal plan"><br><sub>Meal plan</sub></td>
<td width="33%"><img src="docs/screenshots/weather.png" alt="Weather radar"><br><sub>Weather radar</sub></td>
</tr>
<tr>
<td width="33%"><img src="docs/screenshots/rewards.png" alt="Rewards leaderboard"><br><sub>Weekly rewards leaderboard</sub></td>
</tr>
</table>

## Themes

There are eight themes. Pick one in Settings → Appearance. Each theme restyles the whole app.

Liquid Glass, Flat, Flat Light, Paper, Ship Terminal, Wasteland, Freighter and High Contrast. Liquid Glass can be resource-intensive on slower devices, and the animated weather effects only run on Liquid Glass.

**Auto sunrise/sunset switching** (Settings → Appearance, off by default) switches between a day theme and a night theme at your local sunrise and sunset (7:00 AM / 7:00 PM if no location is set).

**UI scale** (per device) can be set to Auto, 50%, 60%, 70%, 80%, 90%, 100%, 110%, 125% or 150%.

<table>
<tr>
<td align="center"><img src="docs/screenshots/themes/glass.png" alt="Liquid Glass"><br><sub>Liquid Glass</sub></td>
<td align="center"><img src="docs/screenshots/themes/flat.png" alt="Flat"><br><sub>Flat</sub></td>
<td align="center"><img src="docs/screenshots/themes/paper.png" alt="Paper"><br><sub>Paper</sub></td>
<td align="center"><img src="docs/screenshots/themes/terminal.png" alt="Ship Terminal"><br><sub>Ship Terminal</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/themes/pipboy.png" alt="Wasteland"><br><sub>Wasteland</sub></td>
<td align="center"><img src="docs/screenshots/themes/freighter.png" alt="Freighter"><br><sub>Freighter</sub></td>
<td align="center"><img src="docs/screenshots/themes/contrast.png" alt="High Contrast"><br><sub>High Contrast</sub></td>
<td align="center"><img src="docs/screenshots/themes/flat-light.png" alt="Flat Light"><br><sub>Flat Light</sub></td>
</tr>
</table>

It scales down to a phone too:

<table>
<tr>
<td align="center"><img src="docs/screenshots/phone-glass.png" width="220" alt="Calendar on a phone"></td>
<td align="center"><img src="docs/screenshots/phone-paper.png" width="220" alt="Chores on a phone, Paper theme"></td>
<td align="center"><img src="docs/screenshots/phone-terminal.png" width="220" alt="Calendar on a phone, Ship Terminal theme"></td>
</tr>
</table>

## Quick start

**One-line install** on Debian or Ubuntu (a VM, an LXC container or bare metal):

```sh
curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash
```

It installs Python 3.11+ and ffmpeg, creates a `clearsky` service user and a hardened `clearsky.service`, and prints the address.
On first run the hub opens the setup wizard at `/setup` directly; no setup token is needed. The wizard walks you through household, members (with an emoji picker), location, an optional PIN, network access (with clear copy about the LAN-only safety guard), screens, theme, and switches for using the on-screen keyboard during and after setup.

**Docker Compose** builds the image from this folder:

```sh
git clone https://github.com/jessehouser/clearsky.git && cd clearsky
docker compose up -d --build        # open http://<this-host>:8000
```

A prebuilt multi-architecture image (amd64 and arm64, so Raspberry Pi works too) is published to GitHub Container Registry and can be pulled
anonymously. It follows the `main` branch; there are no release tags yet:

```sh
CLEARSKY_IMAGE=ghcr.io/jessehouser/clearsky:main docker compose pull
CLEARSKY_IMAGE=ghcr.io/jessehouser/clearsky:main docker compose up -d --no-build
```

## Updating

**Script installs:**

```sh
curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash -s -- --upgrade
```

`--update` does the same thing. The database is snapshotted to `/var/lib/clearsky/backups` first, and your settings and data are kept.

**Docker** (run from the compose folder):

```sh
docker compose pull && docker compose up -d
```

Your settings and data stay in the `clearsky-data` volume; if the new version changes the database schema, it snapshots the database to `/data/backups` before migrating.

## Install details

**Docker**
- Everything lives in one volume (`clearsky-data` at `/data`): database, backups, photos, reward images, caches and `secret.key`.
  Back up the volume; without `secret.key`, saved sign-ins have to be entered again.
- No reverse proxy is needed. The app serves its own WebSockets, streams, photos and upload limit (`HUB_MAX_BODY_MB`, default 20).
- Cameras without Frigate: copy `go2rtc.yaml.example` to `go2rtc.yaml`, set `CLEARSKY_GO2RTC_URL=http://go2rtc:1984`, then run
  `docker compose --profile cameras up -d`. go2rtc stays on the internal network; add cameras in Settings as type RTSP.
- Upgrade: `git pull && docker compose up -d --build` (or pull the image again). The database is snapshotted to `/data/backups`
  before any migration, and a newer database refuses to start on older code.

**install.sh** (from a clone, or piped as above)

```sh
sudo bash install.sh                 # install or repair; safe to run again, never overwrites the config file or the key
sudo bash install.sh --upgrade       # snapshot the database, update the app and packages, restart (--update is an alias)
curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash -s -- --upgrade
```

Options: `--port N`, `--with-nginx` (optional reverse proxy on :80), `--no-start` (containers without systemd), `--ref REF`, `--yes`
(no prompts; piped installs read prompts from the terminal and fall back to defaults). Files: `/opt/clearsky`,
`/etc/clearsky`, `/var/lib/clearsky`. Back up `/var/lib/clearsky` and `/etc/clearsky/secret.key`.

**Access**: Clearsky only answers devices on your home network. Locked out? Set `HUB_NETGUARD=off` (or add a network to
`HUB_ALLOW_CIDRS`) and restart. Don't expose it to the internet without a VPN or an authenticating proxy in front.

## Integrations

| | | Guide |
|---|---|---|
| Calendar | Local calendar (built in, no account), Google Calendar (service account or sign-in), iCloud, CalDAV, iCal/ICS links | [Google](docs/integrations/google-calendar.md), [iCloud, CalDAV and links](docs/integrations/calendar-links.md) |
| Cameras | Frigate, RTSP via go2rtc, MJPEG, snapshot URLs | [Frigate](docs/integrations/frigate.md), [RTSP and MJPEG](docs/integrations/cameras-rtsp.md) |
| Media | Plex, Jellyfin, Home Assistant speakers, Spotify (Advanced) | [Plex](docs/integrations/plex.md), [Jellyfin](docs/integrations/jellyfin.md), [Home Assistant](docs/integrations/home-assistant.md), [Spotify](docs/integrations/spotify.md) |
| Weather | Open-Meteo forecast, NEXRAD radar, NWS warnings | no setup, just pick a location |

Sign-ins are entered in Settings, stored encrypted, and never sent to the browser.

## Configuration

Most things are set in the app under Settings. Environment options (paths, network access, optional integrations) are listed in
[`.env.example`](.env.example) and the [configuration reference](docs/configuration.md); install.sh keeps them in
`/etc/clearsky/clearsky.env`, Docker takes them under `environment:` in `compose.yaml`. See also
[upgrading](docs/upgrade.md) and [backup and restore](docs/backup-restore.md).

## Troubleshooting

- **"Permission denied" / "os error 13" from install.sh**: run it with sudo (`sudo bash install.sh`, or `| sudo bash`); piping into plain
  `bash` as a normal user can't work. The installer checks this first and says so. Use `bash install.sh` if the file lost its executable bit
  (for example from a ZIP download).
- **Windows**: install.sh is for Linux. Use Docker Desktop (`docker compose up -d --build`), or open an Ubuntu (WSL) terminal and work from the Linux
  filesystem (`cd ~`), not `/mnt/c`. A Windows checkout can turn scripts into CRLF line endings; the repo's `.gitattributes` keeps `*.sh` as LF, and a CRLF
  copy is fixed with `sed -i 's/\r$//' install.sh`.
- **Install prompts**: a first install asks for the port and whether to put nginx in front. It reads your answers from the terminal even when piped, and prints progress as it goes. `--yes` skips both questions and takes the defaults (port 8000, no nginx); the full log is `/var/log/clearsky-install.log`.
- **noexec `/tmp` or `/opt`**: the installer picks a temp folder that allows running programs; if none exists, set `TMPDIR` to one.
- **Service won't start**: `journalctl -u clearsky -n 50` (Docker: `docker compose logs clearsky`).
- **Can't open the page from another device**: the default access rule only allows home-network addresses; see Access above.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md); commits need a DCO sign-off (`git commit -s`).
Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License

Clearsky is free software under the GNU Affero General Public License, version 3 or (at your option) any later version
(SPDX: `AGPL-3.0-or-later`); see [LICENSE](LICENSE). If you run a modified version for others over a network, offer them its
source; Settings → About links to it.

Copyright (C) 2026 Jesse Houser

Bundled third-party files keep their own licenses: Leaflet (BSD-2-Clause, `app/static/vendor/leaflet/LICENSE`), hls.js (Apache-2.0)
and the fonts in `app/static/fonts` (SIL Open Font License 1.1, license texts beside them).
