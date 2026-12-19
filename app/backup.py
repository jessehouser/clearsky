"""Backup & restore (v=37): automatic DB snapshots, site-wide JSON export/import (Replace mode only).
Secrets are never exported and never touched by import: tokens, client secrets, Google SA key, the env file, PIN."""
import base64, datetime as dt, json, os, re, sqlite3, glob
from fastapi import APIRouter, HTTPException, Request, Header
from fastapi.responses import Response
from . import config, db, camcfg, secretbox, tabs, calconn
from . import pin as pinmod

router = APIRouter(prefix='/api/backup')
BACKUP_DIR = config.data_path('HUB_BACKUP_DIR', 'backups')
IMG_DIR = config.data_path('HUB_REWARDS_DIR', 'rewards')
PHOTOS = config.data_path('HUB_PHOTOS', 'photos')
VERSION = 1
FORMATS = ('clearsky-export', 'householdhub-export')   # both import; pre-rename (hub.db) installs keep writing the old id
FORMAT = FORMATS[1] if config.LEGACY_LAYOUT else FORMATS[0]
SNAP_GLOBS = ('hub-*.db', 'clearsky-premigrate-*.db')   # hub-* covers manual/before-import and pre-rename hub-premigrate snapshots

def _snaps():
    """All snapshot files, oldest first (by mtime; the prefixes differ so names don't sort by age)."""
    ps = {p for g in SNAP_GLOBS for p in glob.glob(os.path.join(BACKUP_DIR, g))}
    return sorted(ps, key=lambda p: (os.path.getmtime(p), p))
KEEP = 30
MAX_BYTES = 40 * 1024 * 1024

# tables: name -> (section, columns come from PRAGMA). Order = insert order.
CORE = ['members', 'events', 'chores', 'chore_assignees', 'recipes', 'meal_plan', 'prep_tasks', 'prep_notes', 'grocery', 'reward_categories', 'rewards', 'spotify_playlist_prefs']
HISTORY = ['chore_log', 'chore_log_share', 'reward_weeks', 'reward_claims']
# settings that are never exported / never imported (secrets, runtime state, device-specific)
EXCLUDED_KEYS = {'google': 'Google client secret, refresh token, service-account key (kept on the hub)', 'google_pkce': 'temporary OAuth state',
                 'plex': 'Plex token and account', 'jellyfin': 'Jellyfin sign-in (token stays in the hub’s encrypted store)', 'homeassistant': 'Home Assistant address and token (token stays in the hub’s encrypted store)', 'spotify': 'Spotify tokens, client id/secret, accounts', 'spotify_pkce': 'temporary OAuth state',
                 'netguard': 'network guard runtime state', 'pin': 'Settings PIN',
                 'frigate': 'Frigate connection (password stays in the hub’s encrypted store)'}
SECRETISH = re.compile(r'secret|token|passw|api_?key|pin$|credential|pkce', re.I)
# non-secret preferences carried from otherwise-excluded service settings; merged into the hub's existing object on import
SAFE_SUB = {'google': ['calendars', 'default_calendar', 'home', 'redirect_uri', 'sa_calendar_id'], 'plex': ['server_name', 'url', 'libraries'], 'jellyfin': ['url', 'server_name', 'libraries'], 'homeassistant': ['url', 'entity'], 'spotify': ['preferred_device', 'playlist_sort'], 'frigate': ['url', 'user']}
HISTORY_ONLY_KEYS = {'rewards_state'}
NOTE_EXCLUDED = ['Spotify access/refresh tokens, client id and client secret, connected accounts', 'Google OAuth client secret and refresh token, Google service-account key (/etc/clearsky/google-sa.json)',
                 'Plex token and account', 'Jellyfin sign-in', 'Home Assistant token', 'Calendar links, usernames and passwords (kept in the hub’s encrypted store)', 'Settings PIN', 'anything in /etc/clearsky/hub.env', 'temporary OAuth/PKCE state and network-guard runtime state', 'uploaded recipe photos and reward images unless "Include images" is checked']

def _need(c, msg, code=400):
    if not c: raise HTTPException(code, msg)

