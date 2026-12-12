# Configuration reference

Precedence: environment variable > value saved in the app (Settings or the setup wizard) > built-in default.
Docker: set variables under `environment:` in `compose.yaml`. install.sh: `/etc/clearsky/clearsky.env`. Restart after changes.
Secrets never go in the database in plain text: tokens and passwords entered in the app are encrypted with the key file.

## Paths
| Variable | Default | Notes |
|---|---|---|
| `HUB_DATA_DIR` | `/var/lib/clearsky` (Docker `/data`) | Moves every path below at once |
| `HUB_DB` | `<data>/clearsky.db` | SQLite database |
| `HUB_BACKUP_DIR` | `<data>/backups` | Automatic snapshots (before migrations, imports, upgrades); last 30 kept |
| `HUB_PHOTOS` | `<data>/photos` | Recipe photos |
| `HUB_REWARDS_DIR` | `<data>/rewards` | Reward images |
| `HUB_IMG_CACHE` | `<data>/imgcache` | Music artwork cache |
| `HUB_WX_DIR` | `<data>/wxcache` | Radar/forecast cache |
| `HUB_SECRET_KEY_FILE` | `/etc/clearsky/secret.key` if present, else `secret.key` beside the DB | Encryption key (created 0600 on first use). Back it up |
| `HUB_SECRET_KEY` | unset | The key itself instead of a file |
| `GOOGLE_SA_FILE` | `/etc/clearsky/google-sa.json` (Docker `/data/google-sa.json`) | Optional Google service-account key file |

## Household
| Variable | Default | Notes |
|---|---|---|
| `HUB_TZ` | wizard/Settings, else `UTC` | IANA name, e.g. `Europe/Berlin`. When set, the wizard can't change it |
| `HUB_WEATHER_LAT`, `HUB_WEATHER_LON`, `HUB_WEATHER_NAME`, `HUB_WEATHER_UNITS` | none | Default weather location until one is set in the app (`fahrenheit` or `celsius`) |
| `HUB_APP_NAME` | `Clearsky` | Product name in headers, device names and the block page |
| `HUB_HOME_CALENDAR` | `Home Calendar` | Google calendar picked by name when none is pinned |
| `HUB_USER_AGENT` | `<app name> (home kiosk)` | Sent to public weather services; NWS asks for contact info |

## Network and access
| Variable | Default | Notes |
|---|---|---|
| `HUB_NETGUARD` | `lan` | `lan`: only private/LAN addresses get in. `off`: no address check (escape hatch, or when a VPN/proxy with sign-in protects it) |
| `HUB_ALLOW_CIDRS` | none | Extra allowed client networks, comma separated (e.g. `100.64.0.0/10` for Tailscale) |
| `HUB_TRUST_PEER_HEADER` | `on` (Docker and install.sh set `off`) | Use `X-Hub-Peer` from a reverse proxy on the same host. Must be `off` when clients reach the app directly |
| `HUB_TUNNEL_IPS` | none | Advanced: tunnel hosts (e.g. cloudflared). Their requests are allowed only when `CF-Connecting-IP` is the home's own WAN IP. Turns on WAN-IP lookups (1.1.1.1, ipify) |
| `HUB_ALLOW_IPS` | none | Advanced: extra client IPs allowed through a tunnel |
| `HUB_PUBLIC_HOST` | none | Public HTTPS hostname for the Spotify sign-in callback |
| `HUB_MAX_BODY_MB` | `20` | Upload size limit |
| `HUB_PORT` | `8000` | Port (also used to refuse camera URLs pointing back at the hub) |
| `HUB_BIND` | `0.0.0.0` | install.sh only: listen address (`127.0.0.1` behind nginx) |

## Integrations (optional; all can be set in the app instead)
| Variable | Notes |
|---|---|
| `FRIGATE_URL`, `FRIGATE_USER`, `FRIGATE_PASSWORD` | Frigate NVR; when set they win over Settings |
| `HUB_GO2RTC_URL` | go2rtc server for RTSP cameras (Docker cameras profile: `http://go2rtc:1984`) |
| `HUB_PLEX_URL` | Default Plex server address for a not-yet-linked install |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI` | Spotify Advanced (your own developer app) |

`HUB_FAKE_NOW_FILE` exists for tests only; never set it in production.
