"""Google Calendar (two-way): a service-account key (file /etc/clearsky/google-sa.json, or pasted in Settings and kept in the encrypted
store) or the household's own OAuth client. v=57: read-only feeds moved to calconn.py + providers/; OAuth secrets moved to secretbox."""
import os, json, re, time, hashlib, base64, secrets, urllib.parse, datetime as dt
import httpx
from zoneinfo import ZoneInfo
from . import config, db, secretbox

TZ = config.TZ
SCOPES = 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events'
LOOPBACK = 'http://127.0.0.1:8765/'
SA_FILE = os.environ.get('GOOGLE_SA_FILE') or ('/etc/hub/google-sa.json' if (not os.path.exists('/etc/clearsky/google-sa.json') and os.path.exists('/etc/hub/google-sa.json')) else '/etc/clearsky/google-sa.json')
SA_SCOPE = ['https://www.googleapis.com/auth/calendar']
_sa = {'creds': None, 'mtime': 0, 'err': '', 'src': ''}
_cache = {}
_token = {'access': None, 'exp': 0}

class CalError(Exception):
    pass

def _cached(key, ttl, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    v = fn(); _cache[key] = (time.time(), v); return v

def invalidate():
    _cache.clear()

# ---------------- Google ----------------
# ---------------- Google service account (preferred when the key file exists) ----------------
def osec():
    """Google OAuth client secret + refresh token (v=57: encrypted store 'google_oauth', no longer in the 'google' setting)."""
    v = secretbox.get('google_oauth')
    return v if isinstance(v, dict) else {}

def _oput(**kw):
    v = osec(); v.update(kw); secretbox.put('google_oauth', v)

SA_BOX = 'google_sa_key'
def _sa_box():
    """Service-account key pasted in Settings (encrypted store). Used only when the key file is absent."""
    v = secretbox.get(SA_BOX)
    if not isinstance(v, dict): _sa.update(creds=None, mtime=0, err='', src=''); return None
    tag = 'box:' + hashlib.sha256(json.dumps(v, sort_keys=True).encode()).hexdigest()
    if _sa.get('creds') is not None and _sa.get('mtime') == tag: return _sa['creds']
    try:
        from google.oauth2 import service_account
        c = service_account.Credentials.from_service_account_info(v, scopes=SA_SCOPE)
        _sa.update(creds=c, mtime=tag, err='', src='stored'); return c
    except Exception as e:
        _sa.update(creds=None, mtime=tag, err='The saved service-account key is not valid (' + type(e).__name__ + ').', src=''); return None

def validate_sa_key(text):
    """Parsed key dict or ValueError with a plain reason. Never echoes key contents."""
    try: v = json.loads(text) if isinstance(text, str) else text
    except ValueError: raise ValueError('That is not a JSON key file. Paste the whole .json file.')
    if not isinstance(v, dict) or v.get('type') != 'service_account': raise ValueError('That JSON is not a service-account key (type should be "service_account").')
    for k in ('client_email', 'private_key', 'token_uri'):
        if not isinstance(v.get(k), str) or not v[k]: raise ValueError('The key file is missing ' + k + '.')
    if '-----BEGIN PRIVATE KEY-----' not in v['private_key']: raise ValueError('The key file’s private key is not readable.')
    try:
        from google.oauth2 import service_account
        service_account.Credentials.from_service_account_info(v, scopes=SA_SCOPE)
    except Exception as e: raise ValueError('Google could not read that key (' + type(e).__name__ + ').')
    return v

def sa_source():
    _sa_load(); return _sa.get('src', '') if _sa.get('creds') else ''

def set_sa_key(text):
    if os.path.exists(SA_FILE): raise CalError('This hub uses the key file ' + SA_FILE + '. Remove that file to use a pasted key.')
    v = validate_sa_key(text)
    secretbox.put(SA_BOX, v); _sa.update(creds=None, mtime=0); _token.update(access=None, exp=0); invalidate()
    return v['client_email']

def clear_sa_key():
    secretbox.delete(SA_BOX); _sa.update(creds=None, mtime=0, err='', src=''); _token.update(access=None, exp=0); invalidate()

def _sa_load():
    """Return service-account credentials or None. Never logs key contents. The key file wins over a pasted key."""
    try:
        m = os.stat(SA_FILE).st_mtime
    except FileNotFoundError:
        return _sa_box()
    except OSError as e:
        _sa.update(creds=None, err='Cannot read key file: ' + e.strerror, src=''); return None
    if _sa['creds'] is not None and _sa['mtime'] == m:
        return _sa['creds']
    try:
        from google.oauth2 import service_account
        c = service_account.Credentials.from_service_account_file(SA_FILE, scopes=SA_SCOPE)
        _sa.update(creds=c, mtime=m, err='', src='file')
        return c
    except Exception as e:
        _sa.update(creds=None, mtime=m, err='Key file is not a valid service-account JSON key (' + type(e).__name__ + ').')
        return None

def sa_email():
    c = _sa_load()
    return getattr(c, 'service_account_email', '') if c else ''

def mode():
    if _sa_load(): return 'service_account'
    if osec().get('refresh_token'): return 'oauth'
    return 'none'

def sa_error():
    _sa_load(); return _sa['err']

def _sa_token():
    c = _sa_load()
    if not c: raise CalError('Service-account key is missing or invalid.')
    if not c.valid:
        try:
            from google.auth.transport.requests import Request
            c.refresh(Request())
        except Exception as e:
            raise CalError('Service-account sign-in failed: ' + str(e)[:200])
    return c.token

def auth_info():
    s = g()
    return {'mode': mode(), 'sa_email': sa_email(), 'key_error': sa_error(), 'key_file': os.path.exists(SA_FILE),
            'oauth_connected': bool(osec().get('refresh_token')), 'account': s.get('account', ''), 'home': s.get('home') or None}

def check():
    """Live check of the Home calendar: read + (best effort) write access. Returns dict; never raises."""
    out = {'mode': mode(), 'sa_email': sa_email(), 'ok': False, 'read': False, 'write': None, 'error': ''}
    try:
        cal = home()
        if not cal: out['error'] = 'No Google login yet.'; return out
        out['calendar'] = cal.get('name', '')
        cid = urllib.parse.quote(cal['id'], safe='')
        api('GET', f'/calendars/{cid}/events', params={'maxResults': 1}); out['read'] = True
        role = None
        try: role = api('GET', f'/users/me/calendarList/{cid}').get('accessRole')
        except CalError:
            if mode() == 'service_account':
                try: role = api('POST', '/users/me/calendarList', json={'id': cal['id']}).get('accessRole')
                except CalError: role = None
        if role: out['write'] = role in ('owner', 'writer')
        out['ok'] = out['read'] and out['write'] is not False
        if out['write'] is False: out['error'] = 'Calendar is shared read-only. Share it with "Make changes to events".'
    except CalError as e:
        msg = str(e)
        if mode() == 'service_account' and ('404' in msg or 'Not Found' in msg):
            msg += f' (is the calendar shared with {sa_email()}?)'
        out['error'] = msg
    return out
def g():
    return db.get_setting('google')

def redirect_uri():
    return g().get('redirect_uri') or LOOPBACK

def auth_url():
    s = g()
    if not s.get('client_id') or not osec().get('client_secret'):
        raise CalError('Add the Google client ID and secret first.')
    verifier = secrets.token_urlsafe(64)
    state = secrets.token_urlsafe(16)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    db.set_setting('google_pkce', {'verifier': verifier, 'state': state, 't': time.time()})
    params = {'client_id': s['client_id'], 'redirect_uri': redirect_uri(), 'response_type': 'code', 'scope': SCOPES,
              'access_type': 'offline', 'prompt': 'consent', 'include_granted_scopes': 'true', 'state': state,
              'code_challenge': challenge, 'code_challenge_method': 'S256'}
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + urllib.parse.urlencode(params)

def exchange(code_or_url):
    code = code_or_url.strip()
    if '://' in code or code.startswith('?') or 'code=' in code:
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(code).query or code.lstrip('?'))
        if 'error' in qs:
            raise CalError('Google returned: ' + qs['error'][0])
        code = (qs.get('code') or [''])[0]
    if not code:
        raise CalError('No authorization code found in what was pasted.')
    pk = db.get_setting('google_pkce') or {}
    s = g()
    r = httpx.post('https://oauth2.googleapis.com/token', data={
        'code': code, 'client_id': s['client_id'], 'client_secret': osec().get('client_secret', ''), 'redirect_uri': redirect_uri(),
        'grant_type': 'authorization_code', 'code_verifier': pk.get('verifier', '')}, timeout=20)
    j = r.json()
    if r.status_code != 200 or 'refresh_token' not in j:
        raise CalError('Token exchange failed: ' + str(j.get('error_description') or j.get('error') or r.status_code))
    _oput(refresh_token=j['refresh_token'])
    _token.update(access=j['access_token'], exp=time.time() + int(j.get('expires_in', 3600)) - 60)
    try:
        prim = api('GET', '/users/me/calendarList/primary')
        s['account'] = prim.get('id', '')
    except Exception:
        pass
    if not s.get('calendars'):
        s['calendars'] = []
    db.set_setting('google', s); db.set_setting('google_pkce', {})
    invalidate()
    return s.get('account')

