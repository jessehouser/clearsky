"""Home Assistant media players (v=60): control any HA media_player (Sonos, Cast, AirPlay, Music Assistant, …) from the
Music screen and media bar. Base URL + long-lived access token; the token stays server-side in the encrypted store
('homeassistant'). REST for state and services, the WebSocket API for browsing media. The hub never changes HA config."""
import re, json, time, hashlib, datetime as dt
import httpx
from fastapi import APIRouter, HTTPException, Request, Header
from fastapi.responses import Response
from . import db, secretbox, netsafe
from . import pin as pinmod

router = APIRouter(prefix='/api/ha')
client = httpx.AsyncClient(timeout=httpx.Timeout(10, read=20), follow_redirects=False)
ENT = re.compile(r'^media_player\.[a-z0-9_]+$')
CMDS = {'toggle': 'media_play_pause', 'play': 'media_play', 'pause': 'media_pause', 'next': 'media_next_track', 'prev': 'media_previous_track',
        'stop': 'media_stop', 'volume': 'volume_set', 'seek': 'media_seek', 'shuffle': 'shuffle_set', 'repeat': 'repeat_set', 'play_media': 'play_media'}
# HA MediaPlayerEntityFeature bits
F = {'pause': 1, 'seek': 2, 'volume': 4, 'prev': 16, 'next': 32, 'play_media': 512, 'stop': 4096, 'play': 16384, 'shuffle': 32768, 'browse': 131072, 'repeat': 262144}

def cfg():
    s = dict(db.get_setting('homeassistant') or {})
    t = (secretbox.get('homeassistant') or {}).get('token')
    if t: s['token'] = t
    return s

def _save(s):
    s = dict(s); t = s.pop('token', None)
    if t: secretbox.put('homeassistant', {'token': t})
    db.set_setting('homeassistant', s)

def _need_pin(pin):
    pinmod.require(pin)

def _url(u):
    u = (u or '').strip().rstrip('/')
    if u and not re.match(r'^https?://', u, re.I): u = 'http://' + u
    err = netsafe.check(u) if u else 'Enter the Home Assistant address.'
    if err: raise HTTPException(400, err)
    return u

def need():
    s = cfg()
    if not (s.get('url') and s.get('token')): raise HTTPException(409, 'Home Assistant is not connected yet (Settings → Music).')
    return s

def H(tok): return {'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json'}

async def call(method, path, body=None, s=None, tok=None, url=None):
    s = s or (need() if tok is None else {})
    try: r = await client.request(method, (url or s['url']) + path, json=body, headers=H(tok or s['token']))
    except httpx.HTTPError: raise HTTPException(502, 'Home Assistant did not answer.')
    if r.status_code == 401: raise HTTPException(502 if tok is None else 401, 'Home Assistant rejected the access token.')
    if r.status_code >= 400: raise HTTPException(502, f'Home Assistant returned {r.status_code}')
    return r.json() if r.content else None

def _ent(e):
    if not ENT.match(e or ''): raise HTTPException(400, 'Pick a media player')
    return e

# ---------- connection ----------
@router.get('/status')
async def status():
    s = cfg()
    return {'linked': bool(s.get('url') and s.get('token')), 'url': s.get('url', ''), 'server': s.get('location', ''), 'version': s.get('version', ''), 'entity': s.get('entity', '')}

@router.post('/config')
async def set_config(request: Request, x_hub_pin: str = Header('')):
    """Check the address and token against HA, then save (token → encrypted store)."""
    _need_pin(x_hub_pin); b = await request.json(); s = cfg()
    u = _url(b.get('url')); tok = str(b.get('token') or '').strip() or s.get('token', '')
    if not tok: raise HTTPException(400, 'Paste a long-lived access token (HA → your profile → Security).')
    try: ping = await call('GET', '/api/', tok=tok, url=u)
    except HTTPException as ex:
        if ex.status_code == 502 and 'returned' in str(ex.detail): raise HTTPException(502, 'That address is not Home Assistant.')
        raise
    if not isinstance(ping, dict) or 'message' not in ping: raise HTTPException(502, 'That address is not Home Assistant.')
    c = await call('GET', '/api/config', tok=tok, url=u) or {}
    s.update(url=u, token=tok, location=c.get('location_name', ''), version=c.get('version', ''))
    _save(s)
    return await status()

@router.delete('/config')
async def clear_config(x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin)
    secretbox.delete('homeassistant'); db.set_setting('homeassistant', {})
    return {'ok': True}

def _feat(n): return {k: bool(n & v) for k, v in F.items()}

def _player(st):
    a = st.get('attributes') or {}
    return {'id': st['entity_id'], 'name': a.get('friendly_name') or st['entity_id'], 'state': st.get('state', ''), 'features': _feat(int(a.get('supported_features') or 0))}

@router.get('/players')
async def players():
    sts = await call('GET', '/api/states') or []
    out = [_player(x) for x in sts if str(x.get('entity_id', '')).startswith('media_player.') and x.get('state') != 'unavailable']
    out.sort(key=lambda p: (p['state'] not in ('playing', 'paused'), p['name'].lower()))
    return {'players': out, 'entity': cfg().get('entity', '')}

@router.put('/player')
async def set_player(request: Request):
    """Which HA player the media bar controls (a kitchen-screen choice like the Spotify device, so no PIN)."""
    b = await request.json(); s = need(); s['entity'] = _ent(b.get('entity')); _save(s)
    return {'ok': True, 'entity': s['entity']}

def _ts(v):
    try: return dt.datetime.fromisoformat(str(v).replace('Z', '+00:00')).timestamp()
    except Exception: return None

