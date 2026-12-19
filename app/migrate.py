"""Numbered schema/data migrations tracked in PRAGMA user_version. Run once at startup from db.init().
An existing database gets an automatic snapshot before any pending migration; a database written by a newer
version than this code refuses to start (so an old image can't damage a newer DB)."""
import json, logging, os, sqlite3, datetime as dt
from . import config

log = logging.getLogger('hub.migrate')

def _baseline(c, existing):
    """1: the ad-hoc upgrades that older versions ran on every start (all idempotent)."""
    cols = [r['name'] for r in c.execute('PRAGMA table_info(chore_log)').fetchall()]
    if 'status' not in cols: c.execute("ALTER TABLE chore_log ADD COLUMN status TEXT DEFAULT 'done'")
    ccols = [r['name'] for r in c.execute('PRAGMA table_info(chores)').fetchall()]
    if 'start_date' not in ccols: c.execute('ALTER TABLE chores ADD COLUMN start_date TEXT')
    for r in c.execute('SELECT id, due_date, created, start_date FROM chores').fetchall():
        if r['start_date']: continue
        dates = []
        if r['due_date']: dates.append(r['due_date'][:10])
        if r['created']: dates.append(str(r['created'])[:10])
        e = c.execute('SELECT MIN(due_date) d FROM chore_log WHERE chore_id=? AND due_date IS NOT NULL', (r['id'],)).fetchone()
        if e and e['d']: dates.append(e['d'][:10])
        if dates: c.execute('UPDATE chores SET start_date=? WHERE id=?', (min(dates), r['id']))
    try: c.execute('CREATE UNIQUE INDEX IF NOT EXISTS chore_log_chore_due ON chore_log(chore_id, due_date)')
    except Exception: pass
    c.execute('INSERT OR IGNORE INTO chore_assignees(chore_id, member_id) SELECT id, member_id FROM chores WHERE member_id IS NOT NULL')
    c.execute("INSERT OR IGNORE INTO chore_log_share(log_id, member_id, points) SELECT id, member_id, COALESCE(points,0) FROM chore_log WHERE member_id IS NOT NULL AND id NOT IN (SELECT log_id FROM chore_log_share)")

def _setup_flag(c, existing):
    """2: an install that already has data is set up; only a brand-new database runs the first-run wizard."""
    if existing:
        c.execute("INSERT INTO settings(key,value) VALUES('setup_complete','true') ON CONFLICT(key) DO UPDATE SET value='true'")

def _hash_pin(c, existing):
    """3: re-store a plain-text Settings PIN as a salted hash."""
    from . import pin
    r = c.execute("SELECT value FROM settings WHERE key='pin'").fetchone()
    if not r: return
    v = json.loads(r['value']) or ''
    if v and not str(v).startswith('scrypt$'):
        c.execute("UPDATE settings SET value=? WHERE key='pin'", (json.dumps(pin.hash_pin(str(v))),))

def _local_event_color(c, existing):
    """4: optional per-event color on local SQLite calendar events."""
    cols = [r['name'] for r in c.execute('PRAGMA table_info(events)').fetchall()]
    if 'color' not in cols:
        c.execute("ALTER TABLE events ADD COLUMN color TEXT DEFAULT ''")

def _meal_plan_members(c, existing):
    """5: allow per-person meals in meal_plan (member_id NULL = Everyone) alongside shared meals."""
    cols = [r['name'] for r in c.execute('PRAGMA table_info(meal_plan)').fetchall()]
    if 'member_id' not in cols:
        c.execute('''CREATE TABLE meal_plan_new(
            id INTEGER PRIMARY KEY, date TEXT NOT NULL, slot TEXT NOT NULL,
            member_id INTEGER, recipe_id INTEGER, text TEXT DEFAULT ''
        )''')
        c.execute('INSERT INTO meal_plan_new(id, date, slot, member_id, recipe_id, text) SELECT id, date, slot, NULL, recipe_id, text FROM meal_plan')
        c.execute('DROP TABLE meal_plan')
        c.execute('ALTER TABLE meal_plan_new RENAME TO meal_plan')
    c.execute('CREATE UNIQUE INDEX IF NOT EXISTS meal_plan_day_slot_member ON meal_plan(date, slot, COALESCE(member_id, 0))')

def _spotify_playlist_prefs(c, existing):
    """6: per-playlist favorite, hidden, manual sort_order, and last_played_at for Spotify."""
    c.execute('''CREATE TABLE IF NOT EXISTS spotify_playlist_prefs(
        playlist_id TEXT PRIMARY KEY,
        favorite INTEGER DEFAULT 0,
        hidden INTEGER DEFAULT 0,
        sort_order INTEGER,
        last_played_at TEXT DEFAULT ''
    )''')

MIGRATIONS = [(1, 'baseline', _baseline), (2, 'setup flag', _setup_flag), (3, 'hash pin', _hash_pin), (4, 'local event color', _local_event_color), (5, 'meal plan members', _meal_plan_members), (6, 'spotify playlist prefs', _spotify_playlist_prefs)]
LATEST = MIGRATIONS[-1][0]

class TooNew(RuntimeError): pass

def _snapshot(c, ver):
    d = config.data_path('HUB_BACKUP_DIR', 'backups'); os.makedirs(d, exist_ok=True)
    p = os.path.join(d, f'clearsky-premigrate-v{ver}-{dt.datetime.now().strftime("%Y%m%d-%H%M%S")}.db')
    dst = sqlite3.connect(p)
    try:
        c.backup(dst)
        if dst.execute('PRAGMA integrity_check').fetchone()[0] != 'ok': raise RuntimeError('pre-migration snapshot failed its integrity check')
    finally: dst.close()
    os.chmod(p, 0o600)
    return p

def run(c, existing):
    ver = c.execute('PRAGMA user_version').fetchone()[0]
    if ver > LATEST:
        raise TooNew(f'database schema v{ver} is newer than this version supports (v{LATEST}); install the newer release or restore a backup')
    todo = [m for m in MIGRATIONS if m[0] > ver]
    if not todo: return []
    if existing:
        log.info('pre-migration snapshot: %s', _snapshot(c, ver))
    done = []
    for n, name, fn in todo:
        c.execute('BEGIN IMMEDIATE')
        try:
            fn(c, existing)
            c.execute(f'PRAGMA user_version={n}')
            c.execute('COMMIT')
        except Exception:
            c.execute('ROLLBACK'); raise
        done.append(n); log.info('migration %d (%s) applied', n, name)
    return done