def disconnect():
    s = g()
    tok = osec().get('refresh_token')
    if tok:
        try: httpx.post('https://oauth2.googleapis.com/revoke', data={'token': tok}, timeout=10)
        except Exception: pass
    s.update(account='', calendars=[], default_calendar='', home={}); _oput(refresh_token='')
    db.set_setting('google', s); _token.update(access=None, exp=0); invalidate()

def connected():
    return mode() != 'none'

def access_token():
    if mode() == 'service_account':
        return _sa_token()
    if _token['access'] and time.time() < _token['exp']:
        return _token['access']
    s = g(); o = osec()
    if not o.get('refresh_token'):
        raise CalError('Google Calendar is not connected.')
    r = httpx.post('https://oauth2.googleapis.com/token', data={'client_id': s.get('client_id', ''), 'client_secret': o.get('client_secret', ''),
                   'refresh_token': o['refresh_token'], 'grant_type': 'refresh_token'}, timeout=20)
    j = r.json()
    if r.status_code != 200:
        raise CalError('Google token refresh failed: ' + str(j.get('error_description') or j.get('error')))
    _token.update(access=j['access_token'], exp=time.time() + int(j.get('expires_in', 3600)) - 60)
    return _token['access']

def api(method, path, **kw):
    r = httpx.request(method, 'https://www.googleapis.com/calendar/v3' + path,
                      headers={'Authorization': 'Bearer ' + access_token()}, timeout=20, **kw)
    if r.status_code == 204:
        return {}
    if r.status_code >= 400:
        try: msg = r.json()['error']['message']
        except Exception: msg = r.text[:200]
        raise CalError(f'Google API {r.status_code}: {msg}')
    return r.json()

