"""Spotify Connect remote control. Client secret and tokens stay on the server."""
from __future__ import annotations

import base64, datetime as dt, hashlib, logging, os, secrets, time, urllib.parse, threading, io
from concurrent.futures import ThreadPoolExecutor
import httpx
from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, FileResponse, Response

from . import config, db, secretbox
from . import pin as pinmod

log = logging.getLogger('hub.spotify')
router = APIRouter(prefix='/api/spotify', tags=['spotify'])

LOOPBACK = 'http://127.0.0.1:8765/callback'
PUBLIC_HOST = config.PUBLIC_HOST  # HUB_PUBLIC_HOST: optional public HTTPS hostname; empty = none
PUBLIC_CB = ('https://' + PUBLIC_HOST + '/api/spotify/callback') if PUBLIC_HOST else ''


def _req_host(request):
    if request is None:
        return ''
    h = request.headers.get('x-forwarded-host') or request.headers.get('host') or ''
    return h.split(',')[0].strip().split(':')[0].lower()
AUTH = 'https://accounts.spotify.com'
API = 'https://api.spotify.com/v1'
SCOPES = ' '.join([
    'user-read-playback-state',
    'user-modify-playback-state',
    'user-read-currently-playing',
    'user-read-recently-played',
    'user-library-read',
    'user-follow-read',
    'playlist-read-private',
    'playlist-read-collaborative',
    'user-read-private',
    'user-read-email',
    'streaming',
])


TOK = ('refresh_token', 'access_token', 'access_expires', 'scope')


SECRET_TOP = ('client_secret',)
SECRET_ACCT = ('refresh_token', 'access_token')

def _raw():
    """Spotify settings with secrets merged in. v=58: the client secret and per-account tokens live in the encrypted store
    ('spotify_secrets'); the 'spotify' setting keeps only public fields (client id, device, account names, scopes)."""
    r = dict(db.get_setting('spotify') or {})
    plain = any(r.get(k) for k in SECRET_TOP + SECRET_ACCT) or any(a.get(k) for a in (r.get('accounts') or {}).values() for k in SECRET_ACCT)
    if plain:
        _put(r)  # migrate plain-text secrets once
        r = dict(db.get_setting('spotify') or {})
    sec = secretbox.get('spotify_secrets') or {}
    for k in SECRET_TOP + SECRET_ACCT:
        if sec.get(k): r[k] = sec[k]
    accts = {i: dict(a) for i, a in (r.get('accounts') or {}).items()}
    for i, a in accts.items():
        a.update({k: v for k, v in ((sec.get('accounts') or {}).get(i) or {}).items() if v})
    if accts: r['accounts'] = accts
    return r

def _put(r):
    r = dict(r); old = secretbox.get('spotify_secrets') or {}
    sec = {'accounts': {}}
    for k in SECRET_TOP + SECRET_ACCT:
        v = r.pop(k, None)
        if v: sec[k] = v
    accts = {}
    for i, a in (r.get('accounts') or {}).items():
        a = dict(a); sec['accounts'][i] = {k: a.pop(k) for k in SECRET_ACCT if a.get(k)}
        for k in SECRET_ACCT: a.pop(k, None)
        accts[i] = a
    if 'accounts' in r: r['accounts'] = accts
    if sec != old: secretbox.put('spotify_secrets', sec)
    db.set_setting('spotify', r)


def _migrate(r):
    """Move the legacy single token set into the multi-account store."""
    if r.get('refresh_token') and not r.get('accounts'):
        a = {k: r.pop(k) for k in TOK if k in r}
        a['name'] = r.pop('account', '') or 'Spotify'
        r['accounts'] = {'legacy': a}
        r['active'] = 'legacy'
        for k in TOK:
            r.pop(k, None)
        _put(r)
    return r


def _cfg():
    s = _migrate(_raw())
    accts = s.get('accounts') or {}
    act = s.get('active') if s.get('active') in accts else next(iter(accts), None)
    for k in TOK + ('account',):
        s.pop(k, None)
    s['_active'] = act
    if act:
        a = accts[act]
        for k in TOK:
            if k in a:
                s[k] = a[k]
        s['account'] = a.get('name') or ''
    if os.environ.get('SPOTIFY_CLIENT_ID'):
        s['client_id'] = os.environ['SPOTIFY_CLIENT_ID']
    if os.environ.get('SPOTIFY_CLIENT_SECRET'):
        s['client_secret'] = os.environ['SPOTIFY_CLIENT_SECRET']
    if os.environ.get('SPOTIFY_REDIRECT_URI'):
        s['redirect_uri'] = os.environ['SPOTIFY_REDIRECT_URI']
    return s


def redirect_uri(request=None):
    if PUBLIC_HOST and request is not None and _req_host(request) == PUBLIC_HOST:
        return PUBLIC_CB
    return (_cfg().get('redirect_uri') or LOOPBACK).strip()


