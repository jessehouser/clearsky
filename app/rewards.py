"""Weekly rewards (v=35). Points are always computed from chore_log_share credits; closed weeks are frozen snapshots.
Weeks are contiguous windows [open_start, close). The open week's close = next configured close instant (day+time, in the household timezone)
strictly after max(open_start, settings_changed_at, floor). Closing is idempotent (UNIQUE start_ts) and backfills missed weeks."""
import asyncio, json, os, re, threading, uuid, datetime as dt
from zoneinfo import ZoneInfo
from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from fastapi.responses import FileResponse
from . import config, db

TZ = config.TZ
IMG_DIR = config.data_path('HUB_REWARDS_DIR', 'rewards')
CLOCK_FILE = os.environ.get('HUB_FAKE_NOW_FILE')  # tests only: file holding an ISO time; unset in production
router = APIRouter(prefix='/api/rewards')
_lock = threading.RLock()
DEFAULT_CFG = {'enabled': True, 'close_day': 6, 'close_time': '17:00', 'tie_rule': 'all', 'min_points': 1,
               'announce_fanfare': True, 'reminder_banner': True, 'cooldown_enforce': True, 'allow_custom': True}
BOOLS = ('enabled', 'announce_fanfare', 'reminder_banner', 'cooldown_enforce', 'allow_custom')
TIE_RULES = ('all', 'most_done', 'none')
DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

SCHEMA = """
CREATE TABLE IF NOT EXISTS reward_categories(id INTEGER PRIMARY KEY, name TEXT NOT NULL, icon TEXT DEFAULT 'gift', color TEXT DEFAULT '#9aa4ff', sort INTEGER DEFAULT 0, archived INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS rewards(id INTEGER PRIMARY KEY, title TEXT NOT NULL, description TEXT DEFAULT '', category_id INTEGER, image TEXT DEFAULT '', eligible TEXT DEFAULT '[]', cooldown_weeks INTEGER DEFAULT 0, active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS reward_weeks(id INTEGER PRIMARY KEY, start_ts TEXT NOT NULL UNIQUE, end_ts TEXT NOT NULL, standings TEXT DEFAULT '[]', winners TEXT DEFAULT '[]', tie_rule TEXT, min_points REAL, closed_at TEXT, closed_by TEXT DEFAULT 'auto');
CREATE TABLE IF NOT EXISTS reward_claims(id INTEGER PRIMARY KEY, week_id INTEGER NOT NULL, member_id INTEGER NOT NULL, status TEXT DEFAULT 'entitled', reward_id INTEGER, title_snapshot TEXT DEFAULT '', category_snapshot TEXT DEFAULT '', custom INTEGER DEFAULT 0, picked_at TEXT, delivered_at TEXT, created_at TEXT, UNIQUE(week_id, member_id));
"""
SEED_CATS = [('Treats', 'cupcake', '#ff8fb1'), ('Activities', 'gamepad', '#7be0a6'), ('Privileges', 'crown', '#ffc857'), ('Screen Time', 'tv', '#5ec8ff'),
             ('Outings', 'tree', '#8fd36b'), ('Experiences', 'sparkles', '#c39bff'), ('Money / Allowance', 'coin', '#f2d36b'), ('Skip-a-Chore', 'skip', '#9aa4ff'), ('Custom', 'gift', '#e0e4ff')]
SEED_REWARDS = [('Choose dessert for the family', 'Pick what we have for dessert this week.', 'Treats'),
                ('Pick a treat at the store', 'One treat of your choice on the next grocery run.', 'Treats'),
                ('Pick the family game night game', '', 'Activities'), ('Pick the movie for movie night', '', 'Activities'),
                ('Choose the dinner menu', 'You decide one dinner this week.', 'Privileges'), ('Stay up 30 minutes late', 'One night, within reason.', 'Privileges'),
                ('+30 minutes of screen time', 'Use it any day this week.', 'Screen Time'), ('Pick a game to play together', 'Your pick of video or board game with a parent.', 'Screen Time'),
                ('Choose where we get ice cream', '', 'Outings'), ('Pick a park or playground trip', '', 'Outings'),
                ('One-on-one day with a parent', 'Just the two of you, you plan it.', 'Experiences'), ('$5 bonus', '', 'Money / Allowance'),
                ('Skip one chore', 'A pass for any single chore, once.', 'Skip-a-Chore')]
