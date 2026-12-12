"""v=43 weather cache: NEXRAD radar frames (Iowa Environmental Mesonet) + NWS alert polygons, fetched by the hub and served to clients.
Disk: HUB_WX_DIR (<data>/wxcache), never the DB. Frames are keyed by a 5-minute slot (epoch seconds). Each refresh fetches only the
newest frame (first run / after downtime: the IEM 'mNNm' products backfill up to 50 min) for a fixed tile set (CONUS z3-5 + home z6-8); other
tiles of a listed frame are read-through (fetched on first request, then kept). Pruned to the newest FRAMES frames and a size cap.
Upstream down -> last good frames/alerts keep being served and the API says stale. No secrets involved (public data)."""
import json, math, os, shutil, threading, time, datetime as dt, logging
import httpx
from . import config, db

log = logging.getLogger('hub.wx')
DIR = config.data_path('HUB_WX_DIR', 'wxcache')
IEM = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/'
UA = config.USER_AGENT  # HUB_USER_AGENT (NWS asks for contact info in it)
SLOT = 300; FRAMES = 11; CAP = 150 * 1024 * 1024
ZMIN, ZMAX = 3, 9
CONUS = (24.3, -125.0, 49.8, -66.5)  # s w n e: the "USA" view
_lock = threading.Lock(); _fetch = threading.Semaphore(6)
_cli = None; _seen = [0.0]; _st = {'ok': 0.0, 'err': '', 'try': 0.0}
_ALERTS = {'t': 0, 'data': None}


def _client():
    global _cli
    if _cli is None: _cli = httpx.Client(timeout=15, headers={'User-Agent': UA}, follow_redirects=False)
    return _cli