def status(request=None):
    s = _cfg()
    return {
        'configured': bool(s.get('client_id') and s.get('client_secret')),
        'has_id': bool(s.get('client_id')),
        'has_secret': bool(s.get('client_secret')),
        'connected': bool(s.get('refresh_token')),
        'accounts': _acct_list(),
        'active_account': s.get('_active') or '',
        'account': s.get('account') or '',
        'preferred_device': s.get('preferred_device') or '',
        'device_name': (s.get('preferred_device') or '').strip() or config.APP_NAME,
        'has_streaming': 'streaming' in (s.get('scope') or '').split(),
        'redirect_uri': redirect_uri(request),
        'loopback': LOOPBACK,
        'public_redirect': PUBLIC_CB,
        'on_public': bool(PUBLIC_HOST) and _req_host(request) == PUBLIC_HOST,
        'from_env': bool(os.environ.get('SPOTIFY_CLIENT_ID') or os.environ.get('SPOTIFY_CLIENT_SECRET')),
        'client_id': s.get('client_id') or '',
    }


def _need_pin(pin: str):
    pinmod.require(pin)


def _save(s):
    r = _raw()
    accts = dict(r.get('accounts') or {})
    act = s.get('_active') or r.get('active')
    out = {k: v for k, v in s.items() if k not in TOK and k not in ('account', '_active', 'accounts', 'active')}
    if act in accts:
        a = dict(accts[act])
        for k in TOK:
            if k in s:
                a[k] = s[k]
        if s.get('account'):
            a['name'] = s['account']
        accts[act] = a
    out['accounts'] = accts
    out['active'] = act if act in accts else (next(iter(accts), None))
    _put(out)


def _token():
    s = _cfg()
    if not s.get('refresh_token'):
        raise HTTPException(401, 'Spotify is not connected. Connect it in Settings.')
    exp = float(s.get('access_expires') or 0)
    if s.get('access_token') and time.time() < exp - 60:
        return s['access_token']
    headers = {'Content-Type': 'application/x-www-form-urlencoded'}
    data = {'grant_type': 'refresh_token', 'refresh_token': s['refresh_token'], 'client_id': s.get('client_id') or ''}
    if s.get('client_secret'):
        basic = base64.b64encode(f"{s['client_id']}:{s['client_secret']}".encode()).decode()
        headers['Authorization'] = 'Basic ' + basic
    r = httpx.post(f'{AUTH}/api/token', data=data, headers=headers, timeout=20)
    if r.status_code >= 400:
        raise HTTPException(502, 'Could not refresh the Spotify login. Try connecting again in Settings.')
    j = r.json()
    s['access_token'] = j['access_token']
    if j.get('scope'):
        s['scope'] = j['scope']
    s['access_expires'] = time.time() + int(j.get('expires_in') or 3600)
    if j.get('refresh_token'):
        s['refresh_token'] = j['refresh_token']
    _save(s)
    return s['access_token']


def _call(method, path, params=None, body=None, retry=True):
    headers = {'Authorization': 'Bearer ' + _token()}
    url = path if path.startswith('http') else API + path
    r = httpx.request(method, url, params=params, json=body, headers=headers, timeout=25)
    if r.status_code == 401 and retry:
        s = _cfg()
        s['access_token'] = ''
        s['access_expires'] = 0
        _save(s)
        return _call(method, path, params, body, retry=False)
    if r.status_code == 429:
        # July 2026: per-account quotas; the body's reason says QUOTA_EXCEEDED when the developer app's daily quota is used up
        if 'QUOTA_EXCEEDED' in (r.text or '').upper():
            log.warning('spotify %s %s -> 429 QUOTA_EXCEEDED', method, path)
            raise HTTPException(429, "Spotify's daily limit for this developer app is used up. It resets within a day.")
        raise HTTPException(429, 'Spotify asked us to slow down. Try again in a moment.')
    if r.status_code == 204:
        return None
    if r.status_code in (403, 404):
        msg = ''
        try:
            msg = (r.json().get('error') or {}).get('message') or ''
        except Exception:
            pass
        ctx = ''
        if isinstance(body, dict):
            ctx = str(body.get('context_uri') or (body.get('uris') or [''])[0] or '')
        dev = (params or {}).get('device_id') or (((body or {}).get('device_ids') or ['-'])[0] if isinstance(body, dict) else '-')
        log.warning('spotify %s %s -> %s "%s" device=%s ctx=%s', method, path, r.status_code, msg, dev, ctx or '-')
        low = msg.lower()
        if r.status_code == 404 and 'device' in low:
            raise HTTPException(404, 'device_not_found')
        if path.startswith('/playlists/') or ctx.startswith('spotify:playlist:'):
            raise HTTPException(404, "This playlist isn't available to the hub (Spotify restricts some of its own playlists).")
        if r.status_code == 404:
            raise HTTPException(404, 'Spotify could not find that.')
        raise HTTPException(403, msg or 'Spotify refused this request.')
    if r.status_code >= 400:
        detail = 'Spotify request failed.'
        try:
            err = r.json().get('error') or {}
            # Common Connect case: no active device
            reason = err.get('reason') or ''
            msg = err.get('message') or ''
            if r.status_code == 404 or 'NO_ACTIVE_DEVICE' in str(reason).upper() or 'no active' in msg.lower():
                raise HTTPException(409, 'no_active_device')
            detail = msg or detail
        except HTTPException:
            raise
        except Exception:
            pass
        if r.status_code in (404, 409):
            raise HTTPException(409, 'no_active_device')
        raise HTTPException(502, detail)
    if not r.content:
        return None
    try:
        return r.json()
    except Exception:
        return None