ICONS_OK = re.compile(r'^[\w\-]{1,24}$|^.{1,8}$')


SEED_PROMPTS = [('Pick the movie for movie night', 'Which movie?', 1), ('Choose dessert for the family', 'What dessert?', 0), ('Pick a treat at the store', 'Which treat?', 0),
                ('Pick the family game night game', 'Which game?', 0), ('Choose the dinner menu', 'What should we have?', 0), ('Pick a game to play together', 'Which game?', 0),
                ('Choose where we get ice cream', 'Where from?', 0), ('Pick a park or playground trip', 'Which park?', 0), ('One-on-one day with a parent', 'What would you like to do?', 0),
                ('Skip one chore', 'Which chore?', 0)]

def now():
    if CLOCK_FILE and os.path.exists(CLOCK_FILE):
        try:
            t = dt.datetime.fromisoformat(open(CLOCK_FILE).read().strip())
            return t if t.tzinfo else t.replace(tzinfo=TZ)
        except Exception: pass
    return dt.datetime.now(TZ)

def P(s):
    t = dt.datetime.fromisoformat(s); return t if t.tzinfo else t.replace(tzinfo=TZ)

def members():
    return db.q('SELECT * FROM members WHERE active=1 ORDER BY sort, id')

def cfg():
    c = dict(DEFAULT_CFG); v = db.get_setting('rewards_cfg')
    if isinstance(v, dict): c.update({k: v[k] for k in DEFAULT_CFG if k in v})
    return c

def state():
    v = db.get_setting('rewards_state'); return v if isinstance(v, dict) else {}

def save_state(st): db.set_setting('rewards_state', st)

def init():
    with _lock:
        db.conn.executescript(SCHEMA)
        for tbl, col, ddl in (('rewards', 'detail_prompt', "TEXT DEFAULT ''"), ('rewards', 'detail_required', 'INTEGER DEFAULT 0'), ('reward_claims', 'detail', "TEXT DEFAULT ''")):
            if col not in {r['name'] for r in db.q(f'PRAGMA table_info({tbl})')}: db.conn.execute(f'ALTER TABLE {tbl} ADD COLUMN {col} {ddl}'); db.conn.commit()
        os.makedirs(IMG_DIR, exist_ok=True)
        st = state()
        if not st.get('open_start'):
            st['open_start'] = now().isoformat(timespec='seconds'); st['launched'] = st['open_start']  # weeks before launch are never awarded
        if not st.get('seeded'):
            if not db.q1('SELECT id FROM reward_categories LIMIT 1'):
                ids = {}
                for i, (n, ic, col) in enumerate(SEED_CATS):
                    ids[n] = db.x('INSERT INTO reward_categories(name,icon,color,sort) VALUES(?,?,?,?)', (n, ic, col, i))
                for i, (t, d, c) in enumerate(SEED_REWARDS):
                    db.x('INSERT INTO rewards(title,description,category_id,sort) VALUES(?,?,?,?)', (t, d, ids[c], i))
            st['seeded'] = True
        if not st.get('prompts_seeded'):  # v=36: prompts only on untouched seeded rewards (exact seeded title, no prompt yet), once
            for t, pr, req in SEED_PROMPTS:
                db.x("UPDATE rewards SET detail_prompt=?, detail_required=? WHERE title=? AND COALESCE(detail_prompt,'')=''", (pr, req, t))
            st['prompts_seeded'] = True
        _sanitize_floor(st, cfg())
        save_state(st)

# ---------- week math ----------
def next_close_after(t, c=None):
    c = c or cfg(); hh, mm = (int(x) for x in c['close_time'].split(':'))
    t = t.astimezone(TZ); d0 = t.date()
    for i in range(0, 9):
        d = d0 + dt.timedelta(days=i)
        if d.weekday() == c['close_day']:
            cand = dt.datetime.combine(d, dt.time(hh, mm), tzinfo=TZ)
            if cand > t: return cand
    raise RuntimeError('no close instant')

