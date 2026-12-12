"""Settings PIN: stored as a salted scrypt hash, verified in constant time, with a per-client attempt limit.
A PIN saved by an older version in plain text is still accepted and is re-hashed by migration 3 at startup."""
import base64, contextvars, hashlib, hmac, os, threading, time
from fastapi import HTTPException
from . import db

MAX_FAILS, WINDOW, LOCK_S = 5, 300, 60
CLIENT = contextvars.ContextVar('hub_client', default='')  # set per request by netguard (resolved client address)
_fails = {}; _lock = threading.Lock(); _ok_cache = {}

def hash_pin(p):
    salt = os.urandom(16)
    h = hashlib.scrypt(p.encode(), salt=salt, n=2 ** 14, r=8, p=1, dklen=32)
    return 'scrypt$' + base64.b64encode(salt).decode() + '$' + base64.b64encode(h).decode()

def _stored():
    return db.get_setting('pin') or ''

def is_set():
    return bool(_stored())

def _match(p, stored):
    if not stored.startswith('scrypt$'):  # legacy plain text (only until migration 3 runs)
        return hmac.compare_digest(p.encode(), stored.encode())
    key = hashlib.sha256((stored + '\0' + p).encode()).hexdigest()
    if key in _ok_cache: return True
    try:
        _, salt, h = stored.split('$')
        ok = hmac.compare_digest(hashlib.scrypt(p.encode(), salt=base64.b64decode(salt), n=2 ** 14, r=8, p=1, dklen=32), base64.b64decode(h))
    except Exception:
        return False
    if ok:
        if len(_ok_cache) > 50: _ok_cache.clear()
        _ok_cache[key] = True
    return ok

def locked(client=None):
    client = CLIENT.get() if client is None else client
    with _lock:
        f = _fails.get(client)
        return bool(f and f[1] and time.time() < f[1])

def verify(p, client=None):
    """True when no PIN is set or p matches. Wrong guesses count toward a short lockout per client."""
    client = CLIENT.get() if client is None else client
    stored = _stored()
    if not stored: return True
    p = str(p or '')
    if locked(client): return False
    if p and _match(p, stored):
        with _lock: _fails.pop(client, None)
        return True
    if p:
        with _lock:
            now = time.time(); n, until, first = _fails.get(client, (0, 0, now))
            if now - first > WINDOW: n, first = 0, now
            n += 1
            _fails[client] = (n, now + LOCK_S if n >= MAX_FAILS else 0, first)
            if len(_fails) > 1000: _fails.clear()
    return False

def require(p, client=None):
    client = CLIENT.get() if client is None else client
    if verify(p, client): return
    if locked(client): raise HTTPException(429, 'Too many wrong PIN attempts. Wait a minute and try again.')
    raise HTTPException(403, 'Settings PIN required')

def set_pin(p):
    p = str(p or '').strip()
    db.set_setting('pin', hash_pin(p) if p else ''); _ok_cache.clear()