def _art(images, i=0):
    imgs = images or []
    if not imgs:
        return ''
    # prefer mid-size; fall back to first
    pick = imgs[min(i, len(imgs) - 1)]
    u = pick.get('url') or ''
    return '/api/spotify/img?u=' + urllib.parse.quote(u, safe='') if u else ''


def _artists(obj):
    return ', '.join(a.get('name') or '' for a in (obj.get('artists') or []) if a.get('name'))


def track_view(t):
    if not t:
        return None
    album = t.get('album') or {}
    tid = t.get('id') or ''
    return {
        'key': tid,
        'uri': t.get('uri') or (f'spotify:track:{tid}' if tid else ''),
        'title': t.get('name') or 'Unknown track',
        'artist': _artists(t),
        'album': album.get('name') or '',
        'albumId': album.get('id') or '',
        'year': (album.get('release_date') or '')[:4],
        'thumb': _art(album.get('images') or t.get('images')),
        'duration': t.get('duration_ms') or 0,
        'source': 'spotify',
        'playable': t.get('is_playable', True) is not False and not t.get('is_local'),
    }


def album_view(a, extra=None):
    if not a:
        return None
    v = {
        'key': a.get('id') or '',
        'uri': a.get('uri') or '',
        'title': a.get('name') or '',
        'artist': _artists(a),
        'year': (a.get('release_date') or '')[:4],
        'thumb': _art(a.get('images')),
        'type': 'album',
        'source': 'spotify',
        'count': (a.get('total_tracks') or (a.get('items') or {}).get('total') if isinstance(a.get('items'), dict) else a.get('total_tracks')) or 0,
    }
    if extra:
        v.update(extra)
    return v


def playlist_view(p):
    items = p.get('items') or p.get('tracks') or {}
    total = items.get('total') if isinstance(items, dict) else (p.get('tracks_total') or 0)
    return {
        'key': p.get('id') or '',
        'uri': p.get('uri') or '',
        'title': p.get('name') or '',
        'artist': (p.get('owner') or {}).get('display_name') or '',
        'thumb': _art(p.get('images')),
        'type': 'playlist',
        'source': 'spotify',
        'count': total or 0,
    }


def artist_view(a):
    return {
        'key': a.get('id') or '',
        'uri': a.get('uri') or '',
        'title': a.get('name') or '',
        'thumb': _art(a.get('images')),
        'type': 'artist',
        'source': 'spotify',
    }


def device_view(d):
    return {
        'id': d.get('id') or '',
        'name': d.get('name') or 'Unknown device',
        'type': d.get('type') or '',
        'active': bool(d.get('is_active')),
        'restricted': bool(d.get('is_restricted')),
        'volume': d.get('volume_percent'),
    }


def _pages(path, params=None, items_key='items', limit=50, max_items=200):
    params = dict(params or {})
    params.setdefault('limit', min(limit, 50))
    params.setdefault('offset', 0)
    out, total = [], 0
    while True:
        j = _call('GET', path, params=params) or {}
        chunk = j.get(items_key) or []
        total = j.get('total', total)
        out.extend(chunk)
        if not j.get('next') or len(out) >= max_items or not chunk:
            break
        params['offset'] = params.get('offset', 0) + len(chunk)
        if params['offset'] >= total:
            break
    return out, total


def _playlist_items(pid, start=0, size=100):
    size = max(1, min(int(size), 100))
    start = max(0, int(start))
    j = None
    for path in (f'/playlists/{pid}/items', f'/playlists/{pid}/tracks'):
        try:
            j = _call('GET', path, params={'limit': size, 'offset': start})
            break
        except HTTPException as e:
            if e.status_code == 404:
                continue
            raise
    if not j:
        return [], 0
    rows = []
    for row in j.get('items') or []:
        item = row.get('item') or row.get('track') or row.get('episode') or {}
        if item.get('type') == 'track' or item.get('uri', '').startswith('spotify:track:'):
            tv = track_view(item)
            if tv:
                rows.append(tv)
    total = j.get('total', len(rows))
    return rows, total


def _prefer(devices):
    want = (_cfg().get('preferred_device') or '').strip().lower()
    if not want:
        return next((d for d in devices if d.get('active')), devices[0] if devices else None)
    hit = [d for d in devices if want in (d.get('name') or '').lower()]
    return next((d for d in hit if d.get('active')), hit[0] if hit else next((d for d in devices if d.get('active')), devices[0] if devices else None))


def _devices():
    j = _call('GET', '/me/player/devices') or {}
    return [device_view(d) for d in (j.get('devices') or []) if d.get('id')]


def _pick_device(explicit=None):
    devices = _devices()
    if explicit:
        return explicit, devices
    pref = _prefer(devices)
    return (pref or {}).get('id') if pref else None, devices


# ---- per-account response cache (memory, TTL) and parallel fetch (v=26) ----
_MEMO = {}
_MEMO_LOCK = threading.Lock()
_POOL = ThreadPoolExecutor(max_workers=6)


def _uid():
    try:
        return _cfg().get('_active') or ''
    except Exception:
        return ''