def _sanitize_floor(st, c=None):
    """A manual early-close floor is only valid to skip an imminent (<48h) scheduled close right after open_start."""
    if not st.get('floor') or not st.get('open_start'): return False
    c = c or cfg(); S = P(st['open_start'])
    base = max([S] + ([P(st['changed_at'])] if st.get('changed_at') else []))
    first = next_close_after(base, c)
    try: fl = P(st['floor'])
    except Exception: st.pop('floor', None); return True
    if fl <= base or fl > first or (first - S) >= dt.timedelta(days=2):
        st.pop('floor', None); return True
    return False

def open_window(st=None, c=None):
    st = st or state(); c = c or cfg(); S = P(st['open_start'])
    base = max([S] + ([P(st['changed_at'])] if st.get('changed_at') else []))
    first = next_close_after(base, c)
    fl = None
    if st.get('floor'):
        try: fl = P(st['floor'])
        except Exception: fl = None
    if fl and fl > base and fl <= first and (first - S) < dt.timedelta(days=2):
        return S, next_close_after(fl, c)
    return S, first

def credits(S, E):
    """{member_id: [points, chores_done]} for done credits with done_at in [S, E)."""
    lo = (S - dt.timedelta(days=1)).date().isoformat(); out = {}
    for r in db.q("SELECT s.member_id, s.points, l.done_at FROM chore_log_share s JOIN chore_log l ON l.id=s.log_id WHERE IFNULL(l.status,'done')='done' AND l.done_at>=?", (lo,)):
        try: t = P(r['done_at'])
        except Exception: continue
        if S <= t < E:
            a = out.setdefault(r['member_id'], [0.0, 0]); a[0] += r['points'] or 0; a[1] += 1
    return out

def standings(S, E):
    cr = credits(S, E); rows = []
    for m in members():
        p, n = cr.get(m['id'], [0.0, 0]); rows.append({'member_id': m['id'], 'name': m['name'], 'emoji': m.get('emoji'), 'color': m.get('color'), 'points': round(p, 4), 'done': n})
    rows.sort(key=lambda r: (-r['points'], -r['done'], r['member_id']))
    last = None
    for i, r in enumerate(rows):
        r['rank'] = (last['rank'] if last and last['points'] == r['points'] else i + 1); last = r
    return rows

def pick_winners(rows, c):
    top = [r for r in rows if r['points'] >= max(float(c['min_points']), 1e-9)]
    if not top: return []
    best = max(r['points'] for r in top); tied = [r for r in top if r['points'] == best]
    if len(tied) == 1: return [tied[0]['member_id']]
    if c['tie_rule'] == 'none': return []
    if c['tie_rule'] == 'most_done':
        md = max(r['done'] for r in tied); tied = [r for r in tied if r['done'] == md]
    return [r['member_id'] for r in tied]

def close_week(S, E, by='auto', c=None):
    c = c or cfg(); rows = standings(S, E); win = pick_winners(rows, c)
    n = dt.datetime.now(TZ).isoformat(timespec='seconds')
    wid = db.x('INSERT OR IGNORE INTO reward_weeks(start_ts,end_ts,standings,winners,tie_rule,min_points,closed_at,closed_by) VALUES(?,?,?,?,?,?,?,?)',
               (S.isoformat(timespec='seconds'), E.isoformat(timespec='seconds'), json.dumps(rows), json.dumps(win), c['tie_rule'], float(c['min_points']), now().isoformat(timespec='seconds'), by))
    w = db.q1('SELECT id FROM reward_weeks WHERE start_ts=?', (S.isoformat(timespec='seconds'),))
    for m in win: db.x("INSERT OR IGNORE INTO reward_claims(week_id,member_id,status,created_at) VALUES(?,?,'entitled',?)", (w['id'], m, n))
    return w['id']