def list_calendars():
    if mode() == 'service_account':
        try: api('POST', '/users/me/calendarList', json={'id': (g().get('home') or {}).get('id') or g().get('sa_calendar_id') or ''})
        except Exception: pass
    items = api('GET', '/users/me/calendarList', params={'maxResults': 250}).get('items', [])
    return [{'id': c['id'], 'name': c.get('summaryOverride') or c.get('summary'), 'color': c.get('backgroundColor', '#888'),
             'writable': c.get('accessRole') in ('owner', 'writer'), 'primary': c.get('primary', False)} for c in items]

HOME_RE = re.compile(r'^\s*home\s*cal[ae]nd[ae]r\s*$', re.I)

def home():
    """The one Google calendar the hub uses (by default named 'Home Calendar'). Resolved once by name, then pinned by ID."""
    s = g()
    h = s.get('home')
    if h and h.get('id'):
        return h
    if mode() == 'none':
        return None
    if mode() == 'service_account' and s.get('sa_calendar_id'):
        s['home'] = {'id': s['sa_calendar_id'], 'name': s.get('sa_calendar_name') or 'Home Calendar', 'color': '#fa573c'}
        return s['home']
    m = [c for c in list_calendars() if (HOME_RE.match(c['name'] or '') or (c['name'] or '').strip().lower() == config.HOME_CALENDAR_NAME.lower()) and c['writable']]
    if len(m) != 1:
        raise CalError('Could not find exactly one writable Google calendar named "%s".' % config.HOME_CALENDAR_NAME)
    s['home'] = {'id': m[0]['id'], 'name': m[0]['name'], 'color': m[0]['color']}
    db.set_setting('google', s)
    return s['home']