def _memo(key, ttl, fn):
    k = (_uid(), key)
    now = time.time()
    with _MEMO_LOCK:
        hit = _MEMO.get(k)
    if hit and now - hit[0] < ttl:
        return hit[1]
    try:
        v = fn()
    except HTTPException:
        if hit:  # Spotify slow or rate limiting: serve stale rather than fail
            return hit[1]
        raise
    with _MEMO_LOCK:
        if len(_MEMO) > 400:
            _MEMO.clear()
        _MEMO[k] = (now, v)
    return v


IMG_DIR = config.data_path('HUB_IMG_CACHE', 'imgcache')
_IMG_OK = ('.scdn.co', '.spotifycdn.com')


@router.get('/img')
def api_img(u: str, w: int = 300):
    p = urllib.parse.urlparse(u)
    host = (p.hostname or '').lower()
    if p.scheme != 'https' or not any(host == h[1:] or host.endswith(h) for h in _IMG_OK):
        raise HTTPException(400, 'bad image host')
    w = max(48, min(int(w), 1000))
    w = 64 if w <= 80 else 160 if w <= 200 else 300 if w <= 400 else 640 if w <= 700 else 900
    os.makedirs(IMG_DIR, exist_ok=True)
    fn = os.path.join(IMG_DIR, hashlib.sha1(f'{u}|{w}'.encode()).hexdigest() + '.jpg')
    hdr = {'Cache-Control': 'public, max-age=31536000, immutable'}
    if not os.path.exists(fn):
        r = httpx.get(u, timeout=15)
        if r.status_code != 200:
            raise HTTPException(404, 'image not found')
        data = r.content
        try:
            from PIL import Image
            im = Image.open(io.BytesIO(data)).convert('RGB')
            if im.width > w:
                im.thumbnail((w, w))
            buf = io.BytesIO()
            im.save(buf, 'JPEG', quality=82, optimize=True, progressive=True)
            data = buf.getvalue()
        except Exception:
            pass
        tmp = fn + '.tmp'
        with open(tmp, 'wb') as f:
            f.write(data)
        os.replace(tmp, fn)
    return FileResponse(fn, media_type='image/jpeg', headers=hdr)



@router.get('/status')
def api_status(request: Request):
    return status(request)


@router.get('/token')
def api_token():
    """Short-lived access token for the Web Playback SDK in the hub page. Never returns the secret or refresh token."""
    s = _cfg()
    if 'streaming' not in (s.get('scope') or '').split():
        raise HTTPException(403, 'reauth')
    t = _token()
    s = _cfg()
    return JSONResponse({'access_token': t, 'expires_in': max(30, int(float(s.get('access_expires') or 0) - time.time()))}, headers={'Cache-Control': 'no-store'})


@router.post('/config')
async def api_config(req: Request, x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin)
    b = await req.json()
    s = _cfg()
    if 'client_id' in b:
        s['client_id'] = (b.get('client_id') or '').strip()
    if b.get('client_secret'):
        s['client_secret'] = (b.get('client_secret') or '').strip()
    if 'redirect_uri' in b:
        s['redirect_uri'] = (b.get('redirect_uri') or '').strip()
    if 'preferred_device' in b:
        s['preferred_device'] = (b.get('preferred_device') or '').strip()
    _save(s)
    return status()


@router.get('/auth-url')
def api_auth_url(request: Request, add: bool = False, x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin)
    s = _cfg()
    if not s.get('client_id') or not s.get('client_secret'):
        raise HTTPException(400, 'Save the Spotify client ID and secret first.')
    ru = redirect_uri(request)
    verifier = secrets.token_urlsafe(64)[:128]
    state = secrets.token_urlsafe(24)
    digest = hashlib.sha256(verifier.encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b'=').decode()
    db.set_setting('spotify_pkce', {'verifier': verifier, 'state': state, 't': time.time(), 'redirect_uri': ru})
    params = {
        'client_id': s['client_id'],
        'response_type': 'code',
        'redirect_uri': ru,
        'scope': SCOPES,
        'state': state,
        'code_challenge_method': 'S256',
        'code_challenge': challenge,
        'show_dialog': 'true' if add else 'false',
    }
    return {'url': AUTH + '/authorize?' + urllib.parse.urlencode(params), 'redirect_uri': ru, 'auto': bool(PUBLIC_CB) and ru == PUBLIC_CB}