def close_due():
    """Close every week whose end has passed (backfills after downtime). Idempotent."""
    closed = []
    with _lock:
        st = state()
        if not st.get('open_start'): init(); st = state()
        t = now(); c = cfg()
        if not c['enabled']: return closed  # master switch off: the weekly close does nothing
        for _ in range(600):
            S, E = open_window(st, c)
            if E > t: break
            closed.append(close_week(S, E, 'auto', c)); st['open_start'] = E.isoformat(timespec='seconds')
            if st.get('floor'):
                try:
                    if P(st['floor']) <= E: st.pop('floor', None)
                except Exception: st.pop('floor', None)
            save_state(st)
    return closed

async def _loop():
    while True:
        await asyncio.sleep(60)
        try: await asyncio.to_thread(close_due)
        except Exception as e: print('rewards close_due error:', e, flush=True)

async def on_start():
    init()
    try: close_due()
    except Exception as e: print('rewards startup close error:', e, flush=True)
    asyncio.create_task(_loop())

# ---------- helpers ----------
def jbody(req): return req.json()

def need(cond, msg, code=400):
    if not cond: raise HTTPException(code, msg)

def _cat(b, partial=False):
    out = {}
    if 'name' in b or not partial:
        n = str(b.get('name', '')).strip(); need(1 <= len(n) <= 40, 'Category name must be 1-40 characters'); out['name'] = n
    if 'icon' in b or not partial:
        ic = str(b.get('icon') or 'gift').strip(); need(bool(ICONS_OK.match(ic)), 'Bad icon'); out['icon'] = ic
    if 'color' in b or not partial:
        col = str(b.get('color') or '#9aa4ff'); need(bool(re.match(r'^#[0-9a-fA-F]{6}$', col)), 'Color must look like #aabbcc'); out['color'] = col.lower()
    if 'sort' in b:
        try: out['sort'] = int(b['sort'])
        except Exception: need(False, 'Bad sort')
    if 'archived' in b: out['archived'] = 1 if b['archived'] else 0
    return out

def _reward_view(r):
    r = dict(r)
    try: r['eligible'] = [int(x) for x in json.loads(r.get('eligible') or '[]')]
    except Exception: r['eligible'] = []
    r['image_url'] = '/api/rewards/img/' + r['image'] if r.get('image') else ''
    return r

def _reward(b, partial=False):
    out = {}
    if 'title' in b or not partial:
        t = str(b.get('title', '')).strip(); need(1 <= len(t) <= 80, 'Title must be 1-80 characters'); out['title'] = t
    if 'description' in b: d = str(b.get('description') or '').strip(); need(len(d) <= 300, 'Description is too long (300 max)'); out['description'] = d
    if 'detail_prompt' in b: p = str(b.get('detail_prompt') or '').strip(); need(len(p) <= 80, 'Prompt is too long (80 max)'); out['detail_prompt'] = p
    if 'detail_required' in b: out['detail_required'] = 1 if b['detail_required'] else 0
    if 'eligible' in b:
        valid = {m['id'] for m in members()}; el = []
        for x in (b.get('eligible') or []):
            try: x = int(x)
            except Exception: continue
            if x in valid and x not in el: el.append(x)
        out['eligible'] = json.dumps(el)
    if 'cooldown_weeks' in b:
        try: cw = int(b.get('cooldown_weeks') or 0)
        except Exception: cw = -1
        need(0 <= cw <= 52, 'Cooldown must be 0-52 weeks'); out['cooldown_weeks'] = cw
    if 'active' in b: out['active'] = 1 if b['active'] else 0
    if 'sort' in b:
        try: out['sort'] = int(b['sort'])
        except Exception: need(False, 'Bad sort')
    return out

def _ins(table, d): return db.x(f'INSERT INTO {table}({",".join(d)}) VALUES({",".join("?" * len(d))})', tuple(d.values()))
def _upd(table, d, i):
    if d: db.x(f'UPDATE {table} SET {",".join(k + "=?" for k in d)} WHERE id=?', tuple(d.values()) + (i,))

