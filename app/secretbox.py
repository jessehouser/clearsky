"""Encrypted secrets store (v=55). Camera logins and the Frigate password are kept in the DB table `secrets`, encrypted with
Fernet (AES-128-CBC + HMAC). The key never lives in the DB: HUB_SECRET_KEY (env), else the file HUB_SECRET_KEY_FILE, else
/etc/clearsky/secret.key, else secret.key beside the DB (created 0600 on first use). Values are never returned by the API, never
exported in backups and never logged. If the key is lost, saved logins read as missing and have to be entered again."""
import os, json
from cryptography.fernet import Fernet, InvalidToken
from . import db

_f = None
SYSTEM_KEY = '/etc/hub/secret.key' if (not os.path.exists('/etc/clearsky/secret.key') and os.path.exists('/etc/hub/secret.key')) else '/etc/clearsky/secret.key'

def key_path():
    p = os.environ.get('HUB_SECRET_KEY_FILE', '').strip()
    if p: return p
    if os.path.isfile(SYSTEM_KEY): return SYSTEM_KEY
    return os.path.join(os.path.dirname(os.path.abspath(db.DB_PATH)), 'secret.key')

def _fernet():
    global _f
    if _f: return _f
    k = os.environ.get('HUB_SECRET_KEY', '').strip()
    if not k:
        p = key_path()
        try:
            with open(p) as fh: k = fh.read().strip()
        except FileNotFoundError:
            k = Fernet.generate_key().decode()
            fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, 'w') as fh: fh.write(k + '\n')
    _f = Fernet(k.encode())
    return _f

def _ensure():
    db.x('CREATE TABLE IF NOT EXISTS secrets(key TEXT PRIMARY KEY, value TEXT NOT NULL)')

def get(name):
    """Decrypted JSON value, or None (missing, or unreadable with the current key)."""
    _ensure()
    r = db.q1('SELECT value FROM secrets WHERE key=?', (name,))
    if not r: return None
    try: return json.loads(_fernet().decrypt(r['value'].encode()).decode())
    except (InvalidToken, ValueError): return None

def has(name): return get(name) is not None

def put(name, value):
    _ensure()
    tok = _fernet().encrypt(json.dumps(value).encode()).decode()
    db.x('INSERT INTO secrets(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (name, tok))

def delete(name):
    _ensure(); db.x('DELETE FROM secrets WHERE key=?', (name,))

def names(prefix=''):
    _ensure(); return [r['key'] for r in db.q('SELECT key FROM secrets WHERE key LIKE ?', (prefix + '%',))]
