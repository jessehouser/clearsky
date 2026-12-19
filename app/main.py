import json, os, re, time, uuid, datetime as dt, calendar as pycal
import httpx
from fastapi import FastAPI, HTTPException, Request, UploadFile, File, WebSocket, Header
from fastapi.responses import Response, FileResponse, HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from zoneinfo import ZoneInfo
from . import pin as pinmod, setup
from . import config, db, calsrc, frigate, plex, spotify, netguard, rewards, backup, camcfg, wxcache, timers, secretbox, camfetch, tabs, calconn, providers, netsafe, jellyfin, ha

TZ = config.TZ
PHOTOS = config.data_path('HUB_PHOTOS', 'photos')
STATIC = os.path.join(os.path.dirname(__file__), 'static')
app = FastAPI(title=config.APP_NAME, docs_url=None, redoc_url=None)
app.add_middleware(netguard.Guard)
app.router.on_startup.append(netguard.start)
app.router.on_startup.append(lambda: camcfg.migrate(db))
app.router.on_startup.append(calconn.migrate)
app.router.on_startup.append(wxcache.start)
app.include_router(rewards.router)
app.include_router(backup.router)
app.router.on_startup.append(rewards.on_start)
db.init()
setup.start()
os.makedirs(PHOTOS, exist_ok=True)

def today():
    return dt.datetime.now(TZ).date()

def pin_ok(pin):
    pinmod.require(pin)

@app.exception_handler(calsrc.CalError)
async def calerr(req, exc):
    from fastapi.responses import JSONResponse
    return JSONResponse({'detail': str(exc)}, status_code=400)

@app.get('/config.js')
def client_config():
    # small, non-secret, per-install values for the front end (app name, timezone, public host); loaded before app.js
    return Response('window.HUBCFG=' + json.dumps(config.client()) + ';', media_type='application/javascript', headers={'Cache-Control': 'no-store'})

@app.get('/healthz')
def healthz():
    db.q1('SELECT 1 AS ok'); return {'ok': True}

# ---------------- settings ----------------
PUBLIC_KEYS = ['chore_celebration', 'weather', 'clock24', 'week_start', 'day_start_hour', 'day_end_hour', 'night', 'idle_return_min', 'osk', 'theme_anim',
               'cameras', 'camera_layout', 'camera_mode', 'ui_theme', 'ui_theme_auto', 'ui_theme_day', 'ui_theme_night', 'tabs', 'meal_slots']
UI_THEMES = ('glass', 'flat', 'flat-light', 'paper', 'terminal', 'pipboy', 'contrast', 'freighter')

@app.get('/api/settings')
def get_settings():
    out = {k: db.get_setting(k) for k in PUBLIC_KEYS}
    out['cameras'] = camcfg.clean_list(out['cameras'], strict=False); out['camera_layout'] = camcfg.clean_layout(out['camera_layout'], out['cameras'])
    have = set(secretbox.names('camera:'))
    for c in out['cameras']: c['has_credentials'] = c['type'] in ('mjpeg', 'snapshot') and ('camera:' + c['id']) in have
    gs = db.get_setting('google')
    out['cal_connections'] = calconn.listing()
    out['google'] = {'client_id': gs.get('client_id', ''), 'has_secret': bool(calsrc.osec().get('client_secret')), 'redirect_uri': gs.get('redirect_uri', ''),
                     'sa_source': calsrc.sa_source(), 'key_file': os.path.exists(calsrc.SA_FILE), 'key_path': calsrc.SA_FILE, 'sa_calendar_id': gs.get('sa_calendar_id', ''),
                     'connected': calsrc.connected(), 'oauth_connected': bool(calsrc.osec().get('refresh_token')), 'mode': calsrc.mode(), 'sa_email': calsrc.sa_email(), 'key_error': calsrc.sa_error(), 'account': gs.get('account', ''), 'home': gs.get('home') or None,
                     'loopback': calsrc.LOOPBACK}
    out['pin_set'] = bool(db.get_setting('pin'))
    out['setup_needed'] = setup.needed(); out['household_name'] = db.get_setting('household_name') or ''
    out['frigate'] = frigate.configured()
    out['frigate_cfg'] = frigate.status()
    out['tabs'] = tabs.state(db)
    out['meal_slots'] = _clean_meal_slots(out.get('meal_slots'), strict=False)
    out['spotify'] = spotify.status()
    return out

@app.get('/api/ui-theme')
def ui_theme():
    t = db.get_setting('ui_theme')
    d = db.get_setting('ui_theme_day')
    n = db.get_setting('ui_theme_night')
    return {
        'theme': t if t in UI_THEMES else 'glass',
        'auto': bool(db.get_setting('ui_theme_auto')),
        'day': d if d in UI_THEMES else 'flat-light',
        'night': n if n in UI_THEMES else 'flat',
    }

@app.get('/api/tabs')
def tabs_get():
    """Tab registry + household visibility (also the hook for the setup wizard): order, hidden, visible, registry, presets."""
    return tabs.describe(db)

@app.put('/api/tabs')
async def tabs_put(req: Request, x_hub_pin: str = Header('')):
    """Save {order, hidden} or {preset}. PIN-gated; at least one tab must stay visible; unknown ids are rejected."""
    pin_ok(x_hub_pin); b = await req.json()
    if isinstance(b, dict) and b.get('preset'):
        vis = tabs.PRESETS.get(b['preset'])
        if not vis: raise HTTPException(400, 'Unknown preset')
        b = {'order': vis + [x for x in tabs.IDS if x not in vis], 'hidden': [x for x in tabs.IDS if x not in vis]}
    try: v = tabs.clean(b, strict=True)
    except ValueError as e: raise HTTPException(400, str(e))
    db.set_setting('tabs', v)
    return tabs.describe(db)

@app.post('/api/pin/check')
async def pin_check(req: Request):
    b = await req.json()
    if pinmod.verify(b.get('pin')): return {'ok': True}
    return {'ok': False, 'locked': pinmod.locked()}

@app.put('/api/settings')
async def put_settings(req: Request, x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin)
    b = await req.json()
    for k, v in b.items():
        if k == 'chore_celebration' and v not in ('full', 'subtle', 'off'): raise HTTPException(400, 'chore_celebration must be full, subtle or off')
        if k == 'ui_theme' and v not in UI_THEMES: raise HTTPException(400, 'unknown theme')
        if k == 'ui_theme_auto': v = b[k] = bool(v)
        if k in ('ui_theme_day', 'ui_theme_night') and v not in UI_THEMES: raise HTTPException(400, 'unknown theme')
        if k == 'camera_mode' and v not in ('live', 'snapshot'): raise HTTPException(400, 'camera_mode must be live or snapshot')
        if k == 'tabs':
            try: v = b[k] = tabs.clean(v, strict=True)
            except ValueError as e: raise HTTPException(400, str(e))
        if k == 'meal_slots': v = b[k] = _clean_meal_slots(v, strict=True)
        if k == 'cameras':
            logins = _cam_logins(v)
            try: v = b[k] = camcfg.clean_list(v, strict=True)
            except ValueError as e: raise HTTPException(400, str(e))
            _save_cam_logins(v, logins)
        if k == 'camera_layout': v = b[k] = camcfg.clean_layout(v, camcfg.clean_list(b['cameras'], False) if 'cameras' in b else camcfg.clean_list(db.get_setting('cameras'), False))
        if k in PUBLIC_KEYS: db.set_setting(k, v)
        elif k == 'pin': pinmod.set_pin(v)
        elif k == 'ical_feeds' and isinstance(v, list): calconn.from_ical_feeds([f for f in v if isinstance(f, dict)])  # pre-v=57 pages
    return get_settings()

# ---------------- members ----------------
@app.get('/api/members')
def members():
    return db.q('SELECT * FROM members WHERE active=1 ORDER BY sort, id')

@app.post('/api/members')
async def add_member(req: Request, x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); b = await req.json()
    i = db.x('INSERT INTO members(name,color,emoji,sort) VALUES(?,?,?,?)', (b.get('name', 'New'), b.get('color', '#9aa4ff'), b.get('emoji', ''), b.get('sort', 99)))
    return db.q1('SELECT * FROM members WHERE id=?', (i,))