def _exchange_code(code, state=None):
    s = _cfg()
    pk = db.get_setting('spotify_pkce') or {}
    if state and pk.get('state') and state != pk['state']:
        raise HTTPException(400, 'The sign-in state did not match. Try Connect again.')
    uri = pk.get('redirect_uri') or redirect_uri()
    data = {
        'grant_type': 'authorization_code',
        'code': code,
        'redirect_uri': uri,
        'client_id': s.get('client_id') or '',
        'code_verifier': pk.get('verifier') or '',
    }
    headers = {'Content-Type': 'application/x-www-form-urlencoded'}
    if s.get('client_secret'):
        basic = base64.b64encode(f"{s['client_id']}:{s['client_secret']}".encode()).decode()
        headers['Authorization'] = 'Basic ' + basic
    r = httpx.post(f'{AUTH}/api/token', data=data, headers=headers, timeout=20)
    if r.status_code >= 400:
        raise HTTPException(400, 'Spotify did not accept that code. Start Connect again and paste the new address.')
    j = r.json()
    try:
        mr = httpx.get(f'{API}/me', headers={'Authorization': 'Bearer ' + j['access_token']}, timeout=20)
        me = mr.json() if mr.status_code < 400 else {}
    except Exception:
        me = {}
    uid = me.get('id') or s.get('_active') or 'legacy'
    raw = _raw()
    accts = dict(raw.get('accounts') or {})
    old = accts.get(uid, {})
    imgs = me.get('images') or []
    accts[uid] = {
        'name': me.get('display_name') or me.get('id') or old.get('name') or 'Spotify',
        'avatar': (imgs[0].get('url') if imgs else '') or old.get('avatar') or '',
        'refresh_token': j.get('refresh_token') or old.get('refresh_token'),
        'access_token': j.get('access_token'),
        'scope': j.get('scope') or '',
        'access_expires': time.time() + int(j.get('expires_in') or 3600),
    }
    if uid != 'legacy' and 'legacy' in accts and not accts['legacy'].get('refresh_token'):
        accts.pop('legacy')
    raw['accounts'] = accts
    raw['active'] = uid
    _put(raw)
    db.set_setting('spotify_pkce', {})
    return accts[uid]['name']


@router.post('/exchange')
async def api_exchange(req: Request, x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin)
    b = await req.json()
    raw = (b.get('code') or b.get('url') or '').strip()
    code = state = None
    if raw.startswith('http'):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(raw).query)
        code = (q.get('code') or [''])[0]
        state = (q.get('state') or [''])[0]
        err = (q.get('error') or [''])[0]
        if err:
            raise HTTPException(400, 'Spotify sign-in was cancelled or denied.')
    else:
        code, state = raw, b.get('state')
    if not code:
        raise HTTPException(400, 'Paste the full http://127.0.0.1 address from the browser after approving access.')
    return {'account': _exchange_code(code, state)}


@router.get('/callback')
def api_callback(request: Request, code: str = '', state: str = '', error: str = ''):
    """Used when a custom HTTPS redirect URI pointing at this hub is configured."""
    if error:
        return HTMLResponse(f'Spotify connection cancelled ({error}). You can close this tab.', status_code=400)
    try:
        account = _exchange_code(code, state)
        who = f' as {account}' if account else ''
        return HTMLResponse(f'<meta http-equiv="refresh" content="1;url=/#settings">Spotify connected{who}. Returning to Settings…')
    except HTTPException as ex:
        return HTMLResponse(f'Spotify connection failed: {ex.detail}', status_code=400)
    except Exception as ex:
        return HTMLResponse('Spotify connection failed.', status_code=400)


def _remove_account(uid):
    r = _raw()
    accts = dict(r.get('accounts') or {})
    accts.pop(uid, None)
    r['accounts'] = accts
    if r.get('active') not in accts:
        r['active'] = next(iter(accts), None)
    _put(r)
    db.set_setting('spotify_pkce', {})


def _acct_list():
    r = _migrate(_raw())
    accts = r.get('accounts') or {}
    act = r.get('active') if r.get('active') in accts else next(iter(accts), None)
    return [{'id': k, 'name': v.get('name') or k, 'avatar': v.get('avatar') or '', 'active': k == act,
             'streaming': 'streaming' in (v.get('scope') or '').split()} for k, v in accts.items()]


def _rekey_legacy():
    r = _raw()
    accts = dict(r.get('accounts') or {})
    if 'legacy' not in accts:
        return
    try:
        me = _call('GET', '/me') or {}
    except Exception:
        return
    uid = me.get('id')
    if not uid:
        return
    a = accts.pop('legacy')
    imgs = me.get('images') or []
    a['name'] = me.get('display_name') or uid
    a['avatar'] = (imgs[0].get('url') if imgs else '') or ''
    accts[uid] = a
    r['accounts'] = accts
    r['active'] = uid if r.get('active') == 'legacy' else r.get('active')
    _put(r)


@router.get('/accounts')
def api_accounts():
    _rekey_legacy()
    return {'accounts': _acct_list()}


@router.post('/accounts/active')
async def api_account_active(req: Request):
    b = await req.json()
    uid = b.get('id')
    r = _raw()
    if uid not in (r.get('accounts') or {}):
        raise HTTPException(404, 'Unknown Spotify account')
    r['active'] = uid
    _put(r)
    return {'accounts': _acct_list()}


@router.delete('/accounts/{uid}')
def api_account_remove(uid: str, x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin)
    _remove_account(uid)
    return status()


@router.post('/disconnect')
def api_disconnect(x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin)
    _remove_account(_cfg().get('_active') or '')
    return status()


VALID_PL_SORTS = ('default', 'manual', 'last_played')


def _pl_prefs_map():
    rows = db.q('SELECT playlist_id, favorite, hidden, sort_order, last_played_at FROM spotify_playlist_prefs')
    return {
        r['playlist_id']: {
            'favorite': bool(r['favorite']),
            'hidden': bool(r['hidden']),
            'sort_order': r['sort_order'],
            'last_played_at': r['last_played_at'] or '',
        }
        for r in rows
    }