def _pin(pin):
    pinmod.require(pin)

def snapshot(reason):
    """Consistent copy of the database into BACKUP_DIR using the SQLite backup API. Returns the path."""
    os.makedirs(BACKUP_DIR, exist_ok=True)
    path = os.path.join(BACKUP_DIR, f'hub-{reason}-{dt.datetime.now().strftime("%Y%m%d-%H%M%S")}.db')
    n = 1
    while os.path.exists(path): path = path[:-3] + f'-{n}.db'; n += 1
    dst = sqlite3.connect(path)
    try:
        with db._lock: db.conn.backup(dst)
        _need(dst.execute('PRAGMA integrity_check').fetchone()[0] == 'ok', 'Backup snapshot failed its integrity check', 500)
    finally: dst.close()
    for old in _snaps()[:-KEEP]:
        try: os.remove(old)
        except OSError: pass
    return path

def _cols(t): return [r['name'] for r in db.q(f'PRAGMA table_info({t})')]

def _safe_settings(history):
    out = {}; keys = {r['key'] for r in db.q('SELECT key FROM settings')} | set(db.DEFAULT_SETTINGS)
    for k in sorted(keys):
        if k in EXCLUDED_KEYS or SECRETISH.search(k): continue
        if k in HISTORY_ONLY_KEYS and not history: continue
        out[k] = db.get_setting(k)
    prefs = {}
    for k, subs in SAFE_SUB.items():
        v = db.get_setting(k) or {}
        prefs[k] = {s: v[s] for s in subs if s in v}
    return out, prefs

def _file_b64(path):
    try:
        with open(path, 'rb') as f: return base64.b64encode(f.read()).decode()
    except OSError: return None

def build_export(history=False, images=True):
    tables = {t: db.q(f'SELECT * FROM {t}') for t in CORE}
    if history: tables.update({t: db.q(f'SELECT * FROM {t}') for t in HISTORY})
    settings, prefs = _safe_settings(history)
    files = {}
    if images:
        for r in tables['rewards']:
            if r.get('image') and re.fullmatch(r'[A-Za-z0-9._-]+', r['image']):
                b = _file_b64(os.path.join(IMG_DIR, r['image']))
                if b: files['rewards/' + r['image']] = b
        for r in tables['recipes']:
            ph = (r.get('photo') or '')
            if ph.startswith('/photos/') and re.fullmatch(r'[A-Za-z0-9._-]+', ph[8:]):
                b = _file_b64(os.path.join(PHOTOS, ph[8:]))
                if b: files['photos/' + ph[8:]] = b
    return {'format': FORMAT, 'version': VERSION, 'exported_at': dt.datetime.now().astimezone().isoformat(timespec='seconds'),
            'includes': {'history': bool(history), 'images': bool(images)},
            'excluded': NOTE_EXCLUDED, 'excluded_settings_keys': sorted(EXCLUDED_KEYS),
            'settings': settings, 'service_prefs': prefs, 'tables': tables, 'files': files}

@router.get('/export')
def export(history: int = 0, images: int = 1):
    data = build_export(bool(history), bool(images))
    name = f'{FORMAT}-{dt.datetime.now().strftime("%Y%m%d-%H%M")}{"-history" if history else ""}.json'
    return Response(json.dumps(data, ensure_ascii=False, indent=1), media_type='application/json', headers={'Content-Disposition': f'attachment; filename="{name}"'})