def _label(t): t = t.astimezone(TZ); return f"{DAYS[t.weekday()][:3]} {t.strftime('%-I:%M %p')}"

def _claim_view(c, mem=None):
    c = dict(c); m = (mem or {m['id']: m for m in members()}).get(c['member_id']) or db.q1('SELECT * FROM members WHERE id=?', (c['member_id'],))
    c['member'] = {'id': m['id'], 'name': m['name'], 'emoji': m.get('emoji'), 'color': m.get('color')} if m else None
    return c

# ---------- state / leaderboard ----------
@router.get('/state')
def get_state():
    with _lock:
        close_due()
        st = state(); c = cfg()
        if not c['enabled']:
            return {'now': now().isoformat(timespec='seconds'), 'enabled': False, 'cfg': c, 'tz': config.TZ_NAME, 'week': None, 'leaderboard': [], 'pending': [], 'owed': 0, 'launched': st.get('launched')}
        S, E = open_window(st, c); t = now()
        rows = standings(S, E); pend = [_claim_view(x) for x in db.q("SELECT * FROM reward_claims WHERE status='entitled' ORDER BY id")]
        for x in pend:
            w = db.q1('SELECT start_ts,end_ts FROM reward_weeks WHERE id=?', (x['week_id'],)); x['week_end'] = w['end_ts'] if w else None
        owed = db.q1("SELECT COUNT(*) n FROM reward_claims WHERE status='owed'")['n']
        return {'now': t.isoformat(timespec='seconds'), 'enabled': True, 'cfg': c, 'tz': config.TZ_NAME, 'week': {'start': S.isoformat(timespec='seconds'), 'end': E.isoformat(timespec='seconds'), 'closes_label': _label(E),
                'remaining_s': max(0, int((E - t).total_seconds())), 'days_left': max(0, (E.astimezone(TZ).date() - t.date()).days), 'min_points': c['min_points']},
                'leaderboard': rows, 'pending': pend, 'owed': owed, 'launched': st.get('launched')}

@router.get('/settings')
def get_settings(): return {'cfg': cfg(), 'tz': config.TZ_NAME, 'days': DAYS}

@router.put('/settings')
async def put_settings(req: Request):
    b = await jbody(req); c = cfg()
    with _lock:
        close_due()  # freeze anything already due under the OLD rule before the rule changes
        if 'close_day' in b:
            try: d = int(b['close_day'])
            except Exception: d = -1
            need(0 <= d <= 6, 'Close day must be 0 (Mon) to 6 (Sun)'); c['close_day'] = d
        if 'close_time' in b:
            need(bool(re.match(r'^([01]\d|2[0-3]):[0-5]\d$', str(b['close_time']))), 'Close time must be HH:MM (24h)'); c['close_time'] = str(b['close_time'])
        for k in BOOLS:
            if k in b:
                need(isinstance(b[k], bool), f'{k} must be true or false')
                if k == 'enabled' and b[k] and not c['enabled']:  # turning ON: resume from this moment, no winners for the disabled period
                    st0 = state(); st0['open_start'] = now().isoformat(timespec='seconds'); st0.pop('floor', None); save_state(st0)
                c[k] = b[k]
        if 'tie_rule' in b: need(b['tie_rule'] in TIE_RULES, 'Bad tie rule'); c['tie_rule'] = b['tie_rule']
        if 'min_points' in b:
            try: mp = float(b['min_points'])
            except Exception: mp = -1
            need(0 <= mp <= 1000, 'Minimum points must be 0-1000'); c['min_points'] = mp
        db.set_setting('rewards_cfg', c)
        st = state(); st['changed_at'] = now().isoformat(timespec='seconds'); st.pop('floor', None); save_state(st)  # open week re-targets: next close after max(open_start, now)
        close_due()
    return get_state()

@router.get('/history-counts')
def history_counts():
    return {'weeks': db.q1('SELECT COUNT(*) n FROM reward_weeks')['n'], 'claims': db.q1('SELECT COUNT(*) n FROM reward_claims')['n'],
            'owed': db.q1("SELECT COUNT(*) n FROM reward_claims WHERE status IN ('entitled','owed')")['n']}