def _pl_sort_mode():
    m = (_cfg().get('playlist_sort') or 'default').strip()
    return m if m in VALID_PL_SORTS else 'default'


def _touch_playlist_played(pid: str):
    pid = (pid or '').strip()
    if not pid:
        return
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    db.x(
        '''INSERT INTO spotify_playlist_prefs(playlist_id, last_played_at) VALUES(?, ?)
           ON CONFLICT(playlist_id) DO UPDATE SET last_played_at=excluded.last_played_at''',
        (pid, now),
    )


def _playlist_id_from_uri(uri: str) -> str:
    u = str(uri or '').strip()
    if u.startswith('spotify:playlist:'):
        return u.split(':')[-1].strip()
    return ''


@router.get('/playlists/prefs')
def api_playlist_prefs():
    return {'sort': _pl_sort_mode(), 'prefs': _pl_prefs_map()}


@router.put('/playlists/prefs/sort')
async def api_playlist_prefs_sort(req: Request):
    b = await req.json()
    mode = str(b.get('sort') or 'default').strip()
    if mode not in VALID_PL_SORTS:
        raise HTTPException(400, 'invalid sort mode')
    r = _raw()
    r['playlist_sort'] = mode
    _put(r)
    return {'sort': mode}


@router.put('/playlists/prefs/order')
async def api_playlist_prefs_order(req: Request):
    b = await req.json()
    order = b.get('order')
    if not isinstance(order, list):
        raise HTTPException(400, 'order must be a list of playlist ids')
    clean = [str(x).strip() for x in order if str(x).strip()]
    with db._lock:
        for idx, pid in enumerate(clean):
            db.conn.execute(
                '''INSERT INTO spotify_playlist_prefs(playlist_id, sort_order) VALUES(?, ?)
                   ON CONFLICT(playlist_id) DO UPDATE SET sort_order=excluded.sort_order''',
                (pid, idx),
            )
    if b.get('set_manual', True):
        r = _raw()
        r['playlist_sort'] = 'manual'
        _put(r)
    return {'ok': True, 'order': clean, 'sort': _pl_sort_mode()}


@router.post('/playlists/prefs/played')
async def api_playlist_prefs_played(req: Request):
    b = await req.json()
    pid = str(b.get('playlist_id') or '').strip() or _playlist_id_from_uri(b.get('uri') or b.get('context_uri') or '')
    if not pid:
        raise HTTPException(400, 'playlist_id required')
    _touch_playlist_played(pid)
    row = db.q1('SELECT playlist_id, favorite, hidden, sort_order, last_played_at FROM spotify_playlist_prefs WHERE playlist_id=?', (pid,))
    return {'ok': True, 'playlist_id': pid, 'last_played_at': (row or {}).get('last_played_at', '')}


@router.put('/playlists/prefs/{pid}')
async def api_playlist_pref_set(pid: str, req: Request):
    pid = (pid or '').strip()
    if not pid:
        raise HTTPException(400, 'playlist_id required')
    b = await req.json()
    cur = db.q1('SELECT favorite, hidden, sort_order, last_played_at FROM spotify_playlist_prefs WHERE playlist_id=?', (pid,)) or {
        'favorite': 0, 'hidden': 0, 'sort_order': None, 'last_played_at': ''
    }
    fav = int(bool(b['favorite'])) if 'favorite' in b else int(bool(cur['favorite']))
    hid = int(bool(b['hidden'])) if 'hidden' in b else int(bool(cur['hidden']))
    so = b['sort_order'] if 'sort_order' in b else cur['sort_order']
    if so is not None:
        so = int(so)
    lp = cur['last_played_at'] or ''
    db.x(
        '''INSERT INTO spotify_playlist_prefs(playlist_id, favorite, hidden, sort_order, last_played_at)
           VALUES(?, ?, ?, ?, ?)
           ON CONFLICT(playlist_id) DO UPDATE SET favorite=excluded.favorite, hidden=excluded.hidden, sort_order=excluded.sort_order''',
        (pid, fav, hid, so, lp),
    )
    return {'playlist_id': pid, 'favorite': bool(fav), 'hidden': bool(hid), 'sort_order': so, 'last_played_at': lp}


@router.get('/playlists')
def api_playlists():
    def _go():
        rows, total = _pages('/me/playlists', max_items=200)
        return {'items': [playlist_view(p) for p in rows], 'total': total}
    res = _memo('pl', 60, _go)
    prefs = _pl_prefs_map()
    items = []
    for it in res.get('items') or []:
        p = prefs.get(it.get('key'), {})
        items.append({
            **it,
            'favorite': bool(p.get('favorite')),
            'hidden': bool(p.get('hidden')),
            'sort_order': p.get('sort_order'),
            'last_played_at': p.get('last_played_at', ''),
        })
    return {'items': items, 'total': res.get('total', len(items)), 'sort': _pl_sort_mode(), 'prefs': prefs}


