"""Deployment config (non-secret values only). Precedence: environment > DB setting > built-in default.
Install-specific values (names, hosts, addresses, timezone, default weather location) live here and in the server's env file,
never in the code. Secrets (tokens, passwords, API keys) are NOT handled here. Nothing here is ever sent to the browser
except the small public subset in client() (served as /config.js)."""
import json, logging, os, sqlite3
from zoneinfo import ZoneInfo

log = logging.getLogger('hub.config')
_SRC = {}
def _legacy(new, old):
    """Default path; an older install that only has the pre-rename path (and no new one) keeps using it."""
    return old if (not os.path.exists(new) and os.path.exists(old)) else new

DATA_DIR = os.environ.get('HUB_DATA_DIR', '').strip() or _legacy('/var/lib/clearsky', '/var/lib/hub')   # one directory for db, backups, photos, caches (Docker: /data)
DB_FILE = os.environ.get('HUB_DB', '').strip() or _legacy(os.path.join(DATA_DIR, 'clearsky.db'), os.path.join(DATA_DIR, 'hub.db'))
LEGACY_LAYOUT = os.path.basename(DB_FILE) == 'hub.db'   # pre-rename install (hub.db): keeps writing householdhub-export files

def _db(key):
    """Read one household setting straight from the DB file (read-only); None when the DB or key doesn't exist yet."""
    try:
        p = DB_FILE
        if not os.path.exists(p): return None
        c = sqlite3.connect('file:' + p + '?mode=ro', uri=True, timeout=2)
        try: r = c.execute('SELECT value FROM settings WHERE key=?', (key,)).fetchone()
        finally: c.close()
        return json.loads(r[0]) if r else None
    except Exception:
        return None

def data_path(env, name):
    """A file/dir under the data directory unless its own env var overrides it."""
    v = os.environ.get(env, '').strip()
    return v or os.path.join(DATA_DIR, name)

def get(name, env, default='', db_key=None):
    v = os.environ.get(env)
    if v is not None and v.strip() != '':
        _SRC[name] = 'env'; return v.strip()
    if db_key:
        d = _db(db_key)
        if d not in (None, ''):
            _SRC[name] = 'db'; return str(d)
    _SRC[name] = 'default'; return default

APP_NAME = get('app_name', 'HUB_APP_NAME', 'Clearsky')                    # product name in device names, headers, 403 page
TZ_NAME = get('timezone', 'HUB_TZ', 'UTC', db_key='timezone')             # household timezone (IANA name)
try:
    TZ = ZoneInfo(TZ_NAME)
except Exception:
    log.warning('unknown timezone %r, using UTC', TZ_NAME); TZ_NAME = 'UTC'; TZ = ZoneInfo('UTC'); _SRC['timezone'] = 'default'
PUBLIC_HOST = get('public_host', 'HUB_PUBLIC_HOST', '')                   # optional public HTTPS hostname (Spotify OAuth callback)
TUNNEL_IPS = {x.strip() for x in get('tunnel_ips', 'HUB_TUNNEL_IPS', '').split(',') if x.strip()}  # trusted tunnel/proxy hosts (netguard)
PLEX_URL = get('plex_url', 'HUB_PLEX_URL', '').rstrip('/')                # default Plex server URL for a not-yet-configured install
USER_AGENT = get('user_agent', 'HUB_USER_AGENT', APP_NAME + ' (home kiosk)')  # sent to public weather services (NWS asks for contact info)
NETGUARD = get('netguard', 'HUB_NETGUARD', 'lan', db_key='netguard_mode').lower()  # lan (default) | off
if NETGUARD not in ('lan', 'off'): log.warning('unknown HUB_NETGUARD %r, using lan', NETGUARD); NETGUARD = 'lan'
ALLOW_CIDRS = [x.strip() for x in get('allow_cidrs', 'HUB_ALLOW_CIDRS', '').split(',') if x.strip()]  # extra allowed client networks (e.g. a VPN)
# X-Hub-Peer is the client address set by a local reverse proxy (the legacy nginx setup). Without a proxy in front, a client could forge it,
# so the Docker image and install.sh set HUB_TRUST_PEER_HEADER=off. Unset keeps the original behaviour for existing proxied installs.
TRUST_PEER_HEADER = get('trust_peer_header', 'HUB_TRUST_PEER_HEADER', 'on').lower() not in ('0', 'off', 'false', 'no')
MAX_BODY_MB = int(get('max_body_mb', 'HUB_MAX_BODY_MB', '20') or 20)        # request body limit (uploads)
GO2RTC_URL = get('go2rtc_url', 'HUB_GO2RTC_URL', '').rstrip('/')        # bundled go2rtc (Compose profile 'cameras'); RTSP camera streams relay through it
HOME_CALENDAR_NAME = get('home_calendar', 'HUB_HOME_CALENDAR', 'Home Calendar')  # Google calendar picked by name when none is pinned

def set_timezone(name):
    """Switch the household timezone at runtime (setup wizard). Modules that copied config.TZ get the new zone too."""
    global TZ, TZ_NAME
    try: z = ZoneInfo(name)
    except Exception: return False
    import sys
    old = TZ; TZ, TZ_NAME = z, name; _SRC['timezone'] = 'db'
    for m in list(sys.modules.values()):
        if getattr(m, '__name__', '').startswith(__package__ + '.') and getattr(m, 'TZ', None) is old: m.TZ = z
    return True

def weather_default():
    """Default weather location used until the household sets one in Settings. Empty (no location) unless the env provides it."""
    try:
        lat, lon = float(os.environ['HUB_WEATHER_LAT']), float(os.environ['HUB_WEATHER_LON'])
    except (KeyError, ValueError):
        return {'name': '', 'lat': None, 'lon': None, 'units': 'fahrenheit'}
    return {'name': os.environ.get('HUB_WEATHER_NAME', '').strip(), 'lat': lat, 'lon': lon,
            'units': 'celsius' if os.environ.get('HUB_WEATHER_UNITS', '').strip().lower() == 'celsius' else 'fahrenheit'}

def client():
    """Public, non-secret subset for the browser (served as /config.js)."""
    return {'appName': APP_NAME, 'tz': TZ_NAME, 'publicHost': PUBLIC_HOST}

def report():
    """Where each value came from (no values of secrets exist here); logged once at startup."""
    return {k: _SRC.get(k, 'default') for k in ('app_name', 'timezone', 'public_host', 'tunnel_ips', 'plex_url', 'user_agent', 'home_calendar', 'netguard', 'allow_cidrs', 'trust_peer_header', 'max_body_mb', 'go2rtc_url')}