@router.post('/clear-history')
async def clear_history(req: Request):
    b = await jbody(req); need(b.get('confirm') is True, 'Confirmation required')
    from . import backup
    with _lock:
        close_due()  # anything already due is closed first so it is part of the snapshot, not silently dropped later
        snap = backup.snapshot('before-clear-rewards-history')
        n = history_counts()
        db.x('DELETE FROM reward_claims'); db.x('DELETE FROM reward_weeks')
    return {'ok': True, 'deleted': n, 'backup': snap}

@router.post('/close-now')
async def close_now(req: Request):
    b = await jbody(req); need(b.get('confirm') is True, 'Confirmation required')
    with _lock:
        close_due(); st = state(); c = cfg(); S, E = open_window(st, c); t = now()
        need(t > S, 'Nothing to close yet', 409)
        wid = close_week(S, t, 'manual', c)
        st['open_start'] = t.isoformat(timespec='seconds')
        if (E - t) < dt.timedelta(days=2): st['floor'] = E.isoformat(timespec='seconds')  # skip only an imminent scheduled close
        else: st.pop('floor', None)
        save_state(st)
    return {'ok': True, 'week_id': wid}

# ---------- categories / rewards ----------
@router.get('/catalog')
def catalog(all: int = 0):
    rs = [_reward_view(r) for r in db.q('SELECT * FROM rewards ' + ('' if all else 'WHERE active=1 ') + 'ORDER BY sort, id')]
    return {'rewards': rs, 'members': [{'id': m['id'], 'name': m['name'], 'emoji': m.get('emoji'), 'color': m.get('color')} for m in members()]}

@router.put('/items/reorder')
async def reorder_items(req: Request):
    ids = (await jbody(req)).get('ids'); need(isinstance(ids, list), 'ids required')
    have = {r['id'] for r in db.q('SELECT id FROM rewards')}; ids = [int(i) for i in ids if int(i) in have]
    with _lock:
        for n, i in enumerate(ids): db.x('UPDATE rewards SET sort=? WHERE id=?', (n, i))
    return {'ok': True}

@router.post('/categories')
async def add_cat(req: Request):
    d = _cat(await jbody(req))
    if 'sort' not in d: d['sort'] = (db.q1('SELECT COALESCE(MAX(sort),-1)+1 n FROM reward_categories')['n'])
    need(db.q1('SELECT id FROM reward_categories WHERE lower(name)=lower(?) AND archived=0', (d['name'],)) is None, 'A category with that name exists', 409)
    return {'id': _ins('reward_categories', d)}

@router.put('/categories/reorder')
async def reorder_cats(req: Request):
    ids = (await jbody(req)).get('ids') or []; need(isinstance(ids, list), 'ids list required')
    for i, cid in enumerate(ids):
        try: db.x('UPDATE reward_categories SET sort=? WHERE id=?', (i, int(cid)))
        except Exception: need(False, 'Bad id')
    return {'ok': True}

@router.put('/categories/{cid}')
async def upd_cat(cid: int, req: Request):
    need(db.q1('SELECT id FROM reward_categories WHERE id=?', (cid,)) is not None, 'Not found', 404)
    d = _cat(await jbody(req), partial=True)
    if 'name' in d: need(db.q1('SELECT id FROM reward_categories WHERE lower(name)=lower(?) AND archived=0 AND id<>?', (d['name'], cid)) is None, 'A category with that name exists', 409)
    _upd('reward_categories', d, cid); return {'ok': True}

@router.delete('/categories/{cid}')
def del_cat(cid: int):
    n = db.q1('SELECT COUNT(*) n FROM rewards WHERE category_id=?', (cid,))['n']
    need(n == 0, f'This category still has {n} reward(s). Move or delete them, or archive the category instead.', 409)
    db.x('DELETE FROM reward_categories WHERE id=?', (cid,)); return {'ok': True}

