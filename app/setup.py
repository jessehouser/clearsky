"""First-run setup wizard API (v=63). Only a database that has never been set up runs it: migration 2 marks every existing
install complete, and every write here refuses once 'setup_complete' is true. Until a PIN exists, writes need the one-time
setup token printed in the server log (and kept in <data dir>/setup-token, 0600); after the wizard sets a PIN, the PIN works too.
Progress is saved per step in 'setup_progress' so a reload resumes where it stopped."""
import hmac, logging, os, re, secrets
import httpx
from fastapi import APIRouter, HTTPException, Request, Header
from . import config, db, tabs, pin

log = logging.getLogger('hub.setup')
router = APIRouter(prefix='/api/setup')
TOKEN_FILE = os.path.join(os.path.dirname(config.DB_FILE) or '.', 'setup-token')
_token = ''
STEPS = ['welcome', 'household', 'time', 'weather', 'members', 'pin', 'network', 'screens', 'integrations', 'finish']
COLOR_RE = re.compile(r'#[0-9a-fA-F]{6}')

def needed():
    return not db.get_setting('setup_complete')

def start():
    """Called at startup: make a fresh token only while setup is still needed."""
    global _token
    if not needed():
        try: os.remove(TOKEN_FILE)
        except OSError: pass
        return
    _token = secrets.token_urlsafe(9)
    try:
        fd = os.open(TOKEN_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, 'w') as f: f.write(_token + '\n')
    except OSError: pass
    msg = f'{config.APP_NAME} first-run setup: open http://<this-host>:<port>/setup and enter setup token {_token}'
    print(msg, flush=True)

def _auth(token, p):
    if not needed(): raise HTTPException(409, 'Setup is already complete')
    if _token and token and hmac.compare_digest(token.strip(), _token): return
    if pin.is_set() and p and pin.verify(p): return
    raise HTTPException(403, 'Setup token required (see the server log or the setup-token file)')

def _progress():
    v = db.get_setting('setup_progress'); return v if isinstance(v, dict) else {}

def _save_step(step):
    pr = _progress(); done = set(pr.get('done') or []); done.add(step)
    db.set_setting('setup_progress', {'step': step, 'done': sorted(done, key=STEPS.index)})

@router.get('/status')
def status(req: Request):
    w = db.get_setting('weather') or {}
    return {'needed': needed(), 'steps': STEPS, 'progress': _progress(), 'pin_set': pin.is_set(),
            'values': {'household_name': db.get_setting('household_name') or '', 'timezone': config.TZ_NAME, 'timezone_locked': config._SRC.get('timezone') == 'env',
                       'clock24': bool(db.get_setting('clock24')), 'week_start': db.get_setting('week_start') or 0,
                       'weather': {'name': w.get('name', ''), 'lat': w.get('lat'), 'lon': w.get('lon'), 'units': w.get('units', 'fahrenheit')},
                       'netguard': config.NETGUARD, 'netguard_locked': config._SRC.get('netguard') == 'env', 'client_ip': pin.CLIENT.get(),
                       'tabs': tabs.state(db), 'presets': tabs.PRESETS, 'registry': tabs.REGISTRY}}

@router.post('/token')
async def check_token(req: Request):
    b = await req.json()
    if not needed(): return {'ok': False, 'complete': True}
    t = str(b.get('token') or '')
    return {'ok': bool(_token and t and hmac.compare_digest(t.strip(), _token))}

@router.get('/geocode')
async def geocode(q: str = ''):
    q = q.strip()[:80]
    if len(q) < 2: return {'results': []}
    try:
        async with httpx.AsyncClient(timeout=8, headers={'User-Agent': config.USER_AGENT}) as c:
            r = await c.get('https://geocoding-api.open-meteo.com/v1/search', params={'name': q, 'count': 6, 'language': 'en', 'format': 'json'})
        out = []
        for x in (r.json().get('results') or [])[:6]:
            label = ', '.join(p for p in (x.get('name'), x.get('admin1'), x.get('country_code')) if p)
            out.append({'name': label, 'lat': round(float(x['latitude']), 4), 'lon': round(float(x['longitude']), 4), 'timezone': x.get('timezone', '')})
        return {'results': out}
    except Exception:
        raise HTTPException(502, 'Location search is unavailable right now. Enter latitude and longitude instead.')