@app.put('/api/members/{mid}')
async def upd_member(mid: int, req: Request, x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); b = await req.json()
    db.x('UPDATE members SET name=?, color=?, emoji=?, sort=? WHERE id=?', (b['name'], b['color'], b.get('emoji', ''), b.get('sort', 0), mid))
    return db.q1('SELECT * FROM members WHERE id=?', (mid,))

@app.delete('/api/members/{mid}')
def del_member(mid: int, x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); db.x('UPDATE members SET active=0 WHERE id=?', (mid,)); return {'ok': True}

# ---------------- NWS active alerts (polygons only), cached ----------------
@app.get('/api/weather/alerts')
def weather_alerts():  # v=43: served from the hub's wxcache (refreshed in the background); stale flag when NWS is unreachable
    d = wxcache.alerts()
    if not d: raise HTTPException(502, 'NWS alerts unavailable')
    return d


@app.get('/api/weather/radar')
def weather_radar():  # frame list for the loop, newest last; tiles come from /api/weather/radar/tile/...
    wxcache._seen[0] = time.time()
    return Response(json.dumps(wxcache.radar_state()), media_type='application/json', headers={'Cache-Control': 'no-store'})


_BLANK = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360606060000000050001a5f645400000000049454e44ae426082')


@app.get('/api/weather/radar/tile/{ts}/{z}/{x}/{y}.png')
def weather_radar_tile(ts: int, z: int, x: int, y: int):
    b = wxcache.tile(ts, z, x, y)
    if b is None:  # not cached and not fetchable: transparent tile (no broken-image icons), do not cache
        return Response(_BLANK, media_type='image/png', headers={'Cache-Control': 'no-store', 'X-Hub-Cache': 'miss'})
    return Response(b, media_type='image/png', headers={'Cache-Control': 'public, max-age=86400, immutable', 'X-Hub-Cache': 'hit'})


