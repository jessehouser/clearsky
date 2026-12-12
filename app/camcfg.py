"""Camera list + layout config (v=42, camera types v=55). Stored in the hub DB (settings 'cameras' / 'camera_layout'), included in
Backup & restore. Holds names, stream names, URLs and layout choices only. Camera logins never live here: they go in the encrypted
secrets store (secretbox, key 'camera:<id>') and the API only reports has_credentials.

v=55 camera `type`: frigate | rtsp | onvif | hls | mjpeg | snapshot. Older entries only had `source` (frigate | go2rtc | url) and
are mapped on read: frigate -> frigate, go2rtc -> rtsp (a stream relayed by Frigate's go2rtc), url -> snapshot or mjpeg by url_kind.
`source`/`url_kind` stay in sync with `type` so players and older pages keep working. onvif and hls are reserved for later."""
import re, ipaddress, socket, os, asyncio
from urllib.parse import urlsplit, parse_qsl

MAX_CAMS = 16
SOURCES = ('frigate', 'go2rtc', 'url')
TYPES = ('frigate', 'rtsp', 'onvif', 'hls', 'mjpeg', 'snapshot')
READY_TYPES = ('frigate', 'rtsp', 'mjpeg', 'snapshot')   # rtsp = existing go2rtc stream names only, until the bundled go2rtc lands
PRESETS = ('auto', '1', '2x1', '2x2', '3x3', 'big')
CAM_RE = re.compile(r'[A-Za-z0-9_\-]{1,64}')         # Frigate camera name / hub id (also used in API paths)
STREAM_RE = re.compile(r'[A-Za-z0-9_\-.]{1,64}')     # go2rtc stream name
BADQ = re.compile(r'pass|pwd|token|key|secret|auth|user|login|sig|cred', re.I)

DEFAULT_CAM = {'enabled': True, 'type': 'frigate', 'source': 'frigate', 'frigate': '', 'stream': '', 'sub': '', 'url': '', 'url_kind': 'jpeg', 'tile': 'standard', 'full': 'main',
               'fit': 'cover', 'live': 'inherit', 'audio': False, 'rotate': 0, 'tap': ''}
DEFAULT_LAYOUT = {'preset': 'auto', 'big': ''}
ENUMS = {'source': SOURCES, 'url_kind': ('jpeg', 'mjpeg'), 'tile': ('standard', 'high', 'smooth'), 'full': ('main', 'sub'), 'fit': ('cover', 'contain'),
         'live': ('inherit', 'live', 'snapshot'), 'rotate': (0, 90, 180, 270)}

BLOCKED_NETS = [ipaddress.ip_network(n) for n in ('0.0.0.0/8', '127.0.0.0/8', '169.254.0.0/16', '224.0.0.0/4', '240.0.0.0/4',
                                                  '::/128', '::1/128', 'fe80::/10', 'ff00::/8', '::ffff:0:0/96', '64:ff9b::/96')]
HUB_PORTS = {80, 443, int(os.environ.get('HUB_PORT', '8000') or 8000)}
NO_URL_LOGIN = 'No usernames or passwords in the URL. Put the login in the Username and Password boxes.'

def _ip_problem(ip):
    """None if the address may be fetched, else a short reason. Private and public both allowed (public gets a warning elsewhere)."""
    if any(ip in n for n in BLOCKED_NETS) or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_unspecified or ip.is_reserved:
        return 'That address is not allowed (loopback, link-local and cloud metadata addresses are blocked)'
    return None

def is_public(ip): return not (ip.is_private or ip.is_loopback or ip.is_link_local)

_own = None
def own_addresses():
    """The hub's own IPs, so a camera URL cannot point back at the hub's web port."""
    global _own
    if _own is None:
        a = set()
        try: a.update(i[4][0] for i in socket.getaddrinfo(socket.gethostname(), None))
        except OSError: pass
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(('192.0.2.1', 9)); a.add(s.getsockname()[0]); s.close()
        except OSError: pass
        _own = {ipaddress.ip_address(x.split('%')[0]) for x in a if x}
    return _own

