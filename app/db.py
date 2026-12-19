import sqlite3, json, os, threading
from . import config
DB_PATH = config.DB_FILE
_lock = threading.RLock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS members(id INTEGER PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, emoji TEXT DEFAULT '', sort INTEGER DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, title TEXT NOT NULL, start TEXT NOT NULL, end TEXT, all_day INTEGER DEFAULT 0,
  location TEXT DEFAULT '', notes TEXT DEFAULT '', member_id INTEGER, color TEXT DEFAULT '', created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS chores(id INTEGER PRIMARY KEY, title TEXT NOT NULL, notes TEXT DEFAULT '', member_id INTEGER, due_date TEXT, start_date TEXT,
  recurrence TEXT DEFAULT 'none', interval_days INTEGER DEFAULT 1, weekdays TEXT DEFAULT '', points INTEGER DEFAULT 1,
  rotate INTEGER DEFAULT 0, icon TEXT DEFAULT '', active INTEGER DEFAULT 1, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS chore_log(id INTEGER PRIMARY KEY, chore_id INTEGER NOT NULL, member_id INTEGER, done_at TEXT NOT NULL,
  due_date TEXT, prev_member_id INTEGER, points INTEGER DEFAULT 1, status TEXT DEFAULT 'done');
CREATE TABLE IF NOT EXISTS chore_assignees(chore_id INTEGER NOT NULL, member_id INTEGER NOT NULL, PRIMARY KEY(chore_id, member_id));
CREATE TABLE IF NOT EXISTS chore_log_share(log_id INTEGER NOT NULL, member_id INTEGER NOT NULL, points REAL NOT NULL DEFAULT 0, PRIMARY KEY(log_id, member_id));
CREATE TABLE IF NOT EXISTS recipes(id INTEGER PRIMARY KEY, title TEXT NOT NULL, servings TEXT DEFAULT '', prep_min INTEGER, cook_min INTEGER,
  tags TEXT DEFAULT '[]', ingredients TEXT DEFAULT '[]', steps TEXT DEFAULT '[]', notes TEXT DEFAULT '', source_url TEXT DEFAULT '',
  photo TEXT DEFAULT '', favorite INTEGER DEFAULT 0, created TEXT DEFAULT CURRENT_TIMESTAMP, updated TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS meal_plan(id INTEGER PRIMARY KEY, date TEXT NOT NULL, slot TEXT NOT NULL, member_id INTEGER, recipe_id INTEGER, text TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS prep_tasks(id INTEGER PRIMARY KEY, week_start TEXT NOT NULL, text TEXT NOT NULL, done INTEGER DEFAULT 0,
  member_id INTEGER, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS prep_notes(week_start TEXT PRIMARY KEY, text TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS grocery(id INTEGER PRIMARY KEY, text TEXT NOT NULL, done INTEGER DEFAULT 0, source TEXT DEFAULT 'manual',
  recipe TEXT DEFAULT '', created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS timers(id INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT '', duration_s INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'running', end_ms INTEGER, remain_ms INTEGER, created_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS spotify_playlist_prefs(playlist_id TEXT PRIMARY KEY, favorite INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0, sort_order INTEGER, last_played_at TEXT DEFAULT '');
"""

DEFAULT_SETTINGS = {
    'members_seeded': False,
    'weather': config.weather_default(),  # no location until set (or HUB_WEATHER_* in the env file)
    'chore_celebration': 'subtle',  # full | subtle | off
    'clock24': False,
    'week_start': 0,  # 0 = Sunday
    'day_start_hour': 6, 'day_end_hour': 23,
    'night': {'enabled': True, 'start': '22:00', 'end': '06:00', 'level': 0.75},
    'idle_return_min': 5,
    'osk': True,
    'theme_anim': True,
    'ui_theme': 'glass',  # design language (v=39): see main.UI_THEMES
    'ui_theme_auto': False,  # v=77: auto day/night theme switching at sunrise/sunset
    'ui_theme_day': 'flat-light',
    'ui_theme_night': 'flat',
    'pin': '',
    'ical_feeds': [],
    'google': {'client_id': '', 'client_secret': '', 'redirect_uri': '', 'refresh_token': '', 'account': '', 'calendars': [],
               'default_calendar': ''},
    'cameras': [],  # none on a fresh install (add in Settings > Cameras); existing installs keep their stored list
    'camera_mode': 'live',  # live (MSE) or snapshot; per-camera override in cameras[].live
    'camera_layout': {'preset': 'auto', 'big': ''},  # v=42, see camcfg.py
    'local_calendar_color': '#7c9cff',
    'meal_slots': ['breakfast', 'lunch', 'dinner', 'snack'],
}

def connect():
    c = sqlite3.connect(DB_PATH, check_same_thread=False, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA journal_mode=WAL'); c.execute('PRAGMA foreign_keys=ON')
    return c

conn = None
def init():
    global conn
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = connect()
    existing = conn.execute("SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('settings','members','chores','events')").fetchone()[0] > 0 and \
        any(conn.execute(f'SELECT 1 FROM {t} LIMIT 1').fetchone() for t in ('settings', 'members', 'chores', 'events')
            if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (t,)).fetchone())
    conn.executescript(SCHEMA)
    from . import migrate
    migrate.run(conn, existing)
    # no placeholder members are seeded: a fresh install starts with none (existing installs already have their own)

def q(sql, args=()):
    with _lock:
        return [dict(r) for r in conn.execute(sql, args).fetchall()]

def q1(sql, args=()):
    r = q(sql, args); return r[0] if r else None

def x(sql, args=()):
    with _lock:
        cur = conn.execute(sql, args); return cur.lastrowid

def get_setting(key):
    r = q1('SELECT value FROM settings WHERE key=?', (key,))
    if r is None:
        d = DEFAULT_SETTINGS.get(key)
        return json.loads(json.dumps(d))
    v = json.loads(r['value'])
    d = DEFAULT_SETTINGS.get(key)
    if isinstance(d, dict) and isinstance(v, dict):
        m = json.loads(json.dumps(d)); m.update(v); return m
    return v

def set_setting(key, value):
    x('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (key, json.dumps(value)))