@router.post('/items')
async def add_reward(req: Request):
    d = _reward(await jbody(req)); d.setdefault('eligible', '[]')
    d['sort'] = d.get('sort', db.q1('SELECT COALESCE(MAX(sort),-1)+1 n FROM rewards')['n']); return {'id': _ins('rewards', d)}

@router.put('/items/{rid}')
async def upd_reward(rid: int, req: Request):
    need(db.q1('SELECT id FROM rewards WHERE id=?', (rid,)) is not None, 'Not found', 404)
    _upd('rewards', _reward(await jbody(req), partial=True), rid); return {'ok': True}

def _rm_img(name):
    if name and re.match(r'^[a-f0-9]{32}\.jpg$', name):
        try: os.remove(os.path.join(IMG_DIR, name))
        except OSError: pass

@router.delete('/items/{rid}')
def del_reward(rid: int):
    r = db.q1('SELECT * FROM rewards WHERE id=?', (rid,)); need(r is not None, 'Not found', 404)
    _rm_img(r['image']); db.x('DELETE FROM rewards WHERE id=?', (rid,)); return {'ok': True}  # claims keep their title snapshot

@router.post('/items/{rid}/image')
async def reward_image(rid: int, file: UploadFile = File(...)):
    r = db.q1('SELECT * FROM rewards WHERE id=?', (rid,)); need(r is not None, 'Not found', 404)
    data = await file.read(); need(0 < len(data) <= 12 * 1024 * 1024, 'Image must be under 12 MB')
    from PIL import Image, ImageOps; import io
    try:
        im = Image.open(io.BytesIO(data)); im = ImageOps.exif_transpose(im)
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA'); bg = Image.new('RGB', im.size, (24, 28, 54)); bg.paste(im, mask=im.split()[-1]); im = bg
        else: im = im.convert('RGB')
        im.thumbnail((640, 640))
    except Exception: raise HTTPException(400, 'That file is not a readable image')
    name = uuid.uuid4().hex + '.jpg'; im.save(os.path.join(IMG_DIR, name), 'JPEG', quality=82, optimize=True)
    _rm_img(r['image']); db.x('UPDATE rewards SET image=? WHERE id=?', (name, rid)); return {'image_url': '/api/rewards/img/' + name}

@router.delete('/items/{rid}/image')
def reward_image_del(rid: int):
    r = db.q1('SELECT * FROM rewards WHERE id=?', (rid,)); need(r is not None, 'Not found', 404)
    _rm_img(r['image']); db.x("UPDATE rewards SET image='' WHERE id=?", (rid,)); return {'ok': True}

@router.get('/img/{name}')
def reward_img(name: str):
    need(bool(re.match(r'^[a-f0-9]{32}\.jpg$', name)), 'Not found', 404)
    p = os.path.join(IMG_DIR, name); need(os.path.exists(p), 'Not found', 404)
    return FileResponse(p, media_type='image/jpeg', headers={'Cache-Control': 'public, max-age=86400'})

# ---------- claims ----------
def _eligible_for(r, member_id):
    el = json.loads(r.get('eligible') or '[]')
    if el and member_id not in el: return 'Not available to this person'
    cw = r.get('cooldown_weeks') or 0
    if cw > 1 and cfg()['cooldown_enforce']:
        last = db.q1("SELECT week_id FROM reward_claims WHERE member_id=? AND reward_id=? AND status IN ('owed','delivered') ORDER BY week_id DESC LIMIT 1", (member_id, r['id']))
        if last:
            since = db.q1('SELECT COUNT(*) n FROM reward_weeks WHERE id>?', (last['week_id'],))['n']
            if since < cw: return f'On cooldown: available again in {cw - since} week(s)'
    return None

@router.get('/claims/options/{claim_id}')
def claim_options(claim_id: int):
    c = db.q1('SELECT * FROM reward_claims WHERE id=?', (claim_id,)); need(c is not None, 'Not found', 404)
    out = []
    for r in db.q('SELECT * FROM rewards WHERE active=1 ORDER BY sort, id'):
        why = _eligible_for(r, c['member_id'])
        if why and why.startswith('Not available'): continue
        v = _reward_view(r); v['blocked'] = why; out.append(v)
    return {'claim': _claim_view(c), 'rewards': out, 'allow_custom': cfg()['allow_custom']}