def validate(data):
    """Returns (summary dict, errors list). Never touches the DB."""
    errs = []; warns = []
    if not isinstance(data, dict) or data.get('format') not in FORMATS: return None, ['This is not a hub export file.']
    v = data.get('version')
    if not isinstance(v, int) or v < 1: return None, ['The export file has no valid version.']
    if v > VERSION: return None, [f'This file is version {v}; this hub only understands up to version {VERSION}. Update the hub first.']
    tables = data.get('tables'); settings = data.get('settings')
    if not isinstance(tables, dict) or not isinstance(settings, dict): return None, ['The file is missing its settings or tables.']
    counts = {}; known = set(CORE + HISTORY)
    for t, rows in tables.items():
        if t not in known: warns.append(f'Ignoring unknown table "{t}".'); continue
        if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows): errs.append(f'Table "{t}" is malformed.'); continue
        have = set(_cols(t)); bad = {k for r in rows for k in r} - have
        if bad: warns.append(f'{t}: ignoring unknown columns {sorted(bad)}.')
        counts[t] = len(rows)
    for k in settings:
        if not isinstance(k, str) or not re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', k): errs.append(f'Bad setting key {k!r}.')
    # simple integrity: assignees/claims must point at rows in the file when both present
    ok_list = lambda t: isinstance(tables.get(t), list) and all(isinstance(r, dict) for r in tables[t])
    mids = {r.get('id') for r in tables['members']} if ok_list('members') else None
    if mids is not None and ok_list('chore_assignees'):
        for r in tables['chore_assignees']:
            if r.get('member_id') not in mids: errs.append('A chore is assigned to a member that is not in the file.'); break
    hist = any(t in tables for t in HISTORY)
    files = data.get('files') or {}
    if not isinstance(files, dict): errs.append('Image section is malformed.')
    skipped = sorted(k for k in settings if k in EXCLUDED_KEYS or SECRETISH.search(k))
    summary = {'version': v, 'exported_at': data.get('exported_at'), 'counts': counts, 'settings_keys': len([k for k in settings if k not in skipped]),
               'has_history': hist, 'images': len(files) if isinstance(files, dict) else 0, 'warnings': warns, 'ignored_secret_keys': skipped,
               'replaces': sorted(counts), 'keeps': sorted((set(CORE + HISTORY) - set(counts))),
               'note': 'Replace mode: tables in the file are emptied and rewritten. Secrets, accounts, tokens and the PIN on this hub are never changed.' + ('' if hist else ' This file has no history, so chore logs and reward weeks/claims on this hub are kept as they are.')}
    return summary, errs

def _wipe_and_load(data):
    tables = data['tables']
    _old_cams = {c['id']: c for c in camcfg.clean_list(db.get_setting('cameras'), strict=False)}
    _old_conns = {c['id']: c for c in calconn.all_()}
    _legacy_feeds = None
    for t in reversed(CORE + HISTORY):
        if t in tables: db.conn.execute(f'DELETE FROM {t}')
    for t in CORE + HISTORY:
        if t not in tables: continue
        cols = set(_cols(t))
        for r in tables[t]:
            r = {k: v for k, v in r.items() if k in cols}
            if not r: continue
            db.conn.execute(f'INSERT INTO {t}({",".join(r)}) VALUES({",".join("?" * len(r))})', tuple(r.values()))
    # settings: only non-secret keys; secret-bearing services get just their safe prefs merged in
    for k, v in data['settings'].items():
        if k in EXCLUDED_KEYS or SECRETISH.search(k): continue
        if k == 'rewards_state':
            if not any(t in tables for t in HISTORY): continue
            v = dict(v) if isinstance(v, dict) else {}; v['open_start'] = dt.datetime.now().astimezone().isoformat(timespec='seconds'); v.pop('floor', None); v.pop('changed_at', None)
        if k == 'cameras':
            try: v = camcfg.clean_list(v, strict=False)
            except ValueError: continue
        if k == 'camera_layout': v = camcfg.clean_layout(v)
        if k == 'tabs': v = tabs.clean(v)
        if k == 'ui_theme_auto': v = bool(v)
        if k in ('ui_theme', 'ui_theme_day', 'ui_theme_night'):
            from . import main as _main
            if v not in _main.UI_THEMES: v = 'flat-light' if k == 'ui_theme_day' else ('flat' if k == 'ui_theme_night' else 'glass')
        if k == 'meal_slots':
            sl = ['breakfast', 'lunch', 'dinner', 'snack']
            v = [s for s in sl if isinstance(v, list) and s in v] or sl
        if k == 'ical_feeds': _legacy_feeds = v; continue   # pre-v=57 backup: becomes ICS connections below
        if k == 'cal_connections': v = [x for x in (calconn.clean_one(c, strict=False) for c in (v if isinstance(v, list) else [])) if x]
        db.set_setting(k, v)
    for k, prefs in (data.get('service_prefs') or {}).items():
        if k not in SAFE_SUB or not isinstance(prefs, dict): continue
        cur = db.get_setting(k) or {}
        if k == 'frigate' and 'url' in prefs and camcfg.host_of(str(prefs.get('url') or '')) != camcfg.host_of(str(cur.get('url') or '')):
            secretbox.delete('frigate_password')  # a saved password never follows an imported address
        for s in SAFE_SUB[k]:
            if s in prefs: cur[s] = prefs[s]
        db.set_setting(k, cur)
    # camera logins stay only for cameras that still exist with the same host
    cams = {c['id']: c for c in camcfg.clean_list(db.get_setting('cameras'), strict=False)}
    for key in secretbox.names('camera:'):
        c, o = cams.get(key[7:]), _old_cams.get(key[7:])
        if not c or not o or c['type'] not in ('mjpeg', 'snapshot') or camcfg.host_of(c['url']) != camcfg.host_of(o['url']): secretbox.delete(key)
    # calendar logins/links stay only for connections that still exist with the same provider and server
    conns = {c['id']: c for c in calconn.all_()}
    for key in secretbox.names('calconn:'):
        c, o = conns.get(key[8:]), _old_conns.get(key[8:])
        if not c or not o or c['provider'] != o['provider'] or c.get('server', '') != o.get('server', '') or c.get('host', '') != o.get('host', ''): secretbox.delete(key)
    if _legacy_feeds: calconn.from_ical_feeds(_legacy_feeds)

