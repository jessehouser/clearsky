"""Home-network-only guard (pure ASGI, covers every route incl. static files and websockets).

Allowed: direct LAN/loopback peers, and tunnel requests (cloudflared host) whose CF-Connecting-IP is
the home's current WAN IP (v4, or same /64 for v6) or on the static allowlist. Everything else gets 403.
Peer address: the socket peer, or X-Hub-Peer when HUB_TRUST_PEER_HEADER is on (a local nginx overwrites it with $remote_addr).
Modes (HUB_NETGUARD, else Settings): lan (default) or off. HUB_ALLOW_CIDRS adds allowed client networks (e.g. a VPN).
Also caps request bodies at HUB_MAX_BODY_MB (the job nginx used to do).
"""
import html, ipaddress, json, logging, os, threading, time
import httpx
from . import config, db, pin

log = logging.getLogger('hub.netguard')
TUNNELS = config.TUNNEL_IPS  # HUB_TUNNEL_IPS: trusted tunnel/proxy hosts; none by default
PRIV = [ipaddress.ip_network(n) for n in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8', '169.254.0.0/16', '::1/128', 'fc00::/7', 'fe80::/10')]
ALLOW_NETS = []
for _c in config.ALLOW_CIDRS:
    try: ALLOW_NETS.append(ipaddress.ip_network(_c, strict=False))
    except ValueError: log.warning('ignoring bad HUB_ALLOW_CIDRS entry %r', _c)
MAX_BODY = config.MAX_BODY_MB * 1024 * 1024
PAGE = ('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>' + config.APP_NAME + '</title>'
        '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1020;color:#e8ecf8;font:18px system-ui,sans-serif;text-align:center">'
        '<div style="max-width:460px;padding:24px"><div style="font-size:56px">🏠</div><h1 style="font-size:24px;margin:12px 0">' + config.APP_NAME + ' is only available on the home network</h1>'
        '<p style="opacity:.7;margin:0">Connect to the home Wi-Fi or network and try again.</p>'
        '<p style="opacity:.5;font-size:14px;margin-top:20px">Your address: {ip}<br>To allow it, add its network to HUB_ALLOW_CIDRS (or set HUB_NETGUARD=off) and restart.</p></div>')


class WanIP:
    def __init__(self):
        self.v4 = set(); self.v6 = set(); self.prev = {}; self.static = set(); self.t = 0
        try:
            c = db.get_setting('netguard') or {}
        except Exception:
            c = {}
        self.cfg_static = c.get('allow') or []
        for ip in c.get('last') or []:
            self._add(ip)
        for ip in [x for x in os.environ.get('HUB_ALLOW_IPS', '').split(',') if x.strip()] + list(self.cfg_static):
            self.static.add(ip.strip())

    def _add(self, ip):
        try:
            a = ipaddress.ip_address(ip)
        except ValueError:
            return
        (self.v6 if a.version == 6 else self.v4).add(str(a) if a.version == 4 else str(ipaddress.ip_network(ip + '/64', strict=False)))

    @staticmethod
    def _get(url, parse=None):
        try:
            r = httpx.get(url, timeout=6, follow_redirects=True)
            t = r.text.strip()
            if parse:
                t = dict(l.split('=', 1) for l in t.splitlines() if '=' in l).get(parse, '')
            ipaddress.ip_address(t)
            return t
        except Exception:
            return None

    def refresh(self):
        a = self._get('https://1.1.1.1/cdn-cgi/trace', 'ip'); b = self._get('https://api.ipify.org')
        got = [x for x in (a, b) if x and ipaddress.ip_address(x).version == 4]
        new4 = set(got) if len(set(got)) == 1 else (set(got[:1]) if got else set())  # disagree -> first source wins
        v6 = [x for x in (self._get('https://api6.ipify.org'), ) if x and ipaddress.ip_address(x).version == 6]
        if new4 and new4 != self.v4:
            if self.v4:
                log.info('wan ip changed %s -> %s', ','.join(self.v4), ','.join(new4))
                for x in self.v4: self.prev[x] = time.time()   # old value stays valid for 30 min
            self.v4 = new4
        if v6:
            self.v6 = {str(ipaddress.ip_network(v6[0] + '/64', strict=False))}
        self.t = time.time()
        try:
            db.set_setting('netguard', {'allow': self.cfg_static, 'last': sorted(self.v4) + sorted(self.v6)})
        except Exception:
            pass

    def ok(self, ip):
        try:
            a = ipaddress.ip_address(ip.strip())
        except ValueError:
            return False
        if str(a) in self.static or ip.strip() in self.static:
            return True
        if a.version == 4:
            if str(a) in self.v4: return True
            t = self.prev.get(str(a)); return bool(t and time.time() - t < 1800)
        return str(ipaddress.ip_network(str(a) + '/64', strict=False)) in self.v6

    def loop(self):
        while True:
            try: self.refresh()
            except Exception as e: log.warning('wan refresh failed: %s', e)
            time.sleep(300)


WAN = WanIP()


def start():
    if not TUNNELS or config.NETGUARD == 'off': return  # the WAN-IP lookups only matter for tunnel requests; with no tunnel configured they never run
    threading.Thread(target=WAN.loop, daemon=True).start()


def is_private(ip):
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return False
    return any(a in n for n in PRIV)


_seen = {}


def decide(peer, cf):
    """Returns (allowed, reason)."""
    if config.NETGUARD == 'off': return True, 'off'
    if peer in TUNNELS:
        if not cf: return False, 'tunnel-no-cf-ip'
        return (True, 'tunnel-home') if WAN.ok(cf) else (False, 'tunnel-foreign')
    if is_private(peer): return True, 'lan'
    try:
        a = ipaddress.ip_address(peer)
        if any(a in n for n in ALLOW_NETS): return True, 'allow-cidr'
    except ValueError: pass
    return False, 'foreign-peer'


def peer_of(scope, h):
    sock = ((scope.get('client') or ('',))[0] or '').strip()
    if config.TRUST_PEER_HEADER and h.get('x-hub-peer'): return h['x-hub-peer'].strip()
    return sock


async def _too_big(send):
    body = json.dumps({'error': f'Upload too large (limit {config.MAX_BODY_MB} MB)'}).encode()
    await send({'type': 'http.response.start', 'status': 413, 'headers': [(b'content-type', b'application/json'), (b'content-length', str(len(body)).encode())]})
    await send({'type': 'http.response.body', 'body': body})


class Guard:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] not in ('http', 'websocket'):
            return await self.app(scope, receive, send)
        h = {k.decode().lower(): v.decode('latin-1') for k, v in scope['headers']}
        peer = peer_of(scope, h)
        cf = (h.get('cf-connecting-ip') or '').strip()
        ok, why = decide(peer, cf)
        if ok:
            pin.CLIENT.set(cf if why == 'tunnel-home' else peer)
            if scope['type'] == 'http':
                try: n = int(h.get('content-length') or 0)
                except ValueError: n = 0
                if n > MAX_BODY: return await _too_big(send)
                if 'chunked' in h.get('transfer-encoding', '').lower():
                    seen = [0]; inner = receive
                    async def receive():
                        m = await inner()
                        seen[0] += len(m.get('body', b''))
                        if seen[0] > MAX_BODY: raise RuntimeError('request body over limit')
                        return m
            return await self.app(scope, receive, send)
        k = (peer, cf); now = time.time()
        if now - _seen.get(k, 0) > 60:
            _seen[k] = now
            if len(_seen) > 500: _seen.clear()
            log.warning('BLOCK %s peer=%s cf=%s %s %s', why, peer, cf or '-', scope.get('method', 'WS'), scope.get('path', '')[:80])
        if scope['type'] == 'websocket':
            await receive(); return await send({'type': 'websocket.close', 'code': 1008})
        api = scope.get('path', '').startswith('/api/')
        body = json.dumps({'error': config.APP_NAME + ' is only available on the home network'}).encode() if api else PAGE.replace('{ip}', html.escape(cf if peer in TUNNELS and cf else peer or 'unknown')).encode()
        await send({'type': 'http.response.start', 'status': 403, 'headers': [
            (b'content-type', b'application/json' if api else b'text/html; charset=utf-8'),
            (b'cache-control', b'no-store'), (b'content-length', str(len(body)).encode())]})
        await send({'type': 'http.response.body', 'body': body})