@router.post('/claims/{claim_id}/pick')
async def pick(claim_id: int, req: Request):
    b = await jbody(req)
    with _lock:
        c = db.q1('SELECT * FROM reward_claims WHERE id=?', (claim_id,)); need(c is not None, 'Not found', 404)
        need(c['status'] in ('entitled', 'owed'), 'Already delivered. Mark it undelivered first to change it.', 409)
        custom = str(b.get('custom_title') or '').strip()
        if b.get('reward_id'):
            r = db.q1('SELECT * FROM rewards WHERE id=? AND active=1', (b['reward_id'],)); need(r is not None, 'That reward is not available', 404)
            why = _eligible_for(r, c['member_id']); need(why is None, why or '', 409)
            cat = db.q1('SELECT name FROM reward_categories WHERE id=?', (r['category_id'],)) if r['category_id'] else None
            detail = str(b.get('detail') or '').strip(); need(len(detail) <= 200, 'Keep the detail under 200 characters')
            need(not (r.get('detail_required') and not detail), (r.get('detail_prompt') or 'Please fill in the detail'))
            vals = (r['id'], r['title'], cat['name'] if cat else '', 0, detail)
        else:
            need(cfg()['allow_custom'], 'Custom rewards are turned off. Pick one from the list.')
            need(1 <= len(custom) <= 120, 'Type a reward (1-120 characters) or pick one from the list')
            vals = (None, custom, 'Custom', 1, '')
        db.x("UPDATE reward_claims SET status='owed', reward_id=?, title_snapshot=?, category_snapshot=?, custom=?, detail=?, picked_at=?, delivered_at=NULL WHERE id=?", vals + (now().isoformat(timespec='seconds'), claim_id))
    return {'ok': True}

@router.post('/claims/{claim_id}/deliver')
async def deliver(claim_id: int, req: Request):
    b = await jbody(req) if (await req.body()) else {}
    c = db.q1('SELECT * FROM reward_claims WHERE id=?', (claim_id,)); need(c is not None, 'Not found', 404)
    need(c['status'] in ('owed', 'delivered'), 'Pick a reward first', 409)
    d = str(b.get('date') or now().date().isoformat())[:10]
    try: dt.date.fromisoformat(d)
    except Exception: need(False, 'Date must be YYYY-MM-DD')
    db.x("UPDATE reward_claims SET status='delivered', delivered_at=? WHERE id=?", (d, claim_id)); return {'ok': True}

@router.post('/claims/{claim_id}/undeliver')
def undeliver(claim_id: int):
    c = db.q1('SELECT * FROM reward_claims WHERE id=?', (claim_id,)); need(c is not None, 'Not found', 404)
    need(c['status'] == 'delivered', 'Not delivered', 409); db.x("UPDATE reward_claims SET status='owed', delivered_at=NULL WHERE id=?", (claim_id,)); return {'ok': True}

@router.get('/owed')
def owed():
    close_due()
    mem = {m['id']: m for m in members()}
    rows = db.q("SELECT * FROM reward_claims WHERE status IN ('entitled','owed') ORDER BY id")
    for r in rows:
        w = db.q1('SELECT end_ts FROM reward_weeks WHERE id=?', (r['week_id'],)); r['week_end'] = w['end_ts'] if w else None
    return [_claim_view(r, mem) for r in rows]

@router.get('/weeks')
def weeks(limit: int = 26):
    close_due()
    limit = max(1, min(int(limit), 200)); mem = {m['id']: m for m in members()}; out = []
    for w in db.q('SELECT * FROM reward_weeks ORDER BY id DESC LIMIT ?', (limit,)):
        w['standings'] = json.loads(w['standings'] or '[]'); w['winners'] = json.loads(w['winners'] or '[]')
        w['claims'] = [_claim_view(c, mem) for c in db.q('SELECT * FROM reward_claims WHERE week_id=? ORDER BY id', (w['id'],))]
        out.append(w)
    return out
