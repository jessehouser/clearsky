"""Proxy to Frigate using a dedicated viewer account, so the kiosk never needs a Frigate login.
v=55: the connection can be set in Settings ("Connect Frigate"): address and user in the DB setting 'frigate', password in the
encrypted secrets store ('frigate_password'). FRIGATE_URL / FRIGATE_USER / FRIGATE_PASSWORD in the env file take precedence,
field by field. No default address."""
import os, ssl, time, asyncio, hashlib
import httpx
from . import db, secretbox

_state = {'token': None, 't': 0, 'sig': None}
_lock = asyncio.Lock()
client = httpx.AsyncClient(verify=False, timeout=15)

def _env(k): return os.environ.get(k, '').strip()

def saved():
    v = db.get_setting('frigate'); return v if isinstance(v, dict) else {}

def cfg():
    """Effective connection: env wins over the DB, field by field."""
    s = saved()
    pw = _env('FRIGATE_PASSWORD')
    if not pw:
        sp = secretbox.get('frigate_password'); pw = sp if isinstance(sp, str) else ''
    return {'url': (_env('FRIGATE_URL') or str(s.get('url') or '')).rstrip('/'), 'user': _env('FRIGATE_USER') or str(s.get('user') or ''), 'password': pw}

def status():
    """What Settings may show: never the password, only whether one is set and which fields the env file locks."""
    c = cfg()
    return {'url': c['url'], 'user': c['user'], 'has_password': bool(c['password']), 'configured': bool(c['url'] and c['user'] and c['password']),
            'env': {'url': bool(_env('FRIGATE_URL')), 'user': bool(_env('FRIGATE_USER')), 'password': bool(_env('FRIGATE_PASSWORD'))}}

def configured():
    c = cfg(); return bool(c['url'] and c['user'] and c['password'])

def _sig(c): return hashlib.sha256(f"{c['url']}\0{c['user']}\0{c['password']}".encode()).hexdigest()

def reset(): _state.update(token=None, t=0, sig=None)

async def login(url, user, password, cl=None):
    """Log in and return the frigate_token cookie (raises RuntimeError with a plain reason)."""
    r = await (cl or client).post(url + '/api/login', json={'user': user, 'password': password})
    tok = r.cookies.get('frigate_token')
    if r.status_code != 200 or not tok:
        raise RuntimeError(f'Frigate login failed ({r.status_code})')
    return tok

async def token(force=False):
    async with _lock:
        c = cfg(); sg = _sig(c)
        if _state['token'] and not force and _state['sig'] == sg and time.time() - _state['t'] < 6 * 3600:
            return _state['token']
        tok = await login(c['url'], c['user'], c['password'])
        _state.update(token=tok, t=time.time(), sig=sg)
        return tok

def _url(): return cfg()['url']

async def get(path, params=None):
    for attempt in (0, 1):
        tok = await token(force=attempt == 1)
        r = await client.get(_url() + path, params=params, cookies={'frigate_token': tok})
        if r.status_code != 401:
            return r
    return r

async def ws_relay(client_ws, src, go2rtc=''):
    import websockets
    ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
    if go2rtc:  # bundled go2rtc (no auth; reachable only on the Compose-internal network)
        wsurl = go2rtc.replace('https://', 'wss://').replace('http://', 'ws://') + '/api/ws?src=' + src; hdr = {}
    else:
        tok = await token()
        wsurl = _url().replace('https://', 'wss://').replace('http://', 'ws://') + '/live/mse/api/ws?src=' + src; hdr = {'Cookie': f'frigate_token={tok}'}
    async with websockets.connect(wsurl, ssl=ctx if wsurl.startswith('wss') else None,
                                  additional_headers=hdr, max_size=None, open_timeout=10) as up:
        async def down():
            async for m in up:
                if isinstance(m, bytes): await client_ws.send_bytes(m)
                else: await client_ws.send_text(m)
        async def upl():
            while True:
                m = await client_ws.receive()
                if m.get('type') == 'websocket.disconnect': return
                if m.get('text') is not None: await up.send(m['text'])
                elif m.get('bytes') is not None: await up.send(m['bytes'])
        tasks = [asyncio.create_task(down()), asyncio.create_task(upl())]
        done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for t in pending: t.cancel()

async def mjpeg(cam, height, fps):
    """Yield Frigate's MJPEG stream (built from the detect stream) chunk by chunk."""
    for attempt in (0, 1):
        tok = await token(force=attempt == 1)
        req = client.build_request('GET', f'{_url()}/api/{cam}', params={'fps': fps, 'height': height},
                                   cookies={'frigate_token': tok}, timeout=httpx.Timeout(15, read=30))
        r = await client.send(req, stream=True)
        if r.status_code == 401:
            await r.aclose(); continue
        return r
    return r