@router.get('/albums')
def api_albums(start: int = 0, size: int = 50):
    def _go():
        size = max(1, min(int(size), 50))
        j = _call('GET', '/me/albums', params={'limit': size, 'offset': max(0, start)}) or {}
        items = [album_view((row.get('album') or row)) for row in (j.get('items') or [])]
        return {'items': [x for x in items if x], 'total': j.get('total', len(items))}
    return _memo(f'al:{start}:{size}', 90, _go)


@router.get('/tracks')
def api_tracks(start: int = 0, size: int = 50):
    def _go():
        size = max(1, min(int(size), 50))
        j = _call('GET', '/me/tracks', params={'limit': size, 'offset': max(0, start)}) or {}
        items = [track_view(row.get('track') or row) for row in (j.get('items') or [])]
        return {'items': [x for x in items if x], 'total': j.get('total', len(items))}
    return _memo(f'tr:{start}:{size}', 60, _go)


@router.get('/artists')
def api_artists():
    def _go():
        # cursor-based
        out, after = [], None
        for _ in range(8):
            params = {'type': 'artist', 'limit': 50}
            if after:
                params['after'] = after
            j = _call('GET', '/me/following', params=params) or {}
            block = (j.get('artists') or j)
            rows = block.get('items') or []
            out.extend(artist_view(a) for a in rows)
            after = (block.get('cursors') or {}).get('after')
            if not after or not rows:
                break
        return {'items': out, 'total': len(out)}
    return _memo('ar', 120, _go)


@router.get('/recent')
def api_recent():
    def _go():
        j = _call('GET', '/me/player/recently-played', params={'limit': 50}) or {}
        seen, items = set(), []
        for row in j.get('items') or []:
            t = track_view(row.get('track') or {})
            if not t or t['key'] in seen:
                continue
            seen.add(t['key'])
            items.append(t)
        return {'items': items, 'total': len(items)}
    return _memo('rc', 30, _go)


@router.get('/search')
def api_search(q: str = '', start: int = 0, size: int = 10):
    q = (q or '').strip()
    if not q:
        return {'query': '', 'playlists': [], 'albums': [], 'artists': [], 'tracks': []}
    size = max(1, min(int(size), 10))  # Development Mode cap
    j = _call('GET', '/search', params={'q': q, 'type': 'track,album,artist,playlist', 'limit': size, 'offset': max(0, int(start))}) or {}
    def take(kind, view):
        block = j.get(kind) or {}
        return [view(x) for x in (block.get('items') or []) if x]
    return {
        'query': q,
        'tracks': take('tracks', track_view),
        'albums': take('albums', album_view),
        'artists': take('artists', artist_view),
        'playlists': take('playlists', playlist_view),
    }


@router.get('/playlists/{pid}')
def api_playlist(pid: str, start: int = 0, size: int = 100):
    def _go():
        fm = _POOL.submit(lambda: _call('GET', f'/playlists/{pid}'))
        items, total = _playlist_items(pid, start, size)
        meta = fm.result() or {}
        return {'playlist': playlist_view(meta), 'items': items, 'total': total}
    return _memo(f'pld:{pid}:{start}:{size}', 90, _go)


@router.get('/albums/{aid}')
def api_album(aid: str):
    def _go():
        a = _call('GET', f'/albums/{aid}') or {}
        tracks = [track_view({**t, 'album': a}) for t in (a.get('tracks') or {}).get('items') or []]
        # Dev Mode may omit nested album on track objects
        return {'album': album_view(a), 'items': [t for t in tracks if t], 'total': len(tracks)}
    return _memo(f'ald:{aid}', 300, _go)


@router.get('/artists/{arid}')
def api_artist(arid: str):
    def _go():
        a = _call('GET', f'/artists/{arid}') or {}
        try:
            al = _call('GET', f'/artists/{arid}/albums', params={'include_groups': 'album,single', 'limit': 50}) or {}
            albums = [album_view(x) for x in (al.get('items') or []) if x]
        except HTTPException:
            albums = []
        return {'artist': artist_view(a), 'items': albums, 'total': len(albums)}
    return _memo(f'ard:{arid}', 300, _go)


@router.get('/devices')
def api_devices():
    return {'devices': _devices()}


@router.get('/player')
def api_player():
    devices = _devices()
    try:
        j = _call('GET', '/me/player')
    except HTTPException as e:
        if e.status_code in (204, 404):
            j = None
        else:
            raise
    if not j:
        pref = _prefer(devices)
        return {
            'is_playing': False,
            'progress_ms': 0,
            'shuffle': False,
            'repeat': 'off',
            'track': None,
            'device': pref,
            'devices': devices,
            'no_device': not devices,
            'preferred': (_cfg().get('preferred_device') or ''),
        }
    dev = device_view(j.get('device') or {}) if j.get('device') else _prefer(devices)
    item = j.get('item') or j.get('track') or {}
    return {
        'is_playing': bool(j.get('is_playing')),
        'progress_ms': j.get('progress_ms') or 0,
        'shuffle': bool(j.get('shuffle_state')),
        'repeat': {'track': 'one', 'context': 'all'}.get(j.get('repeat_state') or 'off', 'off'),
        'track': track_view(item) if item else None,
        'device': dev,
        'devices': devices,
        'no_device': not devices,
        'context': (j.get('context') or {}).get('uri') or '',
        'preferred': (_cfg().get('preferred_device') or ''),
    }


