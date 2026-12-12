"""Calendar connections (v=57). A connection = public data in setting 'cal_connections' (provider, name, color, refresh interval,
server, chosen calendars) + its secrets in the encrypted store under 'calconn:<id>' (link, username, password). New providers are
read-only. Google stays in calsrc.py (setting 'google') and keeps its exact behaviour; its OAuth secret and refresh token now live
in the encrypted store too (migrate())."""
import re, time, secrets as _sec, datetime as dt
from urllib.parse import urlsplit
from . import db, secretbox, netsafe, providers

KEY = 'cal_connections'
MAX_CONN = 20
REFRESH = (5, 15, 30, 60, 180)
COLOR_RE = re.compile(r'#[0-9a-fA-F]{6}')
PALETTE = ['#b388ff', '#4fc3f7', '#81c784', '#ffb74d', '#f06292', '#4db6ac', '#ffd54f', '#90a4ae']
ID_RE = re.compile(r'[a-z0-9]{4,16}')
_status = {}   # id -> {'ok', 'error', 't', 'count'}

def _s(v, n): return v.strip()[:n] if isinstance(v, str) else ''

def new_id(): return 'c' + _sec.token_hex(4)

def clean_one(c, strict=True):
    if not isinstance(c, dict): raise ValueError('bad connection')
    pid = c.get('provider')
    p = providers.get(pid)
    if not p or pid == 'google' or not p.meta.get('ready'):
        if strict: raise ValueError('unknown calendar provider')
        return None
    cid = c.get('id') if isinstance(c.get('id'), str) and ID_RE.fullmatch(c.get('id')) else new_id()
    out = {'id': cid, 'provider': pid, 'name': _s(c.get('name'), 60) or p.meta['name'], 'on': c.get('on', True) is not False,
           'color': c['color'] if isinstance(c.get('color'), str) and COLOR_RE.fullmatch(c['color']) else PALETTE[0],
           'refresh_min': c.get('refresh_min') if c.get('refresh_min') in REFRESH else 15}
    if pid == 'caldav':
        srv = _s(c.get('server'), 300).rstrip('/')
        if strict:
            e = None if srv else 'Enter the server address'
            if srv:
                try: p_ = urlsplit(srv); e = None if p_.scheme in ('http', 'https') and p_.hostname and not p_.username else 'Use an https:// server address without a login in it'
                except ValueError: e = 'Not a valid server address'
            if e: raise ValueError(e)
        out['server'] = srv
    if pid in ('caldav', 'icloud'):
        srv = out.get('server') or providers.get('icloud').meta['server']
        cals = []
        for k in (c.get('calendars') or [])[:30]:
            if not isinstance(k, dict) or not isinstance(k.get('id'), str): continue
            u = k['id'][:500]
            from .providers.calendar.caldav import same_site
            if not same_site(u, srv) or urlsplit(u).scheme not in ('http', 'https'):
                if strict: raise ValueError('A calendar address is not on the same server')
                continue
            cals.append({'id': u, 'name': _s(k.get('name'), 60) or 'Calendar', 'on': k.get('on', True) is not False,
                         'color': k['color'] if isinstance(k.get('color'), str) and COLOR_RE.fullmatch(k['color']) else ''})
        if strict and not any(k['on'] for k in cals): raise ValueError('Pick at least one calendar')
        out['calendars'] = cals
    if pid == 'ics': out['host'] = _s(c.get('host'), 120)
    return out

def all_(): 
    v = db.get_setting(KEY)
    return [x for x in (clean_one(c, strict=False) for c in (v if isinstance(v, list) else [])) if x]

def save_all(lst): db.set_setting(KEY, lst)

def secret(cid): 
    v = secretbox.get('calconn:' + cid)
    return v if isinstance(v, dict) else {}

def public(c):
    """What the API shows: public data + has_login/has_link flags + last status. Never the link or the password."""
    s = secret(c['id'])
    out = dict(c)
    out['has_login'] = bool(s.get('password'))
    out['has_link'] = bool(s.get('url'))
    out['status'] = _status.get(c['id']) or None
    out['provider_name'] = providers.get(c['provider']).meta['name']
    return out

def listing(): return [public(c) for c in all_()]

def merge_secret(pid, cid, body):
    """New secret dict for a save/test: typed values win; blank password/link keeps the saved one."""
    old = secret(cid) if cid else {}
    s = {}
    for f in providers.get(pid).setup.get('fields', []):
        if not f.get('secret'): continue
        v = body.get(f['key'])
        v = v.strip()[:500] if isinstance(v, str) else ''
        if f['key'] == 'url': v = netsafe.norm_url(v)
        s[f['key']] = v or old.get(f['key'], '')
    if pid == 'ics' and body.get('clear_login'): s['username'] = s['password'] = ''
    return s

def check_secret(pid, s):
    if pid == 'ics':
        if not s.get('url'): return 'Paste the calendar link'
        e = netsafe.check(s['url'])
        if e: return e
    if pid in ('icloud', 'caldav') and (not s.get('username') or not s.get('password')): return 'Enter the username and password'
    return None

