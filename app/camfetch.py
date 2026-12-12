"""Fetching custom camera URLs safely (v=55): every hop is re-checked after DNS (camcfg.guard), at most 3 redirects (login only
kept on the same host), digest or basic auth from the encrypted store, size caps, and errors that never echo the URL."""
import base64, httpx
from urllib.parse import urljoin, urlsplit
from . import camcfg, secretbox

MAX_IMG = 6_000_000
client = httpx.AsyncClient(verify=False, timeout=httpx.Timeout(10, read=30), follow_redirects=False)

class CamError(Exception): pass

def creds_for(cid):
    v = secretbox.get('camera:' + cid)
    return (v.get('user', ''), v.get('password', '')) if isinstance(v, dict) and v.get('password') else None

async def _send(url, creds, stream):
    r = await client.send(client.build_request('GET', url), stream=True, auth=httpx.DigestAuth(*creds) if creds else None)
    if creds and r.status_code == 401 and r.headers.get('www-authenticate', '').lower().startswith('basic'):
        await r.aclose()
        r = await client.send(client.build_request('GET', url, headers={'Authorization': 'Basic ' + base64.b64encode(f'{creds[0]}:{creds[1]}'.encode()).decode()}), stream=True)
    return r

async def open_url(url, creds=None):
    """Streaming response (caller must aclose) with status 200, or CamError with a plain reason. Returns (response, warning)."""
    host0 = urlsplit(url).hostname; warn = None
    for hop in range(4):
        e, w = await camcfg.guard(url)
        if e: raise CamError(e)
        warn = warn or w
        try: r = await _send(url, creds if urlsplit(url).hostname == host0 else None, True)
        except httpx.TimeoutException: raise CamError('The camera did not answer in time')
        except httpx.HTTPError: raise CamError('Could not reach the camera')
        if r.status_code in (301, 302, 303, 307, 308) and r.headers.get('location') and hop < 3:
            await r.aclose(); url = urljoin(url, r.headers['location']); continue
        if r.status_code == 200: return r, warn
        await r.aclose()
        if r.status_code in (301, 302, 303, 307, 308): raise CamError('The camera redirected too many times')
        if r.status_code in (401, 403): raise CamError('The camera refused the login (check the username and password)' if creds else 'The camera needs a login (add a username and password)')
        if r.status_code == 404: raise CamError('The camera has no picture at that path (check the URL)')
        raise CamError(f'The camera answered with an error ({r.status_code})')
    raise CamError('The camera redirected too many times')

async def read_capped(r, cap=MAX_IMG):
    buf = bytearray()
    async for ch in r.aiter_raw():
        buf += ch
        if len(buf) > cap: raise CamError('The picture is too large')
    return bytes(buf)

async def snapshot(url, creds=None):
    """(jpeg/png bytes, content type, warning)."""
    r, w = await open_url(url, creds)
    try:
        ct = r.headers.get('content-type', '').split(';')[0].strip()
        if not ct.startswith('image/'): raise CamError('That address did not return a picture')
        return await read_capped(r), ct, w
    finally: await r.aclose()

async def first_frame(url, creds=None):
    """First JPEG frame of an MJPEG stream (or a plain image), capped."""
    r, w = await open_url(url, creds)
    try:
        ct = r.headers.get('content-type', '').lower()
        if ct.startswith('image/'): return await read_capped(r), ct.split(';')[0], w
        if 'multipart' not in ct: raise CamError('That address is not an MJPEG video stream')
        buf = bytearray()
        async for ch in r.aiter_raw():
            buf += ch
            a = buf.find(b'\xff\xd8')
            if a >= 0:
                b = buf.find(b'\xff\xd9', a + 2)
                if b > 0: return bytes(buf[a:b + 2]), 'image/jpeg', w
            if len(buf) > MAX_IMG: break
        raise CamError('No video frame arrived from the camera')
    finally: await r.aclose()

def jpeg_size(b):
    """(width, height) from a JPEG's SOF marker, or (0, 0)."""
    i = 2
    try:
        while i < len(b) - 9:
            if b[i] != 0xFF: i += 1; continue
            m = b[i + 1]
            if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                return int.from_bytes(b[i + 7:i + 9], 'big'), int.from_bytes(b[i + 5:i + 7], 'big')
            if m in (0xD8, 0x01) or 0xD0 <= m <= 0xD7: i += 2; continue
            i += 2 + int.from_bytes(b[i + 2:i + 4], 'big')
    except Exception: pass
    return 0, 0

def png_size(b):
    return (int.from_bytes(b[16:20], 'big'), int.from_bytes(b[20:24], 'big')) if b[:8] == b'\x89PNG\r\n\x1a\n' else (0, 0)