@router.get('/state')
async def state(entity: str = ''):
    s = need(); e = _ent(entity or s.get('entity', ''))
    st = await call('GET', f'/api/states/{e}', s=s)
    a = st.get('attributes') or {}; p = _player(st)
    pos = a.get('media_position'); up = _ts(a.get('media_position_updated_at'))
    if pos is not None and up and st.get('state') == 'playing': pos = pos + max(0, time.time() - up)
    if pos is not None and a.get('media_duration'): pos = min(float(pos), float(a['media_duration']))
    pic = a.get('entity_picture') or ''
    return {**p, 'title': a.get('media_title', ''), 'artist': a.get('media_artist') or a.get('media_album_artist') or '', 'album': a.get('media_album_name', ''),
            'duration': int(float(a['media_duration']) * 1000) if a.get('media_duration') else 0, 'position': int(float(pos) * 1000) if pos is not None else 0,
            'volume': a.get('volume_level'), 'muted': bool(a.get('is_volume_muted')), 'shuffle': bool(a.get('shuffle')), 'repeat': a.get('repeat') or 'off',
            'art': f'/api/ha/art?entity={e}&v={hashlib.sha1(pic.encode()).hexdigest()[:10]}' if pic else '', 'app': a.get('app_name', ''), 'source': a.get('source', '')}

@router.post('/cmd')
async def cmd(request: Request):
    b = await request.json(); s = need(); e = _ent(b.get('entity') or s.get('entity', ''))
    c = b.get('cmd'); svc = CMDS.get(c)
    if not svc: raise HTTPException(400, 'Unknown command')
    data = {'entity_id': e}; v = b.get('value')
    if c == 'volume': data['volume_level'] = max(0.0, min(1.0, float(v)))
    elif c == 'seek': data['seek_position'] = max(0.0, float(v))
    elif c == 'shuffle': data['shuffle'] = bool(v)
    elif c == 'repeat':
        if v not in ('off', 'all', 'one'): raise HTTPException(400, 'Bad repeat mode')
        data['repeat'] = v
    elif c == 'play_media':
        data.update(media_content_id=str(b.get('id') or ''), media_content_type=str(b.get('type') or 'music'))
        if not data['media_content_id']: raise HTTPException(400, 'Nothing to play')
    await call('POST', f'/api/services/media_player/{svc}', data, s=s)
    return {'ok': True}

async def _img(s, pic):
    """entity_picture / thumbnails: HA-relative paths go to HA with the token; absolute URLs (cover-art CDNs) pass the SSRF guard."""
    if pic.startswith('/'):
        if '..' in pic or not pic.startswith('/api/'): raise HTTPException(404)
        url, h = s['url'] + pic, H(s['token'])
    else:
        if netsafe.check(pic): raise HTTPException(404)
        url, h = pic, {}
    try: r = await client.get(url, headers=h)
    except httpx.HTTPError: raise HTTPException(404)
    if r.status_code != 200 or not r.headers.get('content-type', '').startswith('image/'): raise HTTPException(404)
    return Response(r.content, media_type=r.headers['content-type'], headers={'Cache-Control': 'private, max-age=300'})

@router.get('/art')
async def art(entity: str, v: str = ''):
    s = need(); st = await call('GET', f'/api/states/{_ent(entity)}', s=s)
    pic = (st.get('attributes') or {}).get('entity_picture') or ''
    if not pic: raise HTTPException(404)
    return await _img(s, pic)

_thumbs = {}  # opaque id → thumbnail URL from a browse result (so the browser never sees HA paths or tokens)

@router.get('/thumb/{tid}')
async def thumb(tid: str):
    s = need(); pic = _thumbs.get(tid)
    if not pic: raise HTTPException(404)
    return await _img(s, pic)

def _tid(pic):
    if not pic: return ''
    k = hashlib.sha1(pic.encode()).hexdigest()[:16]
    if len(_thumbs) > 2000: _thumbs.clear()
    _thumbs[k] = pic
    return f'/api/ha/thumb/{k}'

async def _ws(s, msg):
    import websockets
    u = re.sub(r'^http', 'ws', s['url']) + '/api/websocket'
    try:
        async with websockets.connect(u, open_timeout=8, close_timeout=2, max_size=8 * 1024 * 1024) as w:
            hello = json.loads(await w.recv())
            if hello.get('type') == 'auth_required':
                await w.send(json.dumps({'type': 'auth', 'access_token': s['token']}))
                if json.loads(await w.recv()).get('type') != 'auth_ok': raise HTTPException(502, 'Home Assistant rejected the access token.')
            await w.send(json.dumps({'id': 1, **msg}))
            while True:
                r = json.loads(await w.recv())
                if r.get('id') == 1: break
    except HTTPException: raise
    except Exception: raise HTTPException(502, 'Could not reach Home Assistant for browsing.')
    if not r.get('success'): raise HTTPException(502, (r.get('error') or {}).get('message') or 'This player cannot browse media.')
    return r.get('result') or {}

def _node(n):
    return {'title': n.get('title', ''), 'id': n.get('media_content_id', ''), 'type': n.get('media_content_type', ''), 'cls': n.get('media_class', ''),
            'can_play': bool(n.get('can_play')), 'can_expand': bool(n.get('can_expand')), 'thumb': _tid(n.get('thumbnail') or '')}

@router.get('/browse')
async def browse(entity: str = '', id: str = '', type: str = ''):
    s = need(); e = _ent(entity or s.get('entity', ''))
    m = {'type': 'media_player/browse_media', 'entity_id': e}
    if id: m.update(media_content_id=id, media_content_type=type)
    r = await _ws(s, m)
    return {**_node(r), 'children': [_node(c) for c in (r.get('children') or [])[:300]]}