# ---------------- weather ----------------
_wx = {}
@app.get('/api/weather')
def weather():
    w = db.get_setting('weather')
    if w.get('lat') is None or w.get('lon') is None:  # location step skipped: a clean empty state, not an error
        return {'configured': False, 'message': 'Set your location in Settings → Weather.'}
    key = (w['lat'], w['lon'], w.get('units'))
    if _wx.get('key') == key and time.time() - _wx.get('t', 0) < 900:
        return _wx['data']
    unit = 'fahrenheit' if w.get('units', 'fahrenheit') == 'fahrenheit' else 'celsius'
    try:
        r = httpx.get('https://api.open-meteo.com/v1/forecast', params={
        'latitude': w['lat'], 'longitude': w['lon'], 'timezone': config.TZ_NAME, 'temperature_unit': unit,
        'wind_speed_unit': 'mph' if unit == 'fahrenheit' else 'kmh', 'forecast_days': 7,
        'current': 'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m,relative_humidity_2m,precipitation,rain,showers,snowfall',
        'daily': 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset'}, timeout=15)
        r.raise_for_status(); d = r.json(); d['name'] = w.get('name', '')
    except Exception:
        if _wx.get('key') == key and _wx.get('data'): return _wx['data']  # stale beats an error
        raise
    _wx.update(key=key, t=time.time(), data=d)
    return d

@app.get('/api/geocode')
def geocode(q: str):
    r = httpx.get('https://geocoding-api.open-meteo.com/v1/search', params={'name': q, 'count': 6, 'language': 'en', 'format': 'json'}, timeout=15)
    return [{'name': f"{x['name']}, {x.get('admin1', '')}".strip(', '), 'country': x.get('country', ''), 'lat': x['latitude'], 'lon': x['longitude']}
            for x in r.json().get('results', [])]

# ---------------- kitchen timers (v=46) ----------------
@app.get('/api/timers')
def timers_list():
    return timers.listing()


@app.post('/api/timers')
async def timers_create(req: Request):
    b = await req.json()
    try: return timers.create(b.get('name', ''), b.get('seconds', 0))
    except (ValueError, TypeError) as e: raise HTTPException(400, str(e))


@app.post('/api/timers/{tid}/{act}')
async def timers_action(tid: int, act: str, req: Request):
    try: b = await req.json()
    except Exception: b = {}
    try: return timers.action(tid, act, b.get('seconds') if act != 'rename' else b.get('name'))
    except KeyError: raise HTTPException(404, 'no such timer')
    except (ValueError, TypeError) as e: raise HTTPException(400, str(e))


# ---------------- calendar (Google "Home Calendar" only + optional iCal overlays; chores not shown since 2026-11-27) ----------------
def _chore_events(start, end):
    out = []
    mem = {m['id']: m for m in members()}
    for c in db.q('SELECT * FROM chores WHERE active=1 AND due_date IS NOT NULL AND due_date>=? AND due_date<?', (start[:10], end[:10])):
        m = mem.get(c['member_id'])
        out.append({'id': f"chore{c['id']}", 'source': 'chore', 'calendar': 'chores', 'calendarName': 'Chores', 'title': '✓ ' + c['title'],
                    'start': c['due_date'], 'end': c['due_date'], 'allDay': True, 'color': m['color'] if m else '#9aa4ff', 'editable': False,
                    'choreId': c['id']})
    return out

_LOCAL_COLOR_RE = re.compile(r'^#[0-9a-fA-F]{3,8}$')

def _local_event(r, mem=None, default_color=None):
    if mem is None: mem = {m['id']: m for m in members()}
    if default_color is None: default_color = db.get_setting('local_calendar_color') or '#7c9cff'
    m = mem.get(r['member_id'])
    custom = (r.get('color') or '').strip()
    col = custom or (m['color'] if m else default_color)
    return {'id': str(r['id']), 'source': 'local', 'calendar': 'local', 'calendarName': 'Local',
            'title': r['title'], 'start': r['start'], 'end': r['end'] or r['start'], 'allDay': bool(r['all_day']),
            'location': r.get('location') or '', 'notes': r.get('notes') or '', 'color': col,
            'customColor': custom, 'memberId': r['member_id'], 'editable': True}

def _local_events(start, end):
    s_day, e_day = start[:10], end[:10]
    mem = {m['id']: m for m in members()}
    default_color = db.get_setting('local_calendar_color') or '#7c9cff'
    rows = db.q(
        "SELECT * FROM events WHERE substr(start, 1, 10) < ? AND substr(COALESCE(NULLIF(end, ''), start), 1, 10) >= ? ORDER BY start, id",
        (e_day, s_day),
    )
    return [_local_event(r, mem, default_color) for r in rows]

def _norm_local_event(b):
    title = str(b.get('title') or '').strip()[:200]
    start = str(b.get('start') or '').strip()[:40]
    if not title or not start:
        raise HTTPException(400, 'Title and start are required')
    all_day = 1 if b.get('allDay') else 0
    end = str(b.get('end') or '').strip()[:40] or start
    if all_day:
        start = start[:10]
        end = max(end[:10], start)
    location = str(b.get('location') or '').strip()[:300]
    notes = str(b.get('notes') or '')[:4000]
    mid = b.get('memberId')
    try: member_id = int(mid) if mid not in (None, '') else None
    except (TypeError, ValueError): raise HTTPException(400, 'Invalid memberId')
    raw_col = str(b.get('color') or '').strip()[:32]
    color = raw_col if _LOCAL_COLOR_RE.match(raw_col) else ''
    return (title, start, end, all_day, location, notes, member_id, color)

@app.get('/api/events')
def events(start: str, end: str, chores: int = 0):
    """start/end: ISO dates or datetimes (local)."""
    def norm(s):
        d = dt.datetime.fromisoformat(s) if 'T' in s else dt.datetime.combine(dt.date.fromisoformat(s), dt.time())
        if d.tzinfo is None: d = d.replace(tzinfo=TZ)
        return d.isoformat()
    s, e = norm(start), norm(end)
    out, errors = [], []
    if chores: out += _chore_events(s, e)
    out += _local_events(s, e)
    try: out += calsrc.google_events(s, e)
    except Exception as ex: errors.append(str(ex))
    more, errs = calconn.events(s, e)
    return {'events': out + more, 'errors': errors + errs}

@app.post('/api/calendar/refresh')
def cal_refresh():
    calsrc.invalidate(); calconn.forget(); return {'ok': True}

# ---------------- integrations: provider catalog + calendar connections (v=57) ----------------
@app.get('/api/integrations/providers')
def integ_providers(kind: str = 'calendar'):
    """Declarative catalog (meta + setup steps/fields) so Settings and the setup wizard render providers generically."""
    if kind != 'calendar': raise HTTPException(400, 'unknown kind')
    return {'kind': kind, 'providers': providers.describe(kind)}

@app.get('/api/calendar/connections')
def calconn_list():
    return {'connections': calconn.listing(), 'google': {'connected': calsrc.connected(), 'mode': calsrc.mode()}}

@app.post('/api/calendar/connections')
async def calconn_save(req: Request, x_hub_pin: str = Header('')):
    """Create (no id) or update (id) one read-only calendar connection. Blank password / link keeps the saved one."""
    pin_ok(x_hub_pin); b = await req.json()
    if not isinstance(b, dict): raise HTTPException(400, 'bad request')
    try: return {'connection': calconn.upsert(b)}
    except ValueError as e: raise HTTPException(400, str(e))

@app.delete('/api/calendar/connections/{cid}')
def calconn_delete(cid: str, x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin)
    try: calconn.remove(cid)
    except ValueError as e: raise HTTPException(404, str(e))
    return {'ok': True}

@app.post('/api/calendar/connections/test')
async def calconn_test(req: Request, x_hub_pin: str = Header('')):
    """Try a connection before saving: ICS → event count; CalDAV/iCloud → the calendars found. PIN-gated, rate-limited."""
    pin_ok(x_hub_pin); _rate_limit(); b = await req.json()
    if not isinstance(b, dict): raise HTTPException(400, 'bad request')
    _test_gate['busy'] = True
    try:
        import asyncio
        return await asyncio.get_running_loop().run_in_executor(None, calconn.test, b)
    finally: _test_gate['busy'] = False

def _need_google():
    if not calsrc.connected(): raise HTTPException(400, 'Google Calendar is not connected (Settings).')

@app.post('/api/events')
async def create_event(req: Request):
    b = await req.json()
    src = str(b.get('source') or ('google' if calsrc.connected() else 'local')).strip().lower()
    if src == 'local':
        vals = _norm_local_event(b)
        eid = db.x('INSERT INTO events(title,start,end,all_day,location,notes,member_id,color) VALUES(?,?,?,?,?,?,?,?)', vals)
        return _local_event(db.q1('SELECT * FROM events WHERE id=?', (eid,)))
    if src == 'google':
        _need_google()
        if not b.get('title') or not b.get('start'): raise HTTPException(400, 'Title and start are required')
        return calsrc.google_create(b)
    raise HTTPException(400, 'Unsupported calendar source')

@app.put('/api/events/{source}/{eid:path}')
async def update_event(source: str, eid: str, req: Request):
    if source == 'local':
        try: lid = int(eid)
        except ValueError: raise HTTPException(400, 'Invalid local event id')
        if not db.q1('SELECT id FROM events WHERE id=?', (lid,)): raise HTTPException(404, 'Event not found')
        vals = _norm_local_event(await req.json())
        db.x('UPDATE events SET title=?,start=?,end=?,all_day=?,location=?,notes=?,member_id=?,color=? WHERE id=?', vals + (lid,))
        return _local_event(db.q1('SELECT * FROM events WHERE id=?', (lid,)))
    if source != 'google': raise HTTPException(400, 'Read-only calendar')
    _need_google(); return calsrc.google_update(eid, await req.json())

@app.delete('/api/events/{source}/{eid:path}')
def delete_event(source: str, eid: str):
    if source == 'local':
        try: lid = int(eid)
        except ValueError: raise HTTPException(400, 'Invalid local event id')
        if not db.q1('SELECT id FROM events WHERE id=?', (lid,)): raise HTTPException(404, 'Event not found')
        db.x('DELETE FROM events WHERE id=?', (lid,))
        return {'ok': True}
    if source != 'google': raise HTTPException(400, 'Read-only calendar')
    _need_google(); calsrc.google_delete(eid); return {'ok': True}

# ---------------- google oauth ----------------
@app.post('/api/google/config')
async def google_config(req: Request, x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); b = await req.json(); s = db.get_setting('google')
    if 'client_id' in b: s['client_id'] = b['client_id'].strip()
    if b.get('client_secret'): calsrc._oput(client_secret=b['client_secret'].strip()[:200])
    if 'redirect_uri' in b: s['redirect_uri'] = b['redirect_uri'].strip()
    if 'sa_calendar_id' in b:
        cid = str(b['sa_calendar_id'] or '').strip()[:200]
        if cid != s.get('sa_calendar_id', ''):
            s['sa_calendar_id'] = cid
            if (s.get('home') or {}).get('id') != cid: s['home'] = {}
    db.set_setting('google', s); calsrc.invalidate(); return {'ok': True}

@app.post('/api/google/sa-key')
async def google_sa_key(req: Request, x_hub_pin: str = Header('')):
    """Save a pasted service-account JSON key in the encrypted store (only when no key file is present). Returns the account email."""
    pin_ok(x_hub_pin); b = await req.json()
    try: email = calsrc.set_sa_key(b.get('key'))
    except ValueError as e: raise HTTPException(400, str(e))
    if b.get('calendar_id') is not None:
        s = db.get_setting('google'); cid = str(b.get('calendar_id') or '').strip()[:200]
        if cid != s.get('sa_calendar_id'): s['sa_calendar_id'] = cid; s['home'] = {}
        db.set_setting('google', s)
    return {'ok': True, 'sa_email': email}

@app.delete('/api/google/sa-key')
def google_sa_key_delete(x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); calsrc.clear_sa_key(); return {'ok': True}

@app.get('/api/google/calendars')
def google_calendars(x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); _need_google(); return {'calendars': [c for c in calsrc.list_calendars()]}

@app.put('/api/google/home')
async def google_set_home(req: Request, x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); _need_google(); b = await req.json()
    return calsrc.set_home(str(b.get('id') or ''))

@app.get('/api/google/auth-url')
def google_auth_url(x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); return {'url': calsrc.auth_url(), 'redirect_uri': calsrc.redirect_uri()}

@app.post('/api/google/exchange')
async def google_exchange(req: Request, x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); b = await req.json()
    return {'account': calsrc.exchange(b.get('code', ''))}

@app.get('/oauth/callback')
def oauth_callback(request: Request):
    """Used only when a custom https redirect URI pointing at this hub is configured."""
    try:
        calsrc.exchange(str(request.url))
        return HTMLResponse('<meta http-equiv="refresh" content="1;url=/#settings">Google Calendar connected. Returning…')
    except Exception as ex:
        return HTMLResponse(f'Google connection failed: {ex}', status_code=400)

@app.post('/api/google/disconnect')
def google_disconnect(x_hub_pin: str = Header('')):
    pin_ok(x_hub_pin); calsrc.disconnect(); return {'ok': True}

@app.get('/api/google/check')
def google_check():
    return calsrc.check()

@app.get('/api/google/home')
def google_home():
    _need_google(); return calsrc.home()

# ---------------- chores ----------------
def _advance(c, base):
    rec = c['recurrence']
    if rec == 'daily': return base + dt.timedelta(days=1)
    if rec == 'custom': return base + dt.timedelta(days=max(1, int(c['interval_days'] or 1)))
    if rec == 'weekly':
        days = [int(d) for d in (c['weekdays'] or '').split(',') if d.strip() != '']  # 0=Mon..6=Sun
        if not days: return base + dt.timedelta(days=7 * max(1, int(c['interval_days'] or 1)))
        for i in range(1, 8):
            n = base + dt.timedelta(days=i)
            if n.weekday() in days: return n
    if rec == 'monthly':
        y, m = (base.year + (base.month // 12), base.month % 12 + 1)
        return dt.date(y, m, min(base.day, pycal.monthrange(y, m)[1]))
    return None

CHORE_LOOKBACK_DAYS = 7  # pending occurrences older than this are not listed; today is always generated
CHORE_UPCOMING_DAYS = 7

def _series_start(c):
    raw = (c.get('start_date') or c.get('due_date') or today().isoformat())[:10]
    return dt.date.fromisoformat(raw)

def _on_schedule(c, d):
    rec = c.get('recurrence') or 'none'
    if rec in ('none', 'daily'): return True
    if rec == 'custom':
        return (d - _series_start(c)).days % max(1, int(c['interval_days'] or 1)) == 0
    if rec == 'weekly':
        days = [int(x) for x in str(c['weekdays'] or '').split(',') if str(x).strip() != '']
        if not days:
            return (d - _series_start(c)).days % (7 * max(1, int(c['interval_days'] or 1))) == 0
        return d.weekday() in days
    if rec == 'monthly':
        start = _series_start(c)
        return d.day == min(start.day, pycal.monthrange(d.year, d.month)[1])
    return True

def _dates_in_window(c, start, end):
    """Scheduled occurrence dates in [start, end], inclusive."""
    rec = c.get('recurrence') or 'none'
    if rec == 'none':
        if c.get('due_date'):
            d = dt.date.fromisoformat(c['due_date'][:10])
            return [d] if start <= d <= end else ([d] if d < start else [])  # one-time overdue stays visible past the cap
        return []
    d = _series_start(c)
    if not _on_schedule(c, d):
        d = _advance(c, d)
        if not d: return []
    guard = 0
    while d < start:
        nxt = _advance(c, d)
        if not nxt or nxt <= d: return []
        d = nxt; guard += 1
        if guard > 800: return []
    out = []
    while d and d <= end:
        if d >= start: out.append(d)
        nxt = _advance(c, d)
        if not nxt or nxt <= d: break
        d = nxt
        if len(out) > 40: break
    return out

def _logs_for(cid, start, end):
    rows = db.q('SELECT * FROM chore_log WHERE chore_id=? AND due_date>=? AND due_date<=? ORDER BY done_at',
                (cid, start.isoformat() if hasattr(start, 'isoformat') else start, end.isoformat() if hasattr(end, 'isoformat') else end))
    out = {}
    for l in rows: out[l['due_date'][:10]] = l
    return out

def _assignee_map():
    out = {}
    for r in db.q('SELECT chore_id, member_id FROM chore_assignees ORDER BY rowid'):
        out.setdefault(r['chore_id'], []).append(r['member_id'])
    return out

def _chore_ids(c, amap=None):
    ids = (amap if amap is not None else _assignee_map()).get(c['id'])
    if ids: return ids
    return [c['member_id']] if c.get('member_id') else []

def _occurrence_view(c, mem, due, log):
    t = today()
    ev = dict(c)
    ev['member_ids'] = c.get('_ids') or ([c['member_id']] if c.get('member_id') else [])
    ev.pop('_ids', None)
    ev['members'] = [mem[i] for i in ev['member_ids'] if i in mem]
    ev['due_date'] = due.isoformat() if due else None
    ev['occurrence'] = ev['due_date']
    ev['last'] = log
    if log and log.get('status') == 'missed': ev['status'] = 'missed'
    elif log and (log.get('status') or 'done') == 'done': ev['status'] = 'done'
    elif not due: ev['status'] = 'none'
    elif due < t: ev['status'] = 'overdue'
    elif due == t: ev['status'] = 'today'
    else: ev['status'] = 'upcoming'
    ev['weekdays'] = [int(d) for d in (c['weekdays'] or '').split(',') if str(d).strip() != ''] if isinstance(c.get('weekdays'), str) else (c.get('weekdays') or [])
    ev['member'] = mem.get(c['member_id'])
    return ev

def _occurrences(include_done=0):
    mem = {m['id']: m for m in members()}
    t = today()
    w0, w1 = t - dt.timedelta(days=CHORE_LOOKBACK_DAYS), t + dt.timedelta(days=CHORE_UPCOMING_DAYS)
    rows = db.q('SELECT * FROM chores ' + ('' if include_done else 'WHERE active=1 ') + 'ORDER BY id')
    amap = _assignee_map()
    for c in rows: c['_ids'] = _chore_ids(c, amap)
    # resolved (done/missed) occurrences live in History (/api/chores/history), not the active list
    out = []
    for c in rows:
        rec = c.get('recurrence') or 'none'
        if rec == 'none' and not c.get('due_date'):
            out.append(_occurrence_view(c, mem, None, None)); continue
        if rec == 'none':
            dates = _dates_in_window(c, dt.date(1970,1,1), w1)  # keep a single overdue one-time item even if older than 7 days
        else:
            start = max(w0, _series_start(c))
            dates = _dates_in_window(c, start, t)  # past window + today
            if t not in dates and t >= _series_start(c) and _on_schedule(c, t):
                dates.append(t)
            nxt = _dates_in_window(c, t + dt.timedelta(days=1), w1)
            if nxt: dates.append(nxt[0])  # only the next future occurrence, so the list is not flooded
            dates = sorted(set(dates))
        logs = _logs_for(c['id'], (min(dates) if dates else w0), (max(dates) if dates else w1))
        for d in dates:
            log = logs.get(d.isoformat())
            ev = _occurrence_view(c, mem, d, log)
            if ev['status'] in ('done', 'missed') and not include_done: continue
            out.append(ev)
    out.sort(key=lambda x: (x['due_date'] is None, x['due_date'] or '', x['id']))
    return out

@app.get('/api/chores')
def chores(include_done: int = 0):
    return _occurrences(include_done)

def _set_assignees(cid, b):
    valid = {x['id'] for x in members()}
    ids = b.get('member_ids')
    if ids is None: ids = [b['member_id']] if b.get('member_id') else []
    seen = []
    for i in ids:
        try: i = int(i)
        except Exception: continue
        if i in valid and i not in seen: seen.append(i)
    db.x('DELETE FROM chore_assignees WHERE chore_id=?', (cid,))
    for i in seen: db.x('INSERT INTO chore_assignees(chore_id, member_id) VALUES(?,?)', (cid, i))
    db.x('UPDATE chores SET member_id=? WHERE id=?', (seen[0] if seen else None, cid))

def _chore_fields(b):
    wd = ','.join(str(int(d)) for d in (b.get('weekdays') or []))
    mids = b.get('member_ids')
    if mids is None: mids = [b['member_id']] if b.get('member_id') else []
    return (b['title'], b.get('notes', ''), (int(mids[0]) if mids else None), b.get('due_date') or today().isoformat(), b.get('recurrence', 'none'),
            int(b.get('interval_days') or 1), wd, int(b.get('points') or 1), 1 if (b.get('rotate') and len(mids) == 1) else 0, b.get('icon', ''))

@app.post('/api/chores')
async def add_chore(req: Request):
    b = await req.json()
    if not b.get('title'): raise HTTPException(400, 'Title required')
    fields = _chore_fields(b)
    i = db.x('INSERT INTO chores(title,notes,member_id,due_date,recurrence,interval_days,weekdays,points,rotate,icon,start_date) VALUES(?,?,?,?,?,?,?,?,?,?,?)', fields + (fields[3],))
    _set_assignees(i, b)
    return {'id': i}

@app.put('/api/chores/{cid}')
async def upd_chore(cid: int, req: Request):
    b = await req.json()
    fields = _chore_fields(b)
    db.x('UPDATE chores SET title=?,notes=?,member_id=?,due_date=?,recurrence=?,interval_days=?,weekdays=?,points=?,rotate=?,icon=?,start_date=? WHERE id=?', fields + (fields[3], cid))
    _set_assignees(cid, b)
    return {'ok': True}

@app.put('/api/chores/{cid}/assignees')
async def set_chore_assignees(cid: int, req: Request):
    """Assign only (v=31): never completes the chore or awards points."""
    if not db.q1('SELECT id FROM chores WHERE id=?', (cid,)): raise HTTPException(404)
    b = await req.json()
    _set_assignees(cid, {'member_ids': b.get('member_ids') or []})
    return {'ok': True, 'member_ids': _chore_ids(db.q1('SELECT * FROM chores WHERE id=?', (cid,)))}

@app.delete('/api/chores/{cid}')
def del_chore(cid: int):
    db.x('DELETE FROM chore_log_share WHERE log_id IN (SELECT id FROM chore_log WHERE chore_id=?)', (cid,)); db.x('DELETE FROM chore_assignees WHERE chore_id=?', (cid,))
    db.x('DELETE FROM chore_log WHERE chore_id=?', (cid,)); db.x('DELETE FROM chores WHERE id=?', (cid,)); return {'ok': True}

def _complete_chore(cid, b, status):
    """Record done/missed for one occurrence date only; never advances or skips other dates."""
    c = db.q1('SELECT * FROM chores WHERE id=?', (cid,))
    if not c: raise HTTPException(404)
    b = b or {}
    assigned = _chore_ids(c)
    if len(assigned) >= 2: team = assigned  # shared chore: one action covers everyone, points split evenly
    else:
        w = b.get('member_id') or (assigned[0] if assigned else None)
        team = [int(w)] if w else []
    picked = []
    if status == 'done' and isinstance(b.get('member_ids'), list):  # v=31: done picker; does not change saved assignees
        valid = {x['id'] for x in members()}
        for i in b['member_ids']:
            try: i = int(i)
            except Exception: continue
            if i in valid and i not in picked: picked.append(i)
    if picked: team = picked
    who = team[0] if team else None
    if b.get('due_date'):
        due = dt.date.fromisoformat(b['due_date'][:10])
    elif (c.get('recurrence') or 'none') == 'none' and c.get('due_date'):
        due = dt.date.fromisoformat(c['due_date'][:10])
    else:
        due = today()
    if due > today():
        raise HTTPException(400, 'This occurrence is not due yet')
    existing = db.q1("SELECT * FROM chore_log WHERE chore_id=? AND due_date=? ORDER BY done_at DESC LIMIT 1", (cid, due.isoformat()))
    if existing and (existing.get('status') or 'done') in ('done', 'missed'):
        return {'ok': True, 'id': existing['id'], 'already': True}
    lid = db.x('INSERT INTO chore_log(chore_id,member_id,done_at,due_date,prev_member_id,points,status) VALUES(?,?,?,?,?,?,?)',
               (cid, who, dt.datetime.now(TZ).isoformat(timespec='seconds'), due.isoformat(), c['member_id'], c['points'], status))
    each = (c['points'] or 0) / len(team) if team else 0
    for i in team: db.x('INSERT OR REPLACE INTO chore_log_share(log_id, member_id, points) VALUES(?,?,?)', (lid, i, each))
    if (c.get('recurrence') or 'none') == 'none':
        db.x('UPDATE chores SET active=0 WHERE id=?', (cid,))
    elif c['rotate'] and len(assigned) == 1:
        ids = [m['id'] for m in members()]
        cur = assigned[0]
        if cur in ids:
            nxt = ids[(ids.index(cur) + 1) % len(ids)]
            _set_assignees(cid, {'member_ids': [nxt]})
    return {'ok': True, 'id': lid}

@app.post('/api/chores/{cid}/done')
async def done_chore(cid: int, req: Request):
    b = await req.json() if (await req.body()) else {}
    return _complete_chore(cid, b, 'done')

@app.post('/api/chores/{cid}/missed')
async def missed_chore(cid: int, req: Request):
    b = await req.json() if (await req.body()) else {}
    return _complete_chore(cid, b, 'missed')

@app.post('/api/chores/undo/{lid}')
def undo_chore(lid: int):
    l = db.q1('SELECT * FROM chore_log WHERE id=?', (lid,))
    if not l: raise HTTPException(404)
    c = db.q1('SELECT * FROM chores WHERE id=?', (l['chore_id'],))
    if c and (c.get('recurrence') or 'none') == 'none':
        db.x('UPDATE chores SET active=1, member_id=? WHERE id=?', (l['prev_member_id'], l['chore_id']))
    elif c and c['rotate'] and l['prev_member_id'] is not None:
        latest = db.q1('SELECT id FROM chore_log WHERE chore_id=? ORDER BY done_at DESC LIMIT 1', (l['chore_id'],))
        if latest and latest['id'] == lid:
            _set_assignees(l['chore_id'], {'member_ids': [l['prev_member_id']]})
    db.x('DELETE FROM chore_log_share WHERE log_id=?', (lid,)); db.x('DELETE FROM chore_log WHERE id=?', (lid,)); return {'ok': True}

@app.get('/api/chores/history')
def chore_history(days: int = 14):
    days = max(1, min(int(days), 90))
    since = (dt.datetime.now(TZ) - dt.timedelta(days=days)).isoformat()
    rows = db.q("SELECT l.*, IFNULL(l.status,'done') status, c.title, c.icon, c.recurrence FROM chore_log l JOIN chores c ON c.id=l.chore_id WHERE l.done_at>=? ORDER BY l.done_at DESC LIMIT 400", (since,))
    sh = {}
    for s in db.q('SELECT log_id, member_id, points FROM chore_log_share WHERE log_id IN (SELECT id FROM chore_log WHERE done_at>=?) ORDER BY rowid', (since,)):
        sh.setdefault(s['log_id'], []).append({'member_id': s['member_id'], 'points': s['points']})
    for r in rows: r['shares'] = sh.get(r['id'], [])
    return rows

@app.get('/api/chores/stats')
def chore_stats(days: int = 7):
    since = (dt.datetime.now(TZ) - dt.timedelta(days=days)).isoformat()
    occ = _occurrences(0)
    out = []
    for m in members():
        J = "FROM chore_log_share s JOIN chore_log l ON l.id=s.log_id WHERE s.member_id=? AND l.done_at>=?"
        done = db.q1("SELECT COUNT(*) n, COALESCE(SUM(s.points),0) p " + J + " AND IFNULL(l.status,'done')='done'", (m['id'], since))
        missed = db.q1("SELECT COUNT(*) n " + J + " AND l.status='missed'", (m['id'], since))
        mine = [o for o in occ if m['id'] in o.get('member_ids', [])]
        open_n = sum(1 for o in mine if o['status'] in ('today', 'overdue'))
        over_n = sum(1 for o in mine if o['status'] == 'overdue')
        daily = db.q("SELECT substr(l.done_at,1,10) d, COUNT(*) n " + J + " AND IFNULL(l.status,'done')='done' GROUP BY d", (m['id'], since))
        out.append({'member': m, 'done': done['n'], 'missed': missed['n'], 'points': round(done['p'], 4), 'due': open_n, 'overdue': over_n, 'daily': daily})
    return out

# ---------------- recipes ----------------
def _recipe(r):
    if not r: return r
    r = dict(r)
    for k in ('tags', 'ingredients', 'steps'): r[k] = json.loads(r[k] or '[]')
    return r

@app.get('/api/recipes')
def recipes(q: str = '', tag: str = ''):
    rows = [_recipe(r) for r in db.q('SELECT * FROM recipes ORDER BY favorite DESC, title COLLATE NOCASE')]
    if q: rows = [r for r in rows if q.lower() in (r['title'] + ' ' + ' '.join(r['tags']) + ' ' + ' '.join(r['ingredients'])).lower()]
    if tag: rows = [r for r in rows if tag in r['tags']]
    return rows

@app.get('/api/recipes/{rid}')
def recipe(rid: int):
    r = _recipe(db.q1('SELECT * FROM recipes WHERE id=?', (rid,)))
    if not r: raise HTTPException(404)
    return r

def _rfields(b):
    def ints(v):
        try: return int(v) if v not in (None, '') else None
        except Exception: return None
    return (b.get('title', 'Untitled'), str(b.get('servings', '') or ''), ints(b.get('prep_min')), ints(b.get('cook_min')), json.dumps(b.get('tags') or []),
            json.dumps(b.get('ingredients') or []), json.dumps(b.get('steps') or []), b.get('notes', ''), b.get('source_url', ''), b.get('photo', ''),
            1 if b.get('favorite') else 0)

@app.post('/api/recipes')
async def add_recipe(req: Request):
    b = await req.json()
    i = db.x('INSERT INTO recipes(title,servings,prep_min,cook_min,tags,ingredients,steps,notes,source_url,photo,favorite) VALUES(?,?,?,?,?,?,?,?,?,?,?)', _rfields(b))
    return recipe(i)

@app.put('/api/recipes/{rid}')
async def upd_recipe(rid: int, req: Request):
    b = await req.json()
    db.x('UPDATE recipes SET title=?,servings=?,prep_min=?,cook_min=?,tags=?,ingredients=?,steps=?,notes=?,source_url=?,photo=?,favorite=?,updated=CURRENT_TIMESTAMP WHERE id=?', _rfields(b) + (rid,))
    return recipe(rid)

@app.delete('/api/recipes/{rid}')
def del_recipe(rid: int):
    db.x('UPDATE meal_plan SET recipe_id=NULL WHERE recipe_id=?', (rid,)); db.x('DELETE FROM recipes WHERE id=?', (rid,)); return {'ok': True}

def _save_photo(data, ext):
    if len(data) > 15 * 1024 * 1024: raise HTTPException(400, 'Photo too large')
    name = uuid.uuid4().hex + ext
    with open(os.path.join(PHOTOS, name), 'wb') as f: f.write(data)
    return '/photos/' + name

@app.post('/api/photos')
async def upload_photo(file: UploadFile = File(...)):
    ext = os.path.splitext(file.filename or '')[1].lower()
    if ext not in ('.jpg', '.jpeg', '.png', '.webp', '.gif'): ext = '.jpg'
    return {'url': _save_photo(await file.read(), ext)}

def _dur(s):
    m = re.match(r'P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?', s or '')
    if not m or not any(m.groups()): return None
    d, h, mi = (int(x or 0) for x in m.groups()); return d * 1440 + h * 60 + mi

def _txt(v):
    import html
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', str(v)))).strip()

@app.post('/api/recipes/import')
async def import_recipe(req: Request):
    url = (await req.json()).get('url', '').strip()
    if not url.startswith(('http://', 'https://')): raise HTTPException(400, 'Enter a full http(s) link')
    from curl_cffi.requests import AsyncSession
    async with AsyncSession(impersonate='chrome', timeout=25) as c:
        r = await c.get(url, allow_redirects=True)
        if r.status_code >= 400: raise HTTPException(422, f'That site returned HTTP {r.status_code}. You can add the recipe by hand.')
        found = None
        for blk in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', r.text, re.S | re.I):
            try: data = json.loads(blk.strip())
            except Exception: continue
            stack = [data]
            while stack and not found:
                o = stack.pop()
                if isinstance(o, list): stack += o
                elif isinstance(o, dict):
                    t = o.get('@type'); t = t if isinstance(t, list) else [t]
                    if 'Recipe' in t: found = o
                    else: stack += [o.get('@graph', [])] + [v for v in o.values() if isinstance(v, (dict, list))]
            if found: break
        if not found: raise HTTPException(422, "Couldn't find recipe data on that page (no schema.org Recipe). You can add it by hand.")
        steps = []
        def walk(ins):
            if isinstance(ins, str): steps.extend([_txt(s) for s in re.split(r'\n+', ins) if s.strip()])
            elif isinstance(ins, list):
                for i in ins: walk(i)
            elif isinstance(ins, dict):
                if ins.get('@type') == 'HowToSection': steps.append('— ' + _txt(ins.get('name', '')) + ' —'); walk(ins.get('itemListElement', []))
                else: steps.append(_txt(ins.get('text') or ins.get('name') or ''))
        walk(found.get('recipeInstructions', []))
        tags = []
        for k in ('recipeCategory', 'recipeCuisine', 'keywords'):
            v = found.get(k)
            if isinstance(v, str): v = v.split(',')
            for t in (v or [])[:6]:
                t = _txt(t).lower()
                if t and t not in tags and len(t) < 30: tags.append(t)
        img = found.get('image'); photo = ''
        if isinstance(img, list): img = img[0] if img else None
        if isinstance(img, dict): img = img.get('url')
        if isinstance(img, str) and img.startswith('http'):
            try:
                ir = await c.get(img)
                if ir.status_code == 200 and (ir.headers.get('content-type') or '').startswith('image'):
                    ext = '.png' if 'png' in ir.headers['content-type'] else '.webp' if 'webp' in ir.headers['content-type'] else '.jpg'
                    photo = _save_photo(ir.content, ext)
            except Exception: pass
        y = found.get('recipeYield'); y = y[0] if isinstance(y, list) and y else y
        rec = {'title': _txt(found.get('name', 'Imported recipe')), 'servings': _txt(y or ''), 'prep_min': _dur(found.get('prepTime')),
               'cook_min': _dur(found.get('cookTime')) or _dur(found.get('totalTime')), 'tags': tags[:8],
               'ingredients': [_txt(i) for i in found.get('recipeIngredient', []) if _txt(i)], 'steps': [s for s in steps if s],
               'notes': '', 'source_url': url, 'photo': photo}
        return rec

# ---------------- meals ----------------
SLOTS = ['breakfast', 'lunch', 'dinner', 'snack']

def _clean_meal_slots(v, strict=False):
    if not isinstance(v, list):
        if strict: raise HTTPException(400, 'meal_slots must be a list')
        return list(SLOTS)
    bad = [x for x in v if x not in SLOTS]
    if bad and strict: raise HTTPException(400, f'Unknown meal slot: {bad[0]}')
    out = [s for s in SLOTS if s in v]
    if not out:
        if strict: raise HTTPException(400, 'At least one meal slot must stay enabled')
        return list(SLOTS)
    return out

@app.get('/api/meals/slots')
def get_meal_slots():
    return {'slots': _clean_meal_slots(db.get_setting('meal_slots'), strict=False), 'all': SLOTS}

@app.put('/api/meals/slots')
async def put_meal_slots(req: Request):
    b = await req.json()
    slots = _clean_meal_slots(b.get('slots') if isinstance(b, dict) else b, strict=True)
    db.set_setting('meal_slots', slots)
    return {'ok': True, 'slots': slots}

@app.get('/api/meals')
def meals(start: str, days: int = 7):
    s = dt.date.fromisoformat(start); e = s + dt.timedelta(days=days)
    rows = db.q(
        'SELECT m.*, r.title AS recipe_title, r.photo AS recipe_photo FROM meal_plan m LEFT JOIN recipes r ON r.id=m.recipe_id WHERE date>=? AND date<? ORDER BY date, slot, (m.member_id IS NOT NULL), m.member_id, m.id',
        (s.isoformat(), e.isoformat()),
    )
    return rows

@app.put('/api/meals')
async def set_meal(req: Request):
    b = await req.json()
    if b.get('slot') not in SLOTS: raise HTTPException(400, 'bad slot')
    raw_mid = b.get('member_id')
    if raw_mid in (None, ''):
        mid = None
    else:
        try: mid = int(raw_mid)
        except (TypeError, ValueError): raise HTTPException(400, 'bad member_id')
        if not db.q1('SELECT id FROM members WHERE id=?', (mid,)): raise HTTPException(400, 'unknown member_id')
    txt = str(b.get('text') or '').strip()
    rid = b.get('recipe_id')
    if not rid and not txt:
        if mid is None: db.x('DELETE FROM meal_plan WHERE date=? AND slot=? AND member_id IS NULL', (b['date'], b['slot']))
        else: db.x('DELETE FROM meal_plan WHERE date=? AND slot=? AND member_id=?', (b['date'], b['slot'], mid))
    else:
        ex = db.q1('SELECT id FROM meal_plan WHERE date=? AND slot=? AND member_id IS NULL', (b['date'], b['slot'])) if mid is None else db.q1('SELECT id FROM meal_plan WHERE date=? AND slot=? AND member_id=?', (b['date'], b['slot'], mid))
        if ex: db.x('UPDATE meal_plan SET recipe_id=?, text=? WHERE id=?', (rid, txt, ex['id']))
        else: db.x('INSERT INTO meal_plan(date,slot,member_id,recipe_id,text) VALUES(?,?,?,?,?)', (b['date'], b['slot'], mid, rid, txt))
    return {'ok': True}

@app.get('/api/prep')
def prep(week: str):
    return {'tasks': db.q('SELECT * FROM prep_tasks WHERE week_start=? ORDER BY done, sort, id', (week,)),
            'notes': (db.q1('SELECT text FROM prep_notes WHERE week_start=?', (week,)) or {}).get('text', '')}

@app.post('/api/prep')
async def add_prep(req: Request):
    b = await req.json()
    return {'id': db.x('INSERT INTO prep_tasks(week_start,text,member_id) VALUES(?,?,?)', (b['week'], b['text'], b.get('member_id')))}

@app.put('/api/prep/{pid}')
async def upd_prep(pid: int, req: Request):
    b = await req.json()
    db.x('UPDATE prep_tasks SET text=COALESCE(?,text), done=COALESCE(?,done), member_id=? WHERE id=?', (b.get('text'), b.get('done'), b.get('member_id'), pid))
    return {'ok': True}

@app.delete('/api/prep/{pid}')
def del_prep(pid: int):
    db.x('DELETE FROM prep_tasks WHERE id=?', (pid,)); return {'ok': True}

@app.put('/api/prep-notes')
async def prep_notes(req: Request):
    b = await req.json()
    db.x('INSERT INTO prep_notes(week_start,text) VALUES(?,?) ON CONFLICT(week_start) DO UPDATE SET text=excluded.text', (b['week'], b.get('text', '')))
    return {'ok': True}

# ---------------- grocery ----------------
@app.get('/api/grocery')
def grocery():
    return db.q('SELECT * FROM grocery ORDER BY done, id DESC')

@app.post('/api/grocery')
async def add_grocery(req: Request):
    b = await req.json()
    return {'id': db.x('INSERT INTO grocery(text,source,recipe) VALUES(?,?,?)', (b['text'], b.get('source', 'manual'), b.get('recipe', '')))}

@app.put('/api/grocery/{gid}')
async def upd_grocery(gid: int, req: Request):
    b = await req.json(); db.x('UPDATE grocery SET done=? WHERE id=?', (1 if b.get('done') else 0, gid)); return {'ok': True}

@app.delete('/api/grocery/{gid}')
def del_grocery(gid: int):
    db.x('DELETE FROM grocery WHERE id=?', (gid,)); return {'ok': True}

@app.post('/api/grocery/clear-done')
def clear_grocery():
    db.x('DELETE FROM grocery WHERE done=1'); return {'ok': True}

@app.post('/api/grocery/from-plan')
async def grocery_from_plan(req: Request):
    b = await req.json(); s = dt.date.fromisoformat(b['start']); e = s + dt.timedelta(days=int(b.get('days', 7)))
    have = {r['text'].lower() for r in db.q('SELECT text FROM grocery WHERE done=0')}
    added = 0
    active = _clean_meal_slots(db.get_setting('meal_slots'), strict=False)
    ph = ','.join('?' * len(active))
    rids = [r['recipe_id'] for r in db.q(f'SELECT recipe_id FROM meal_plan WHERE recipe_id IS NOT NULL AND date>=? AND date<? AND slot IN ({ph})', (s.isoformat(), e.isoformat(), *active))]
    for rid in dict.fromkeys(rids):
        r = recipe(rid)
        for ing in r['ingredients']:
            if ing.lower() not in have:
                db.x('INSERT INTO grocery(text,source,recipe) VALUES(?,?,?)', (ing, 'plan', r['title'])); have.add(ing.lower()); added += 1
    return {'added': added, 'recipes': len(set(rids))}

# ---------------- cameras ----------------
def _cam_logins(lst):
    """Pull the transient `login` objects out of a cameras PUT ({user, password} or {clear: true}); they never reach the settings row."""
    out = {}
    if isinstance(lst, list):
        for c in lst:
            if isinstance(c, dict):
                lg = c.pop('login', None); c.pop('has_credentials', None)
                if isinstance(lg, dict) and isinstance(c.get('id'), str): out[c['id']] = lg
    return out

def _save_cam_logins(cams, logins):
    """Store / keep / drop camera logins. A blank password keeps the saved one, unless the camera's host changed: then the old login
    is never sent to the new address and the password must be entered again."""
    old = {c['id']: c for c in camcfg.clean_list(db.get_setting('cameras'), strict=False)}
    ops = []   # validate everything first, then write
    for c in cams:
        key = 'camera:' + c['id']
        if c['type'] not in ('mjpeg', 'snapshot'): continue
        lg = logins.get(c['id']) or {}
        user = str(lg.get('user') or '')[:128]; pw = str(lg.get('password') or '')[:256]
        if lg.get('clear'): continue
        cur = secretbox.get(key)
        if pw: ops.append((key, {'user': user if 'user' in lg else (cur or {}).get('user', ''), 'password': pw})); continue
        if not cur: continue
        o = old.get(c['id'])
        if not o or o['type'] not in ('mjpeg', 'snapshot') or camcfg.host_of(o['url']) != camcfg.host_of(c['url']):
            raise HTTPException(400, f'Enter the password again for {c["name"]}: its address changed.')
        ops.append((key, {'user': user, 'password': cur['password']} if 'user' in lg and user != cur.get('user', '') else None))
    keep = {k for k, _ in ops}
    for k, v in ops:
        if v is not None: secretbox.put(k, v)
    for k in secretbox.names('camera:'):
        if k not in keep: secretbox.delete(k)

_test_gate = {'t': 0.0, 'busy': False}
def _rate_limit():
    """Camera / Frigate tests: one at a time, at most one every 2 seconds."""
    now = time.time()
    if _test_gate['busy'] or now - _test_gate['t'] < 2: raise HTTPException(429, 'One test at a time. Try again in a moment.')
    _test_gate['t'] = now

def _img_reply(data, ct, warn=None, kind=''):
    import base64
    w, h = camfetch.png_size(data) if ct == 'image/png' else camfetch.jpeg_size(data)
    if len(data) > 3_000_000: return {'ok': True, 'image': None, 'width': w, 'height': h, 'codec': ct.split('/')[-1].upper(), 'warning': warn, 'kind': kind, 'note': 'Picture is large; preview skipped.'}
    return {'ok': True, 'image': f'data:{ct};base64,' + base64.b64encode(data).decode(), 'width': w, 'height': h, 'codec': {'image/jpeg': 'JPEG', 'image/png': 'PNG'}.get(ct, ct.split('/')[-1].upper()), 'warning': warn, 'kind': kind}

@app.post('/api/cameras/test')
async def cam_test(req: Request, x_hub_pin: str = Header('')):
    """Grab one frame from an (unsaved) camera so Settings can show a preview, its size, or a plain-language error. PIN-gated, rate-limited.
    A saved login is only used for the same camera id on the same host; otherwise the password must be typed in the form."""
    pin_ok(x_hub_pin); _rate_limit()
    b = await req.json(); raw = b.get('camera') if isinstance(b, dict) else None
    if not isinstance(raw, dict): raise HTTPException(400, 'Bad camera')
    raw = dict(raw); raw.pop('login', None); raw.pop('has_credentials', None)
    if not raw.get('id'): raw['id'] = 'test'
    try: c = camcfg.clean_cam(raw, strict=True)
    except ValueError as e: return {'ok': False, 'error': str(e)}
    _test_gate['busy'] = True
    try:
        if c['type'] == 'frigate':
            if not frigate.configured(): return {'ok': False, 'error': 'Connect Frigate first (Settings → Cameras → Connect Frigate).'}
            try: r = await frigate.get(f'/api/{camcfg.frigate_name(c)}/latest.jpg', params={'h': 480})
            except Exception: return {'ok': False, 'error': 'Could not reach Frigate right now.'}
            if r.status_code in (403, 404): return {'ok': False, 'error': f'Frigate has no camera named {camcfg.frigate_name(c)} (or the viewer account can’t see it).'}
            if r.status_code != 200 or not r.headers.get('content-type', '').startswith('image/'): return {'ok': False, 'error': f'Frigate did not return a picture ({r.status_code}).'}
            return _img_reply(r.content, 'image/jpeg', None, 'frigate')
        if c['type'] == 'rtsp': return {'ok': False, 'error': 'Preview isn’t available for go2rtc streams yet. Save and check the Cameras tab.'}
        lg = b.get('login') if isinstance(b.get('login'), dict) else {}
        creds = None
        if lg.get('password'): creds = (str(lg.get('user') or ''), str(lg['password']))
        elif not lg.get('clear'):
            o = camcfg.find(camcfg.clean_list(db.get_setting('cameras'), strict=False), c['id'])
            sv = camfetch.creds_for(c['id'])
            if sv and o and o['type'] in ('mjpeg', 'snapshot') and camcfg.host_of(o['url']) == camcfg.host_of(c['url']): creds = (str(lg.get('user', sv[0]) if 'user' in lg else sv[0]), sv[1])
        try:
            if c['type'] == 'snapshot': data, ct, w = await camfetch.snapshot(c['url'], creds)
            else: data, ct, w = await camfetch.first_frame(c['url'], creds)
        except camfetch.CamError as e: return {'ok': False, 'error': str(e)}
        return _img_reply(data, ct, w, c['type'])
    finally: _test_gate['busy'] = False

@app.put('/api/frigate/config')
async def frigate_put(req: Request, x_hub_pin: str = Header('')):
    """Save the Frigate connection: address + user in the DB, password encrypted. Blank password keeps the saved one, unless the
    address changed (then it must be typed again). Fields set in the env file can't be changed here."""
    pin_ok(x_hub_pin); b = await req.json()
    if not isinstance(b, dict): raise HTTPException(400)
    st = frigate.status(); cur = frigate.saved()
    if all(st['env'].values()): raise HTTPException(400, 'The Frigate connection is set in the hub’s env file, so it can’t be changed here.')
    if b.get('clear'):
        db.set_setting('frigate', {}); secretbox.delete('frigate_password'); frigate.reset(); return frigate.status()
    url = str(b.get('url') or '').strip().rstrip('/')[:300]; user = str(b.get('user') or '').strip()[:128]; pw = str(b.get('password') or '')[:256]
    if url and not st['env']['url']:
        e, _ = camcfg.url_check(url)
        if e: raise HTTPException(400, e.replace('camera', 'Frigate'))
    new = {'url': cur.get('url', '') if st['env']['url'] else url, 'user': cur.get('user', '') if st['env']['user'] else user}
    if not st['env']['password']:
        if pw: secretbox.put('frigate_password', pw)
        elif secretbox.has('frigate_password') and camcfg.host_of(new['url']) != camcfg.host_of(cur.get('url', '')):
            raise HTTPException(400, 'Enter the Frigate password again: the address changed.')
    db.set_setting('frigate', new); frigate.reset()
    return frigate.status()

@app.post('/api/frigate/test')
async def frigate_test(req: Request, x_hub_pin: str = Header('')):
    """Try a Frigate login with the form values (blank = current). The saved password is only used with the current address."""
    pin_ok(x_hub_pin); _rate_limit()
    b = await req.json(); b = b if isinstance(b, dict) else {}
    cur = frigate.cfg()
    url = (str(b.get('url') or '').strip().rstrip('/') or cur['url']); user = str(b.get('user') or '').strip() or cur['user']; pw = str(b.get('password') or '')
    if not pw:
        if camcfg.host_of(url) != camcfg.host_of(cur['url']): return {'ok': False, 'error': 'Type the password to test a new address.'}
        pw = cur['password']
    if not (url and user and pw): return {'ok': False, 'error': 'Fill in the address, username and password.'}
    e, w = await camcfg.guard(url)
    if e: return {'ok': False, 'error': e.replace('camera', 'Frigate')}
    _test_gate['busy'] = True
    try:
        async with httpx.AsyncClient(verify=False, timeout=10, follow_redirects=False) as cl:
            try: tok = await frigate.login(url, user, pw, cl)
            except RuntimeError as x:
                return {'ok': False, 'error': 'Frigate refused that username or password.' if '(401)' in str(x) or '(400)' in str(x) else 'That address did not answer like Frigate (no login page).'}
            except httpx.HTTPError: return {'ok': False, 'error': 'Could not reach Frigate at that address.'}
            try:
                r = await cl.get(url + '/api/config', cookies={'frigate_token': tok}); j = r.json()
                n = len(j.get('cameras') or {})
            except Exception: return {'ok': False, 'error': 'Logged in, but could not read the Frigate camera list.'}
    finally: _test_gate['busy'] = False
    return {'ok': True, 'cameras': n, 'warning': w}

def _cam(cam):
    if not re.fullmatch(r'[A-Za-z0-9_\-]{1,64}', cam): raise HTTPException(400)
    c = camcfg.find(camcfg.clean_list(db.get_setting('cameras'), strict=False), cam)
    if not c or c['source'] == 'go2rtc': raise HTTPException(404, 'No such camera')
    return c

@app.get('/api/cameras/discover')
async def cam_discover():
    """Names only: Frigate cameras and go2rtc streams the hub's viewer account can see (never the stream URLs or credentials in Frigate's config)."""
    if not frigate.configured(): return {'ok': False, 'error': 'Frigate access is not configured on this hub.', 'cameras': [], 'streams': []}
    try:
        r = await frigate.get('/api/config'); r.raise_for_status(); j = r.json()
        cams = [{'name': k, 'enabled': (v or {}).get('enabled', True) is not False} for k, v in (j.get('cameras') or {}).items() if camcfg.CAM_RE.fullmatch(k)]
        st = [k for k in ((j.get('go2rtc') or {}).get('streams') or {}) if camcfg.STREAM_RE.fullmatch(k)]
    except Exception:
        return {'ok': False, 'error': 'Could not reach Frigate right now.', 'cameras': [], 'streams': []}
    return {'ok': True, 'cameras': cams, 'streams': st}

@app.get('/api/cameras/{cam}/latest.jpg')
async def cam_latest(cam: str, h: int = 540):
    c = _cam(cam)
    if c['source'] == 'url':
        try: data, ct, _ = await camfetch.snapshot(c['url'], camfetch.creds_for(c['id']))
        except camfetch.CamError: raise HTTPException(502, 'Camera did not return an image')
        return Response(data, media_type=ct, headers={'Cache-Control': 'no-store'})
    r = await frigate.get(f'/api/{camcfg.frigate_name(c)}/latest.jpg', params={'h': max(120, min(h, 1440))})
    return Response(r.content, status_code=r.status_code, media_type=r.headers.get('content-type', 'image/jpeg'), headers={'Cache-Control': 'no-store'})

@app.get('/api/cameras/{cam}/mjpeg')
async def cam_mjpeg(cam: str, h: int = 480, fps: int = 4):
    from fastapi.responses import StreamingResponse
    c = _cam(cam)
    if c['source'] == 'url':
        try: r, _ = await camfetch.open_url(c['url'], camfetch.creds_for(c['id']))
        except camfetch.CamError: raise HTTPException(502, 'Camera not reachable')
    else:
        r = await frigate.mjpeg(camcfg.frigate_name(c), max(120, min(h, 1080)), max(1, min(fps, 10)))
    if r.status_code != 200:
        await r.aclose(); raise HTTPException(502, f'Camera returned {r.status_code}')
    async def body():
        try:
            async for chunk in r.aiter_raw():
                yield chunk
        finally:
            await r.aclose()
    return StreamingResponse(body(), media_type=r.headers.get('content-type', 'multipart/x-mixed-replace;boundary=frame'), headers={'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no'})

@app.websocket('/api/cameras/ws')
async def cam_ws(ws: WebSocket, src: str):
    cams = camcfg.clean_list(db.get_setting('cameras'), strict=False); allowed = camcfg.streams(cams)
    await ws.accept()
    if src not in allowed or not camcfg.STREAM_RE.fullmatch(src):
        await ws.close(code=4004); return
    # RTSP-type streams use the bundled go2rtc when one is configured; Frigate streams (and every stream on older installs) use Frigate's
    g2 = config.GO2RTC_URL if config.GO2RTC_URL and any(c['type'] == 'rtsp' and src in (c.get('stream'), c.get('sub')) for c in cams) else ''
    try: await frigate.ws_relay(ws, src, g2)
    except Exception: pass
    try: await ws.close()
    except Exception: pass

app.include_router(plex.router)
app.include_router(spotify.router)
app.include_router(jellyfin.router)
app.include_router(ha.router)
app.include_router(setup.router)

# ---------------- static ----------------
app.mount('/photos', StaticFiles(directory=PHOTOS), name='photos')

@app.get('/setup')
def setup_page():
    if not setup.needed(): return RedirectResponse('/', status_code=302)
    return FileResponse(os.path.join(STATIC, 'index.html'), headers={'Cache-Control': 'no-cache'})

@app.get('/')
def index():
    return FileResponse(os.path.join(STATIC, 'index.html'), headers={'Cache-Control': 'no-cache'})

app.mount('/', StaticFiles(directory=STATIC), name='static')