def _restore_files(data):
    n = 0
    for key, b in (data.get('files') or {}).items():
        m = re.fullmatch(r'(rewards|photos)/([A-Za-z0-9._-]{1,120})', str(key))
        if not m or not isinstance(b, str): continue
        d = IMG_DIR if m.group(1) == 'rewards' else PHOTOS
        os.makedirs(d, exist_ok=True); p = os.path.join(d, m.group(2))
        if os.path.exists(p): continue
        try: raw = base64.b64decode(b, validate=True)
        except Exception: continue
        if len(raw) > 8 * 1024 * 1024: continue
        with open(p, 'wb') as f: f.write(raw)
        n += 1
    return n

@router.post('/preview')
async def preview(req: Request, x_hub_pin: str = Header('')):
    _pin(x_hub_pin)
    try: data = await req.json()
    except Exception: raise HTTPException(400, 'That file is not valid JSON.')
    s, errs = validate(data)
    return {'ok': not errs, 'errors': errs, 'summary': s}

@router.post('/import')
async def import_(req: Request, x_hub_pin: str = Header('')):
    _pin(x_hub_pin)
    try: b = await req.json()
    except Exception: raise HTTPException(400, 'Bad request body.')
    _need(b.get('confirm') is True, 'Confirmation required')
    _need(b.get('mode', 'replace') == 'replace', 'Only Replace mode is supported')
    data = b.get('data'); s, errs = validate(data)
    _need(not errs, ' '.join(errs))
    snap = snapshot('before-import')
    with db._lock:
        db.conn.execute('BEGIN IMMEDIATE')
        try:
            _wipe_and_load(data)
            db.conn.execute('COMMIT')
        except Exception as e:
            db.conn.execute('ROLLBACK')
            raise HTTPException(400, f'Import failed and nothing was changed ({type(e).__name__}: {e}). A backup was saved at {snap}.')
    imgs = _restore_files(data)
    try:
        from . import rewards, calsrc
        rewards.init(); calsrc.invalidate()
    except Exception: pass
    return {'ok': True, 'backup': snap, 'summary': s, 'images_restored': imgs}

@router.get('/snapshots')
def snapshots():
    out = []
    for p in _snaps()[::-1][:10]:
        out.append({'name': os.path.basename(p), 'bytes': os.path.getsize(p)})
    return {'dir': BACKUP_DIR, 'snapshots': out}