def upsert(body):
    """Create or update one connection from the Settings form. Returns the saved public connection. Raises ValueError."""
    cid = body.get('id') if isinstance(body.get('id'), str) else None
    lst = all_()
    cur = next((c for c in lst if c['id'] == cid), None) if cid else None
    if cid and not cur: raise ValueError('That calendar no longer exists')
    if not cur and len(lst) >= MAX_CONN: raise ValueError(f'At most {MAX_CONN} calendars')
    if cur and body.get('provider') and body['provider'] != cur['provider']: raise ValueError('Provider cannot change')
    pid = cur['provider'] if cur else body.get('provider')
    c = clean_one({**(cur or {}), **{k: v for k, v in body.items() if k not in ('url', 'username', 'password')}, 'provider': pid}, strict=True)
    s = merge_secret(pid, cur and cur['id'], body)
    if pid == 'caldav' and cur and urlsplit(c['server']).hostname != urlsplit(cur.get('server', '')).hostname and not body.get('password'):
        raise ValueError('Re-enter the password for the new server')
    e = check_secret(pid, s)
    if e: raise ValueError(e)
    if pid == 'ics':
        if cur and urlsplit(s['url']).hostname != urlsplit(secret(cur['id']).get('url', '')).hostname and (s.get('password') and not body.get('password')):
            s['password'] = ''; s['username'] = ''   # a saved login never follows a link to another host
        c['host'] = (urlsplit(s['url']).hostname or '')[:120]
    secretbox.put('calconn:' + c['id'], s)
    if cur: lst = [c if x['id'] == c['id'] else x for x in lst]
    else: lst.append(c)
    save_all(lst); forget(c['id'])
    return public(c)

def remove(cid):
    lst = all_()
    if not any(c['id'] == cid for c in lst): raise ValueError('That calendar no longer exists')
    save_all([c for c in lst if c['id'] != cid]); secretbox.delete('calconn:' + cid); forget(cid); _status.pop(cid, None)

def forget(cid=None):
    for p in providers.CALENDAR.values():
        f = getattr(p, 'forget', None)
        if f and cid: f(cid)
    if cid is None:
        from .providers.calendar import ics, caldav
        ics._cache.clear(); caldav._cache.clear()

def test(body):
    """Try an unsaved (or saved, with blanks meaning 'keep') connection. Returns {ok, summary|error, calendars, name}."""
    pid = body.get('provider')
    cid = body.get('id') if isinstance(body.get('id'), str) else None
    cur = next((c for c in all_() if c['id'] == cid), None) if cid else None
    if cur: pid = cur['provider']
    p = providers.get(pid)
    if not p or pid == 'google' or not p.meta.get('ready'): return {'ok': False, 'error': 'Unknown calendar type'}
    s = merge_secret(pid, cur and cur['id'], body)
    if pid == 'ics' and cur and urlsplit(s.get('url', '')).hostname != cur.get('host') and not body.get('password'): s['password'] = s['username'] = ''
    if pid == 'caldav':
        srv = _s(body.get('server'), 300).rstrip('/') or (cur or {}).get('server', '')
        if cur and urlsplit(srv).hostname != urlsplit(cur.get('server', '')).hostname and not body.get('password'): s['password'] = ''
    else: srv = ''
    e = check_secret(pid, s)
    if e: return {'ok': False, 'error': e}
    try: return p.test({'server': srv}, s)
    except netsafe.NetError as ex: return {'ok': False, 'error': str(ex)}
    except Exception as ex: return {'ok': False, 'error': 'Test failed (' + type(ex).__name__ + ')'}

def events(s_iso, e_iso):
    """(events, errors) from every enabled connection. Errors name the calendar, never the link."""
    s_dt = dt.datetime.fromisoformat(s_iso.replace('Z', '+00:00')); e_dt = dt.datetime.fromisoformat(e_iso.replace('Z', '+00:00'))
    out, errs = [], []
    for c in all_():
        if not c['on']: continue
        try:
            evs = providers.get(c['provider']).events(c, secret(c['id']), s_dt, e_dt)
            out += evs; _status[c['id']] = {'ok': True, 'error': '', 't': int(time.time())}
        except netsafe.NetError as ex:
            errs.append(f"{c['name']}: {ex}"); _status[c['id']] = {'ok': False, 'error': str(ex), 't': int(time.time())}
        except Exception as ex:
            msg = 'could not read this calendar (' + type(ex).__name__ + ')'
            errs.append(f"{c['name']}: {msg}"); _status[c['id']] = {'ok': False, 'error': msg, 't': int(time.time())}
    return out, errs

# ---------------- migrations ----------------
def from_ical_feeds(feeds):
    """Old 'ical_feeds' list ([{name,url,color}], public, URL in plain text) -> ICS connections with the link in the encrypted store."""
    lst = all_()
    for i, f in enumerate(feeds if isinstance(feeds, list) else []):
        if not isinstance(f, dict): continue
        url = netsafe.norm_url(f.get('url'))
        if not url or len(lst) >= MAX_CONN: continue
        cid = new_id()
        lst.append({'id': cid, 'provider': 'ics', 'name': _s(f.get('name'), 60) or 'Calendar', 'on': True,
                    'color': f['color'] if isinstance(f.get('color'), str) and COLOR_RE.fullmatch(f['color']) else PALETTE[i % len(PALETTE)],
                    'refresh_min': 15, 'host': (urlsplit(url).hostname or '')[:120] if '//' in url else ''})
        secretbox.put('calconn:' + cid, {'url': url, 'username': '', 'password': ''})
    save_all(lst)

def migrate():
    """Idempotent, runs at startup. 1) ical_feeds -> connections. 2) Google OAuth client secret + refresh token -> encrypted store."""
    feeds = db.get_setting('ical_feeds')
    if feeds:
        from_ical_feeds(feeds)
    if feeds is not None and feeds != []:
        db.set_setting('ical_feeds', [])
    g = db.get_setting('google') or {}
    moved = False
    for k in ('client_secret', 'refresh_token'):
        if g.get(k):
            cur = secretbox.get('google_oauth') or {}
            cur[k] = g[k]; secretbox.put('google_oauth', cur)
            moved = True
        if k in g: g.pop(k); moved = True
    if moved: db.set_setting('google', g)
    # prune secrets for connections that no longer exist
    ids = {c['id'] for c in all_()}
    for k in secretbox.names('calconn:'):
        if k[8:] not in ids: secretbox.delete(k)