def url_check(u):
    """(error, warning) for a camera URL, checked without DNS. error=None means it may be saved; hostnames are re-checked after DNS
    on every fetch (guard()). warning is set for addresses outside the home network (allowed, but flagged)."""
    if not isinstance(u, str) or not u: return 'Enter a URL', None
    if len(u) > 300: return 'URL is too long', None
    try: p = urlsplit(u)
    except ValueError: return 'Not a valid URL', None
    if p.scheme not in ('http', 'https'): return 'Use an http:// or https:// URL', None
    if p.username is not None or p.password is not None or '@' in (p.netloc or ''): return NO_URL_LOGIN, None
    host = (p.hostname or '').rstrip('.')
    if not host: return 'The URL needs a camera address', None
    try: port = p.port
    except ValueError: return 'Bad port', None
    if any(BADQ.search(k) for k, _ in parse_qsl(p.query, keep_blank_values=True)): return 'No tokens or passwords in the URL. Put the login in the Username and Password boxes.', None
    try: ip = ipaddress.ip_address(host)
    except ValueError:
        if host == 'localhost' or host.endswith('.localhost') or host in ('metadata', 'metadata.google.internal'): return 'That address is not allowed', None
        if not re.fullmatch(r'[A-Za-z0-9.\-]{1,253}', host) or re.fullmatch(r'[0-9.]+|0x[0-9a-fx.]*', host, re.I): return 'Not a valid camera address', None
        return None, None
    e = _ip_problem(ip)
    if e: return e, None
    if ip in own_addresses() and (port or (443 if p.scheme == 'https' else 80)) in HUB_PORTS: return 'That is this hub’s own address', None
    return None, ('This address is outside your home network. The hub will fetch it over the internet.' if is_public(ip) else None)

def url_error(u): return url_check(u)[0]

async def guard(u):
    """Re-check a URL right before fetching: resolve the host and refuse if any address is blocked. Returns (error, warning)."""
    e, w = url_check(u)
    if e: return e, None
    p = urlsplit(u); host = p.hostname.rstrip('.')
    try: ipaddress.ip_address(host); return None, w
    except ValueError: pass
    try: infos = await asyncio.get_running_loop().getaddrinfo(host, p.port or (443 if p.scheme == 'https' else 80), type=socket.SOCK_STREAM)
    except OSError: return 'The camera name could not be found on the network', None
    pub = False
    for i in infos:
        ip = ipaddress.ip_address(i[4][0].split('%')[0]); e = _ip_problem(ip)
        if e: return e, None
        if ip in own_addresses() and (p.port or (443 if p.scheme == 'https' else 80)) in HUB_PORTS: return 'That is this hub’s own address', None
        pub = pub or is_public(ip)
    return None, ('This address is outside your home network. The hub will fetch it over the internet.' if pub else None)

def type_of(c):
    """Camera type, mapping legacy `source` entries. If an entry's type and source disagree, source wins (an older page edited it)."""
    src = c.get('source'); t = c.get('type')
    legacy = None
    if src == 'frigate': legacy = 'frigate'
    elif src == 'go2rtc': legacy = 'rtsp'
    elif src == 'url': legacy = 'mjpeg' if c.get('url_kind') == 'mjpeg' else 'snapshot'
    if t in TYPES and (legacy is None or legacy == t or (legacy == 'snapshot' and t == 'mjpeg' and 'url_kind' not in c)): return t
    return legacy or 'frigate'

def source_of(t): return {'frigate': 'frigate', 'rtsp': 'go2rtc', 'mjpeg': 'url', 'snapshot': 'url'}.get(t, 'url')

def host_of(u):
    try: return (urlsplit(u).hostname or '').lower(), urlsplit(u).port
    except ValueError: return '', None

def _s(v, n): return v.strip()[:n] if isinstance(v, str) else ''