@router.get('/queue')
def api_queue():
    try:
        j = _call('GET', '/me/player/queue') or {}
    except HTTPException as e:
        if e.status_code in (403, 404):
            return {'current': None, 'items': []}
        raise
    cur = track_view(j.get('currently_playing') or {}) if j.get('currently_playing') else None
    items = [track_view(x) for x in (j.get('queue') or []) if x]
    return {'current': cur, 'items': [t for t in items if t]}


@router.put('/player/play')
async def api_play(req: Request, device_id: str = ''):
    b = {}
    try:
        raw = await req.body()
        if raw:
            b = await req.json()
    except Exception:
        b = {}
    dev, devices = _pick_device(device_id or b.get('device_id'))
    if not dev and not any(d.get('active') for d in devices):
        raise HTTPException(409, 'no_active_device')
    body = {}
    if b.get('uris'):
        body['uris'] = b['uris'][:100]
        if b.get('offset') is not None:
            off = b['offset']
            body['offset'] = off if isinstance(off, dict) else {'position': int(off)}
    elif b.get('uri') and str(b['uri']).startswith('spotify:track:'):
        body['uris'] = [b['uri']]
    elif b.get('context_uri') or b.get('uri'):
        body['context_uri'] = b.get('context_uri') or b.get('uri')
        if b.get('offset') is not None:
            off = b['offset']
            body['offset'] = off if isinstance(off, dict) else {'position': int(off)}
        elif b.get('offset_uri'):
            body['offset'] = {'uri': b['offset_uri']}
    if b.get('position_ms') is not None:
        body['position_ms'] = int(b['position_ms'])
    params = {'device_id': dev} if dev else None
    try:
        _call('PUT', '/me/player/play', params=params, body=body or None)
    except HTTPException as e:
        if e.status_code == 404 and e.detail == 'device_not_found':
            raise
        if e.status_code in (404, 409) and dev:
            # try transfer, then play
            _call('PUT', '/me/player', body={'device_ids': [dev], 'play': True})
            if body:
                _call('PUT', '/me/player/play', params={'device_id': dev}, body=body)
        else:
            raise
    pl_id = _playlist_id_from_uri(body.get('context_uri') or b.get('context_uri') or b.get('uri') or '')
    if pl_id:
        try:
            _touch_playlist_played(pl_id)
        except Exception:
            pass
    return {'ok': True, 'device_id': dev}


@router.put('/player/pause')
def api_pause(device_id: str = ''):
    params = {'device_id': device_id} if device_id else None
    try:
        _call('PUT', '/me/player/pause', params=params)
    except HTTPException as e:
        if e.status_code in (404, 409):
            return {'ok': True, 'idle': True}
        raise
    return {'ok': True}


@router.post('/player/next')
def api_next(device_id: str = ''):
    params = {'device_id': device_id} if device_id else None
    _call('POST', '/me/player/next', params=params)
    return {'ok': True}


@router.post('/player/previous')
def api_prev(device_id: str = ''):
    params = {'device_id': device_id} if device_id else None
    _call('POST', '/me/player/previous', params=params)
    return {'ok': True}


@router.put('/player/seek')
def api_seek(position_ms: int = 0, device_id: str = ''):
    params = {'position_ms': max(0, int(position_ms))}
    if device_id:
        params['device_id'] = device_id
    _call('PUT', '/me/player/seek', params=params)
    return {'ok': True}


@router.put('/player/volume')
def api_volume(percent: int = 50, device_id: str = ''):
    params = {'volume_percent': max(0, min(100, int(percent)))}
    if device_id:
        params['device_id'] = device_id
    _call('PUT', '/me/player/volume', params=params)
    return {'ok': True}


@router.put('/player/shuffle')
def api_shuffle(state: bool = False, device_id: str = ''):
    params = {'state': 'true' if state else 'false'}
    if device_id:
        params['device_id'] = device_id
    _call('PUT', '/me/player/shuffle', params=params)
    return {'ok': True, 'state': bool(state)}


@router.put('/player/repeat')
def api_repeat(state: str = 'off', device_id: str = ''):
    mapped = {'off': 'off', 'all': 'context', 'one': 'track', 'context': 'context', 'track': 'track'}.get(state, 'off')
    params = {'state': mapped}
    if device_id:
        params['device_id'] = device_id
    _call('PUT', '/me/player/repeat', params=params)
    return {'ok': True, 'state': state}


@router.put('/player/transfer')
async def api_transfer(req: Request):
    b = await req.json()
    dev = b.get('device_id')
    if not dev:
        raise HTTPException(400, 'device_id required')
    play = bool(b.get('play', True))
    _call('PUT', '/me/player', body={'device_ids': [dev], 'play': play})
    return {'ok': True}


@router.post('/player/queue')
async def api_queue_add(req: Request, device_id: str = ''):
    b = await req.json()
    uri = b.get('uri')
    if not uri:
        raise HTTPException(400, 'uri required')
    params = {'uri': uri}
    if device_id or b.get('device_id'):
        params['device_id'] = device_id or b.get('device_id')
    _call('POST', '/me/player/queue', params=params)
    return {'ok': True}
