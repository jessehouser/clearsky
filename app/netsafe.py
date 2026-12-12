"""Safe outbound fetches for integrations (v=57): calendar feeds, CalDAV servers and (later) media servers. Every hop is re-checked
after DNS (loopback, link-local, metadata and the hub's own web port are refused; home-network and internet addresses are both fine),
at most 3 redirects with the login kept only on the same host, a size cap, and error messages that never echo the URL or login."""
import socket, ipaddress, httpx
from urllib.parse import urljoin, urlsplit, urlunsplit
from . import camcfg

MAX_BYTES = 8_000_000
UA = 'Clearsky/1.0 (+calendar)'

class NetError(Exception): pass

def check(url):
    """Error text or None. Query strings may carry tokens here (a private feed link is itself the secret), so only scheme/host/port/path
    are checked by camcfg's rules; the host is then resolved and every address re-checked."""
    try: p = urlsplit(url)
    except ValueError: return 'Not a valid address'
    if p.scheme not in ('http', 'https'): return 'Use an https:// (or http://) address'
    if p.username is not None or p.password is not None: return 'No usernames or passwords in the address. Use the login boxes.'
    e, _ = camcfg.url_check(urlunsplit((p.scheme, p.netloc, p.path, '', '')))
    if e: return e.replace('camera address', 'server address').replace('camera', 'server')
    host = p.hostname.rstrip('.'); port = p.port or (443 if p.scheme == 'https' else 80)
    try: ipaddress.ip_address(host); return None
    except ValueError: pass
    try: infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError: return 'That server name could not be found'
    for i in infos:
        ip = ipaddress.ip_address(i[4][0].split('%')[0]); e = camcfg._ip_problem(ip)
        if e: return e
        if ip in camcfg.own_addresses() and port in camcfg.HUB_PORTS: return 'That is this hub’s own address'
    return None

def norm_url(u):
    u = (u or '').strip()
    if u.lower().startswith('webcal://'): u = 'https://' + u[9:]
    return u

def request(method, url, auth=None, headers=None, content=None, cap=MAX_BYTES, timeout=25, what='server'):
    """Returns (status, headers, body bytes, final_url). Raises NetError with a plain reason. 304 is returned, not raised."""
    host0 = urlsplit(url).hostname
    h = {'User-Agent': UA, **(headers or {})}
    with httpx.Client(timeout=httpx.Timeout(timeout, connect=10), follow_redirects=False) as c:
        for hop in range(4):
            e = check(url)
            if e: raise NetError(e)
            a = httpx.BasicAuth(*auth) if auth and urlsplit(url).hostname == host0 else None
            try:
                with c.stream(method, url, headers=h, content=content, auth=a) as r:
                    if r.status_code in (301, 302, 303, 307, 308) and r.headers.get('location'):
                        if hop == 3: raise NetError(f'The {what} redirected too many times')
                        url = urljoin(url, r.headers['location'])
                        if r.status_code == 303: method, content = 'GET', None
                        continue
                    buf = bytearray()
                    for ch in r.iter_raw() if r.status_code == 304 else r.iter_bytes():
                        buf += ch
                        if len(buf) > cap: raise NetError(f'The {what} sent too much data')
                    return r.status_code, r.headers, bytes(buf), url
            except httpx.TimeoutException: raise NetError(f'The {what} did not answer in time')
            except httpx.HTTPError as ex:
                if 'CERTIFICATE' in str(ex).upper() or 'SSL' in str(ex).upper(): raise NetError(f'The {what}’s security certificate was not accepted')
                raise NetError(f'Could not reach the {what}')
    raise NetError(f'The {what} redirected too many times')

def status_error(code, what='server', login=False):
    if code in (401, 403): return f'The {what} refused the login (check the username and password)' if login else f'The {what} needs a login, or the link is no longer valid'
    if code == 404: return f'Nothing found at that address (check the link)'
    if code == 429: return f'The {what} asked us to slow down. Try again later'
    return f'The {what} answered with an error ({code})'