def clean_cam(c, strict=True):
    """Return a full camera dict. strict: raise ValueError on bad input; otherwise coerce/drop silently (stored/imported data)."""
    if not isinstance(c, dict): raise ValueError('Bad camera entry')
    o = dict(DEFAULT_CAM)
    o['id'] = _s(c.get('id'), 64)
    if not CAM_RE.fullmatch(o['id']):
        if strict: raise ValueError('Camera id must be letters, numbers, _ or -')
        raise ValueError('bad id')
    o['name'] = _s(c.get('name'), 60) or o['id']
    t = type_of(c)
    if t not in READY_TYPES:
        if strict: raise ValueError('That camera type is coming in a later update')
        raise ValueError('type not ready')
    c = dict(c); c['source'] = source_of(t)
    if t in ('mjpeg', 'snapshot'): c['url_kind'] = 'mjpeg' if t == 'mjpeg' else 'jpeg'
    o['type'] = t
    o['enabled'] = c.get('enabled', True) is not False
    o['audio'] = bool(c.get('audio', False))
    for k, allowed in ENUMS.items():
        v = c.get(k, DEFAULT_CAM.get(k))
        if k == 'rotate':
            try: v = int(v)
            except (TypeError, ValueError): v = 0
        if v not in allowed:
            if strict: raise ValueError(f'Bad value for {k}')
            v = DEFAULT_CAM[k]
        o[k] = v
    for k, rx in (('frigate', CAM_RE), ('stream', STREAM_RE), ('sub', STREAM_RE)):
        v = _s(c.get(k), 64)
        if v and not rx.fullmatch(v):
            if strict: raise ValueError(f'Bad {k} name (letters, numbers, _ - only)')
            v = ''
        o[k] = v
    if o['source'] == 'frigate' and not o['frigate']: o['frigate'] = o['id']
    if o['source'] in ('frigate', 'go2rtc') and not o['stream']: o['stream'] = o['frigate'] or o['id']
    if o['source'] == 'url':
        u = _s(c.get('url'), 300); e = url_check(u)[0]
        if e:
            if strict: raise ValueError(e)
            raise ValueError('bad url')
        o['url'] = u
    else: o['url'] = ''
    o['tap'] = _s(c.get('tap'), 64)
    return o

def clean_list(lst, strict=True):
    if not isinstance(lst, list): raise ValueError('Cameras must be a list')
    if strict and len(lst) > MAX_CAMS: raise ValueError(f'At most {MAX_CAMS} cameras')
    out, seen = [], set()
    for c in lst[:MAX_CAMS]:
        try: o = clean_cam(c, strict)
        except ValueError:
            if strict: raise
            continue
        if o['id'] in seen:
            if strict: raise ValueError('Two cameras share the id ' + o['id'])
            continue
        seen.add(o['id']); out.append(o)
    for o in out:  # tap target must be another camera in the list
        if o['tap'] == o['id'] or o['tap'] not in seen: o['tap'] = ''
    return out

def clean_layout(l, cams=None):
    o = dict(DEFAULT_LAYOUT)
    if isinstance(l, dict):
        if l.get('preset') in PRESETS: o['preset'] = l['preset']
        b = _s(l.get('big'), 64); o['big'] = b if (cams is None or any(c['id'] == b for c in cams)) else ''
    return o

def find(cams, cid):
    for c in cams or []:
        if isinstance(c, dict) and c.get('id') == cid: return c
    return None

def frigate_name(c): return c.get('frigate') or c.get('id')

def streams(cams):
    """go2rtc stream names the WebSocket relay may open (only names the config mentions)."""
    s = set()
    for c in cams or []:
        if c.get('source') in ('frigate', 'go2rtc'):
            for k in ('stream', 'sub'):
                if c.get(k): s.add(c[k])
    return s

def migrate(db):
    """First run on v=42: write today's hard-coded setup (the 4 Frigate cameras) into the DB in the full format, and an 'auto' layout."""
    r = db.q1('SELECT value FROM settings WHERE key=?', ('cameras',))
    cams = clean_list(db.get_setting('cameras'), strict=False)
    cur = db.get_setting('cameras')
    if r is None or cams != cur: db.set_setting('cameras', cams)
    if db.q1('SELECT 1 AS x FROM settings WHERE key=?', ('camera_layout',)) is None: db.set_setting('camera_layout', clean_layout(None))