def set_home(cal_id):
    """Pin the Google calendar the hub shows and writes to (picker in Settings). Must be writable."""
    m = [c for c in list_calendars() if c['id'] == cal_id]
    if not m: raise CalError('That calendar is not visible to this Google login.')
    if not m[0]['writable']: raise CalError('That calendar is read-only for this login. Share it with "Make changes to events".')
    s = g(); s['home'] = {'id': m[0]['id'], 'name': m[0]['name'], 'color': m[0]['color']}; db.set_setting('google', s); invalidate()
    return s['home']

def _g_event(e, cal):
    st, en = e.get('start', {}), e.get('end', {})
    all_day = 'date' in st
    end = en.get('date') or en.get('dateTime')
    if all_day and end:  # Google all-day end is exclusive; the UI uses inclusive
        end = (dt.date.fromisoformat(end) - dt.timedelta(days=1)).isoformat()
    mid = ((e.get('extendedProperties') or {}).get('private') or {}).get('hubMember')
    return {'id': e['id'], 'source': 'google', 'calendar': cal['id'], 'calendarName': cal.get('name', ''), 'title': e.get('summary', '(no title)'),
            'start': st.get('date') or st.get('dateTime'), 'end': end, 'allDay': all_day,
            'location': e.get('location', ''), 'notes': e.get('description', ''), 'color': cal.get('color', '#888'),
            'memberId': int(mid) if mid and str(mid).isdigit() else None,
            'editable': not e.get('recurringEventId'), 'recurring': bool(e.get('recurringEventId'))}

def google_events(start, end):
    if not connected():
        return []
    cal = home()
    def fetch():
        items, tok = [], None
        while True:
            p = {'timeMin': start, 'timeMax': end, 'singleEvents': 'true', 'orderBy': 'startTime', 'maxResults': 2500}
            if tok: p['pageToken'] = tok
            j = api('GET', f"/calendars/{urllib.parse.quote(cal['id'], safe='')}/events", params=p)
            items += [x for x in j.get('items', []) if x.get('status') != 'cancelled']
            tok = j.get('nextPageToken')
            if not tok: return items
    return [_g_event(e, cal) for e in _cached(('g', cal['id'], start, end), 120, fetch)]

def _g_body(ev):
    b = {'summary': ev.get('title', ''), 'location': ev.get('location', ''), 'description': ev.get('notes', '')}
    if ev.get('allDay'):
        last = max((ev.get('end') or ev['start'])[:10], ev['start'][:10])
        b['start'] = {'date': ev['start'][:10], 'dateTime': None, 'timeZone': None}; b['end'] = {'date': (dt.date.fromisoformat(last) + dt.timedelta(days=1)).isoformat(), 'dateTime': None, 'timeZone': None}
    else:
        b['start'] = {'dateTime': ev['start'], 'timeZone': config.TZ_NAME, 'date': None}; b['end'] = {'dateTime': ev.get('end') or ev['start'], 'timeZone': config.TZ_NAME, 'date': None}
    b['extendedProperties'] = {'private': {'hubMember': str(ev['memberId']) if ev.get('memberId') else ''}}
    return b

def google_create(ev):
    cal_id = home()['id']
    r = api('POST', f"/calendars/{urllib.parse.quote(cal_id, safe='')}/events", json=_g_body(ev)); invalidate(); return r

def google_update(eid, ev):
    cal_id = home()['id']
    r = api('PATCH', f"/calendars/{urllib.parse.quote(cal_id, safe='')}/events/{urllib.parse.quote(eid, safe='')}", json=_g_body(ev)); invalidate(); return r

def google_delete(eid):
    cal_id = home()['id']
    api('DELETE', f"/calendars/{urllib.parse.quote(cal_id, safe='')}/events/{urllib.parse.quote(eid, safe='')}"); invalidate()