def _xy(lat, lon, z):
    n = 2 ** z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def tile_set():
    """(z,x,y) prefetched for every frame: USA view z3-5, home view z6-8 (home +-rx/ry tiles)."""
    out = []
    for z in (3, 4, 5):
        x0, y0 = _xy(CONUS[2], CONUS[1], z); x1, y1 = _xy(CONUS[0], CONUS[3], z)
        out += [(z, x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    try:
        w = db.get_setting('weather') or {}; lat, lon = float(w['lat']), float(w['lon'])
    except Exception:
        return out  # no weather location set: only the national view is prefetched
    for z, rx, ry in ((6, 2, 2), (7, 3, 2), (8, 4, 3)):
        cx, cy = _xy(lat, lon, z); n = 2 ** z
        out += [(z, x, y) for x in range(max(0, cx - rx), min(n - 1, cx + rx) + 1) for y in range(max(0, cy - ry), min(n - 1, cy + ry) + 1)]
    return out


def _fdir(ts): return os.path.join(DIR, 'radar', str(int(ts)))
def _tpath(ts, z, x, y): return os.path.join(_fdir(ts), str(z), f'{x}_{y}.png')


def frames():
    """Complete frames on disk, oldest first."""
    d = os.path.join(DIR, 'radar'); out = []
    try:
        for n in os.listdir(d):
            if n.isdigit() and os.path.exists(os.path.join(d, n, '.done')): out.append(int(n))
    except FileNotFoundError:
        pass
    return sorted(out)[-FRAMES:]


def _product(ts, cur):
    age = (cur - ts) // 60
    if age <= 0: return 'nexrad-n0q-900913'
    if age > 50 or age % 5: return None
    return f'nexrad-n0q-900913-m{age:02d}m'


def _get_tile(ts, z, x, y, cur):
    """Fetch one tile from IEM into the cache. Returns path or None."""
    p = _tpath(ts, z, x, y)
    if os.path.exists(p): return p
    prod = _product(ts, cur)
    if not prod: return None
    with _fetch:
        r = _client().get(f'{IEM}{prod}/{z}/{x}/{y}.png')
    if r.status_code != 200 or not r.content.startswith(b'\x89PNG'): raise RuntimeError(f'IEM {r.status_code}')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    t = p + f'.{threading.get_ident()}.tmp'
    with open(t, 'wb') as f: f.write(r.content)
    os.replace(t, p)
    return p


def _size():
    n = 0
    for r, _, fs in os.walk(os.path.join(DIR, 'radar')):
        for f in fs:
            try: n += os.path.getsize(os.path.join(r, f))
            except OSError: pass
    return n


def prune():
    have = frames(); keep = set(have)
    d = os.path.join(DIR, 'radar')
    for n in os.listdir(d) if os.path.isdir(d) else []:
        if not n.isdigit() or int(n) not in keep: shutil.rmtree(os.path.join(d, n), ignore_errors=True)  # incomplete/old
    while len(have) > 1 and _size() > CAP:
        shutil.rmtree(_fdir(have.pop(0)), ignore_errors=True)


def refresh_radar(now=None):
    from concurrent.futures import ThreadPoolExecutor
    now = now or time.time(); cur = int(now // SLOT) * SLOT
    want = [t for t in range(cur - (FRAMES - 1) * SLOT, cur + 1, SLOT) if not os.path.exists(os.path.join(_fdir(t), '.done'))]
    if not want: return 0
    tiles = tile_set(); done = 0; bad = 0
    for ts in reversed(want):  # newest first, so "now" shows up before the backfill
        os.makedirs(_fdir(ts), exist_ok=True)
        def one(t):
            try: _get_tile(ts, *t, cur); return True
            except Exception as e: return str(e)
        with ThreadPoolExecutor(4) as ex: res = list(ex.map(one, tiles))
        errs = [r for r in res if r is not True]
        if len(errs) > len(tiles) // 4:  # mostly failing: leave incomplete (retried next cycle), keep serving older frames
            _st['err'] = errs[0]; bad += 1
            if ts == cur: break  # upstream down; do not hammer it with the backfill
            continue
        open(os.path.join(_fdir(ts), '.done'), 'w').write(str(int(time.time()))); done += 1
    if done: _st['ok'] = time.time(); _st['err'] = ''
    prune()
    return done


def radar_state():
    fr = frames(); now = time.time()
    newest = fr[-1] if fr else 0
    return {'frames': [{'ts': t, 'age_min': int(round((now - t) / 60))} for t in fr], 'now': int(now), 'updated': newest,
            'fetched': int(_st['ok']), 'stale': (not fr) or now - newest > 15 * 60, 'err': _st['err'] if (not fr or now - newest > 15 * 60) else '',
            'source': 'NEXRAD composite, Iowa Environmental Mesonet (NWS data)'}


def tile(ts, z, x, y):
    """bytes of a cached tile (read-through), or None."""
    _seen[0] = time.time()
    if z < ZMIN or z > ZMAX or not (0 <= x < 2 ** z and 0 <= y < 2 ** z): return None
    if ts not in frames(): return None
    p = _tpath(ts, z, x, y)
    if not os.path.exists(p):
        try: p = _get_tile(ts, z, x, y, int(time.time() // SLOT) * SLOT)
        except Exception as e: log.info('wx tile miss %s/%s/%s: %s', z, x, y, e); return None
    if not p: return None
    with open(p, 'rb') as f: return f.read()


# ---------------- alerts (NWS) ----------------
def _round(c):
    return round(c, 3) if isinstance(c, (int, float)) else [_round(x) for x in c]


def refresh_alerts():
    r = httpx.get('https://api.weather.gov/alerts/active', params={'status': 'actual', 'message_type': 'alert,update'},
                  headers={'User-Agent': UA, 'Accept': 'application/geo+json'}, timeout=25)
    r.raise_for_status(); feats = []
    for f in r.json().get('features') or []:
        g = f.get('geometry')
        if not g or not g.get('coordinates'): continue
        p = f.get('properties') or {}
        feats.append({'type': 'Feature', 'geometry': {'type': g['type'], 'coordinates': _round(g['coordinates'])},
                      'properties': {'id': p.get('id') or f.get('id'), 'event': p.get('event'), 'area': p.get('areaDesc'),
                                     'expires': p.get('ends') or p.get('expires'), 'headline': p.get('headline'), 'severity': p.get('severity')}})
    d = {'type': 'FeatureCollection', 'features': feats, 'updated': dt.datetime.now(dt.timezone.utc).isoformat()}
    _ALERTS.update(t=time.time(), data=d)
    os.makedirs(DIR, exist_ok=True)
    with open(os.path.join(DIR, 'alerts.json.tmp'), 'w') as f: json.dump(d, f)
    os.replace(os.path.join(DIR, 'alerts.json.tmp'), os.path.join(DIR, 'alerts.json'))
    return d


def alerts():
    """Cached alerts (refresher keeps them <=2 min old). Falls back to a live fetch if nothing cached, then to the disk copy; flags stale."""
    _seen[0] = time.time()
    if not _ALERTS['data'] or time.time() - _ALERTS['t'] > 180:
        try: refresh_alerts()
        except Exception as e:
            log.info('alerts fetch failed: %s', e)
            if not _ALERTS['data']:
                try:
                    with open(os.path.join(DIR, 'alerts.json')) as f: _ALERTS.update(t=0, data=json.load(f))
                except Exception: return None
    d = dict(_ALERTS['data']); d['stale'] = time.time() - _ALERTS['t'] > 600
    return d


# ---------------- refresher thread ----------------
def _weather_hidden():
    try:
        from . import db, tabs
        return db.conn is not None and tabs.is_hidden(db, 'weather')
    except Exception: return False

def _loop():
    last_alert = 0
    while True:
        try:
            if _weather_hidden():  # v=56: Weather tab turned off for the household: no radar/alert refresh
                time.sleep(60); continue
            now = time.time(); idle = now - _seen[0] > 3 * 3600  # nobody opened the weather tab for 3h: slow down
            _st['try'] = now
            if now - last_alert > (900 if idle else 120):
                last_alert = now
                try: refresh_alerts()
                except Exception as e: log.info('alerts refresh failed: %s', e)
            cur = int(now // SLOT) * SLOT
            if now - cur >= 60 or not frames():  # IEM publishes a minute or so after the slot starts
                if not idle or now - _st['ok'] > 900:
                    try: refresh_radar(now)
                    except Exception as e: _st['err'] = str(e); log.warning('radar refresh failed: %s', e)
        except Exception:
            log.exception('wx loop')
        time.sleep(30)


def start():
    os.makedirs(os.path.join(DIR, 'radar'), exist_ok=True)
    _seen[0] = time.time()
    try:
        with open(os.path.join(DIR, 'alerts.json')) as f: _ALERTS.update(t=0, data=json.load(f))
    except Exception: pass
    fr = frames()
    if fr: _st['ok'] = float(fr[-1])
    prune()
    threading.Thread(target=_loop, name='wxcache', daemon=True).start()