@router.put('/step/{step}')
async def save_step(step: str, req: Request, x_setup_token: str = Header(''), x_hub_pin: str = Header('')):
    _auth(x_setup_token, x_hub_pin)
    if step not in STEPS: raise HTTPException(404, 'Unknown step')
    b = await req.json() if (await req.body()) else {}
    if step == 'household':
        name = str(b.get('household_name') or '').strip()[:60]
        db.set_setting('household_name', name)
    elif step == 'time':
        tz = str(b.get('timezone') or '').strip()
        if tz and config._SRC.get('timezone') != 'env':
            if not config.set_timezone(tz): raise HTTPException(400, 'Unknown timezone')
            db.set_setting('timezone', tz)
        db.set_setting('clock24', bool(b.get('clock24')))
        ws = b.get('week_start', 0); db.set_setting('week_start', 1 if ws in (1, '1') else 0)
        units = 'celsius' if b.get('units') == 'celsius' else 'fahrenheit'
        w = db.get_setting('weather') or {}; w['units'] = units; db.set_setting('weather', w)
    elif step == 'weather':
        w = db.get_setting('weather') or {}
        if b.get('lat') in (None, '') and b.get('lon') in (None, ''):
            w.update({'name': '', 'lat': None, 'lon': None})
        else:
            try: lat, lon = float(b['lat']), float(b['lon'])
            except (KeyError, TypeError, ValueError): raise HTTPException(400, 'Latitude and longitude must be numbers')
            if not (-90 <= lat <= 90 and -180 <= lon <= 180): raise HTTPException(400, 'Latitude or longitude is out of range')
            w.update({'name': str(b.get('name') or '').strip()[:80], 'lat': lat, 'lon': lon})
        db.set_setting('weather', w)
    elif step == 'pin':
        p = str(b.get('pin') or '').strip()
        if p:
            if not re.fullmatch(r'\d{4,8}', p): raise HTTPException(400, 'Use 4 to 8 digits')
            pin.set_pin(p)
    elif step == 'network':
        mode = 'off' if b.get('mode') == 'off' else 'lan'
        if config._SRC.get('netguard') != 'env':
            db.set_setting('netguard_mode', mode); config.NETGUARD = mode
    elif step == 'screens':
        try: t = tabs.clean(b.get('tabs'), strict=True)
        except ValueError as e: raise HTTPException(400, str(e))
        db.set_setting('tabs', t)
    elif step == 'finish':
        db.set_setting('setup_complete', True); db.set_setting('setup_progress', {'step': 'finish', 'done': STEPS})
        try: os.remove(TOKEN_FILE)
        except OSError: pass
        return {'ok': True, 'complete': True}
    _save_step(step)
    return {'ok': True}

@router.post('/members')
async def add_member(req: Request, x_setup_token: str = Header(''), x_hub_pin: str = Header('')):
    _auth(x_setup_token, x_hub_pin); b = await req.json()
    name = str(b.get('name') or '').strip()[:40]
    if not name: raise HTTPException(400, 'Enter a name')
    color = b.get('color') if COLOR_RE.fullmatch(str(b.get('color') or '')) else '#9aa4ff'
    emoji = str(b.get('emoji') or '')[:8]
    n = (db.q1('SELECT COUNT(*) n FROM members') or {}).get('n', 0)
    i = db.x('INSERT INTO members(name,color,emoji,sort) VALUES(?,?,?,?)', (name, color, emoji, n))
    return db.q1('SELECT * FROM members WHERE id=?', (i,))

@router.delete('/members/{mid}')
def del_member(mid: int, x_setup_token: str = Header(''), x_hub_pin: str = Header('')):
    _auth(x_setup_token, x_hub_pin)
    db.x('DELETE FROM members WHERE id=?', (mid,)); return {'ok': True}
