"""Plex music proxy. The Plex token stays server-side (database settings); the browser only ever talks to /api/plex/*."""
import re, uuid, urllib.parse, asyncio, shutil
import httpx
from fastapi import APIRouter, HTTPException, Request, Header
from fastapi.responses import Response, StreamingResponse
from . import config, db, secretbox, netsafe
from . import pin as pinmod

router = APIRouter(prefix='/api/plex')
PRODUCT = config.APP_NAME
client = httpx.AsyncClient(timeout=httpx.Timeout(20, read=60))

def cfg():
    """Plex settings. v=58: the token lives in the encrypted store ('plex_token'); the 'plex' setting keeps only public fields."""
    s = db.get_setting('plex') or {}
    if s.get('token'):  # migrate a plain-text token once
        secretbox.put('plex_token', {'token': s.pop('token')}); _save(s)
    if not s.get('client_id'):
        s['client_id'] = config.APP_NAME.lower().replace(' ', '') + '-' + uuid.uuid4().hex
        _save(s)
    s.setdefault('url', config.PLEX_URL)  # HUB_PLEX_URL; empty until linked (then found through plex.tv) or picked
    t = (secretbox.get('plex_token') or {}).get('token')
    if t: s['token'] = t
    return s

def _save(s):
    s = dict(s); t = s.pop('token', None)
    if t: secretbox.put('plex_token', {'token': t})
    if s.get('url') == config.PLEX_URL and not (db.get_setting('plex') or {}).get('url'): s.pop('url', None)
    db.set_setting('plex', s)

def _need_pin(pin):
    pinmod.require(pin)

def hdrs(s, token=True):
    h = {'Accept': 'application/json', 'X-Plex-Product': PRODUCT, 'X-Plex-Client-Identifier': s['client_id'],
         'X-Plex-Device-Name': config.APP_NAME + ' kitchen', 'X-Plex-Platform': 'Chrome', 'X-Plex-Version': '1.0'}
    if token and s.get('token'): h['X-Plex-Token'] = s['token']
    return h

def need():
    s = cfg()
    if not s.get('token'): raise HTTPException(409, 'Plex is not linked yet (Settings → Music).')
    return s

async def pget(path, params=None, start=None, size=None):
    s = need(); h = hdrs(s)
    if start is not None: h.update({'X-Plex-Container-Start': str(start), 'X-Plex-Container-Size': str(size or 100)})
    r = await client.get(s['url'] + path, params=params, headers=h)
    if r.status_code == 401: raise HTTPException(502, 'Plex rejected the token. Re-link Plex in Settings.')
    if r.status_code >= 400: raise HTTPException(502, f'Plex returned {r.status_code}')
    return r.json().get('MediaContainer', {})

def thumb(path):
    return f"/api/plex/thumb?path={urllib.parse.quote(path, safe='')}" if path else ''

def item(m):
    t = m.get('type')
    o = {'key': m.get('ratingKey'), 'type': t, 'title': m.get('title', ''), 'thumb': thumb(m.get('thumb') or m.get('parentThumb') or m.get('grandparentThumb') or m.get('composite')),
         'year': m.get('year'), 'count': m.get('leafCount') or m.get('childCount')}
    if t == 'album': o['artist'] = m.get('parentTitle', '')
    if t == 'track':
        media = (m.get('Media') or [{}])[0]; part = (media.get('Part') or [{}])[0]
        fname = re.split(r'[\\/]', part.get('file') or '')[-1]
        # Plex could not read the file (e.g. a failed download holding only tags/cover art): no codec, no duration
        playable = bool(part.get('key') and (media.get('audioCodec') or media.get('duration') or part.get('duration')))
        o.update(artist=m.get('originalTitle') or m.get('grandparentTitle', ''), album=m.get('parentTitle', ''),
                 albumKey=m.get('parentRatingKey'), index=m.get('index'),
                 disc=m.get('parentIndex'), duration=m.get('duration') or media.get('duration'), codec=media.get('audioCodec', ''),
                 container=part.get('container') or media.get('container', ''), part=part.get('key', ''), playable=playable,
                 file=fname, thumb=thumb(m.get('parentThumb') or m.get('thumb') or m.get('grandparentThumb')))
        if not o['title']: o['title'] = re.sub(r'\.[A-Za-z0-9]{2,4}$', '', fname) or 'Untitled track'
    if t == 'playlist': o.update(duration=m.get('duration'), count=m.get('leafCount'))
    return o

# ---------- linking (Plex PIN flow: the user enters a code at plex.tv/link) ----------
@router.get('/status')
async def status():
    s = cfg(); out = {'linked': bool(s.get('token')), 'account': s.get('account', ''), 'server': s.get('server_name', ''), 'url': s['url'], 'libraries': list(s.get('libraries') or [])}
    return out

@router.post('/link/start')
async def link_start():
    s = cfg()
    r = await client.post('https://plex.tv/api/v2/pins', headers=hdrs(s, False), params={'strong': 'false'})
    if r.status_code >= 400: raise HTTPException(502, f'plex.tv returned {r.status_code}')
    j = r.json(); s['pin_id'] = j['id']; _save(s)
    return {'code': j['code'], 'link': 'https://plex.tv/link', 'expires': j.get('expiresIn')}

@router.get('/link/poll')
async def link_poll():
    s = cfg()
    if not s.get('pin_id'): return {'linked': bool(s.get('token'))}
    r = await client.get(f"https://plex.tv/api/v2/pins/{s['pin_id']}", headers=hdrs(s, False))
    if r.status_code == 404: s.pop('pin_id', None); _save(s); raise HTTPException(410, 'Code expired. Start again.')
    tok = r.json().get('authToken')
    if not tok: return {'linked': False}
    s2 = dict(s, token=tok)
    if not s.get('url'):  # no server address yet: find one through plex.tv (the user's own servers, local connections first)
        found = [x for x in await discover(tok, s) if x['reachable']]
        if not found: raise HTTPException(502, 'Linked, but no Plex server answered on this network. Pick one in Settings → Music.')
        s['url'] = s2['url'] = found[0]['reachable']
    # verify against the server before saving
    v = await client.get(s['url'] + '/library/sections', headers=hdrs(s2))
    if v.status_code != 200: raise HTTPException(502, f'Linked, but the Plex server refused the token ({v.status_code}).')
    u = await client.get('https://plex.tv/api/v2/user', headers=hdrs(s2))
    ident = await client.get(s['url'] + '/', headers=hdrs(s2))
    s.update(token=tok, account=(u.json().get('username') if u.status_code == 200 else ''), server_name=ident.json().get('MediaContainer', {}).get('friendlyName', '') if ident.status_code == 200 else '')
    s.pop('pin_id', None); _save(s)
    return {'linked': True, 'account': s['account']}

@router.post('/unlink')
async def unlink():
    s = cfg(); s.pop('token', None); s.pop('account', None); secretbox.delete('plex_token'); _save(s); return {'ok': True}

# ---------- library ----------
async def _all_sections():
    mc = await pget('/library/sections')
    return [{'key': str(d['key']), 'title': d.get('title', ''), 'type': d.get('type', '')} for d in mc.get('Directory', [])]

@router.get('/libraries')
async def libraries():
    s = cfg()
    all_s = await _all_sections()
    saved = [str(k) for k in (s.get('libraries') or []) if str(k).strip()]
    if saved:
        sel = set(saved)
    else:
        sel = {x['key'] for x in all_s if x['type'] == 'artist'}
    out = [{**x, 'selected': x['key'] in sel} for x in all_s]
    return {'libraries': out, 'selected': [x['key'] for x in out if x['selected']], 'customized': bool(saved)}

@router.put('/libraries')
async def set_libraries(request: Request):
    b = await request.json()
    libs = b.get('libraries')
    if not isinstance(libs, list):
        raise HTTPException(400, 'libraries must be a list')
    clean = [str(k).strip() for k in libs if str(k).strip()]
    s = cfg()
    if clean:
        s['libraries'] = clean
    else:
        s.pop('libraries', None)
    _save(s)
    return {'ok': True, 'libraries': s.get('libraries') or []}

@router.get('/sections')
async def sections():
    all_s = await _all_sections()
    keys, _ = await _selected_keys()
    return [x for x in all_s if x['key'] in keys]

async def _selected_keys():
    """Effective library selection: saved IDs, else the default (music / artist-type libraries)."""
    all_s = await _all_sections()
    saved = [str(k) for k in (cfg().get('libraries') or []) if str(k).strip()]
    if saved:
        return {x['key'] for x in all_s if x['key'] in saved}, True
    return {x['key'] for x in all_s if x['type'] == 'artist'}, False

async def _section(section):
    secs = await sections()
    if section:
        if str(section) not in {str(x['key']) for x in secs}: raise HTTPException(404, 'That library is not included in Clearsky.')
        return section
    if not secs: raise HTTPException(404, 'No library found on the Plex server.')
    return secs[0]['key']

@router.get('/artists')
async def artists(section: str = '', start: int = 0, size: int = 120):
    if section: section = await _section(section)
    if section:
        mc = await pget(f'/library/sections/{section}/all', {'type': 8, 'sort': 'titleSort'}, start, size)
        return {'items': [item(m) for m in mc.get('Metadata', [])], 'total': mc.get('totalSize', mc.get('size', 0)), 'section': section}
    secs = await sections()
    if not secs: raise HTTPException(404, 'No library found on the Plex server.')
    if len(secs) == 1:
        sec = secs[0]
        params = {'type': 8, 'sort': 'titleSort'} if sec.get('type') == 'artist' else {'sort': 'titleSort'}
        mc = await pget(f"/library/sections/{sec['key']}/all", params, start, size)
        return {'items': [item(m) for m in mc.get('Metadata', [])], 'total': mc.get('totalSize', mc.get('size', 0)), 'section': sec['key']}
    all_items, total = [], 0
    for sec in secs:
        params = {'type': 8, 'sort': 'titleSort'} if sec.get('type') == 'artist' else {'sort': 'titleSort'}
        mc = await pget(f"/library/sections/{sec['key']}/all", params, 0, size)
        all_items.extend(item(m) for m in mc.get('Metadata', []))
        total += mc.get('totalSize', mc.get('size', 0))
    return {'items': all_items[start:start + size], 'total': total, 'section': secs[0]['key']}

@router.get('/albums')
async def albums(section: str = '', start: int = 0, size: int = 120, sort: str = 'artist.titleSort,year,titleSort'):
    # default: album artist (Plex titleSort: case-insensitive, ignores leading The/A), then year oldest-first, then album title; sorted by Plex so paging stays correct
    allowed = ('artist.titleSort,year,titleSort', 'artist.titleSort,album.titleSort', 'titleSort', 'addedAt:desc', 'year:desc', 'artist.titleSort')
    sort = sort if sort in allowed else 'artist.titleSort,year,titleSort'
    if section: section = await _section(section)
    if section:
        mc = await pget(f'/library/sections/{section}/all', {'type': 9, 'sort': sort}, start, size)
        return {'items': [item(m) for m in mc.get('Metadata', [])], 'total': mc.get('totalSize', mc.get('size', 0)), 'section': section}
    secs = await sections()
    if not secs: raise HTTPException(404, 'No library found on the Plex server.')
    if len(secs) == 1:
        sec = secs[0]
        params = {'type': 9, 'sort': sort} if sec.get('type') == 'artist' else {'sort': 'titleSort'}
        mc = await pget(f"/library/sections/{sec['key']}/all", params, start, size)
        return {'items': [item(m) for m in mc.get('Metadata', [])], 'total': mc.get('totalSize', mc.get('size', 0)), 'section': sec['key']}
    all_items, total = [], 0
    for sec in secs:
        params = {'type': 9, 'sort': sort} if sec.get('type') == 'artist' else {'sort': 'titleSort'}
        mc = await pget(f"/library/sections/{sec['key']}/all", params, 0, size)
        all_items.extend(item(m) for m in mc.get('Metadata', []))
        total += mc.get('totalSize', mc.get('size', 0))
    return {'items': all_items[start:start + size], 'total': total, 'section': secs[0]['key']}

@router.get('/children/{key}')
async def children(key: int):
    meta = (await pget(f'/library/metadata/{key}')).get('Metadata', [{}])[0]
    mc = await pget(f'/library/metadata/{key}/children')
    items = [item(m) for m in mc.get('Metadata', [])]
    if meta.get('type') == 'album':  # disc, then track number; unreadable files (no index) last
        items.sort(key=lambda t: (not t.get('playable', True), t.get('disc') or 1, t.get('index') or 9999, t['title'].lower()))
    return {'parent': item(meta), 'items': items}

@router.get('/artist-tracks/{key}')
async def artist_tracks(key: int):
    mc = await pget(f'/library/metadata/{key}/allLeaves')
    return {'items': [item(m) for m in mc.get('Metadata', [])]}


@router.get('/shuffle-tracks')
async def shuffle_tracks(section: str = '', size: int = 80):
    """Random playable tracks from the music library (Plex sort=random). Unreadable/no-audio files are dropped."""
    size = max(1, min(int(size), 200))
    sec = await _section(section)
    mc = await pget(f'/library/sections/{sec}/all', {'type': 10, 'sort': 'random'}, start=0, size=min(200, size + 40))
    items = [x for x in (item(m) for m in mc.get('Metadata') or []) if x.get('playable') is not False]
    total = mc.get('totalSize', mc.get('size', 0))
    return {'items': items[:size], 'total': total, 'section': sec, 'more': total > len(items[:size])}

@router.get('/playlists')
async def playlists():
    mc = await pget('/playlists', {'playlistType': 'audio'})
    return [item(m) for m in mc.get('Metadata', [])]

@router.get('/playlist/{key}')
async def playlist(key: int):
    meta = (await pget(f'/playlists/{key}')).get('Metadata', [{}])[0]
    mc = await pget(f'/playlists/{key}/items')
    return {'parent': item(meta), 'items': [item(m) for m in mc.get('Metadata', []) if m.get('type') == 'track']}

@router.get('/search')
async def search(q: str, section: str = ''):
    sec = await _section(section)
    out = {'artist': [], 'album': [], 'track': []}
    mc = await pget('/hubs/search', {'query': q, 'limit': 20, 'sectionId': sec})
    for hub in mc.get('Hub', []):
        if hub.get('type') in out:
            out[hub['type']] = [item(m) for m in hub.get('Metadata', [])]
    return out

@router.get('/thumb')
async def thumb_proxy(path: str, w: int = 300):
    if not re.match(r'^/(library|playlists)/', path): raise HTTPException(400)
    s = need(); w = max(60, min(w, 1000))
    r = await client.get(s['url'] + '/photo/:/transcode', params={'url': path, 'width': w, 'height': w, 'minSize': 1, 'upscale': 1}, headers=hdrs(s))
    if r.status_code != 200: raise HTTPException(404)
    return Response(r.content, media_type=r.headers.get('content-type', 'image/jpeg'), headers={'Cache-Control': 'public, max-age=86400'})

async def _relay(url, params, headers, request):
    h = dict(headers)
    if request.headers.get('range'): h['Range'] = request.headers['range']
    req = client.build_request('GET', url, params=params, headers=h, timeout=httpx.Timeout(20, read=300))
    r = await client.send(req, stream=True)
    if r.status_code >= 400:
        await r.aclose(); raise HTTPException(502, f'Plex returned {r.status_code}')
    out_h = {k: v for k, v in r.headers.items() if k.lower() in ('content-type', 'content-length', 'content-range', 'accept-ranges')}
    out_h['Cache-Control'] = 'no-store'
    async def body():
        try:
            async for c in r.aiter_raw(): yield c
        finally:
            await r.aclose()
    return StreamingResponse(body(), status_code=r.status_code, headers=out_h)

@router.get('/direct/{key}')
async def direct(key: int, request: Request):
    """Direct play: the original file, with Range support."""
    meta = (await pget(f'/library/metadata/{key}')).get('Metadata', [{}])[0]
    part = ((meta.get('Media') or [{}])[0].get('Part') or [{}])[0].get('key')
    if not part or not part.startswith('/library/parts/'): raise HTTPException(404)
    s = need(); h = hdrs(s); h.pop('Accept', None)
    return await _relay(s['url'] + part, None, h, request)

@router.get('/transcode/{key}')
async def transcode(key: int, request: Request, offset: int = 0):
    """Plex universal transcode to MP3 (320k) for codecs the browser can't play.
    Plex's music start.mp3 rejects an offset query (HTTP 400), so mid-track seeks
    are done here with ffmpeg (-ss after input) on a server-side stream of the original part."""
    s = need(); h = hdrs(s); h.pop('Accept', None)
    offset = max(0, int(offset))
    if offset:
        return await _ffmpeg_offset(key, offset, s, h)
    params = {'path': f'/library/metadata/{key}', 'mediaIndex': 0, 'partIndex': 0, 'protocol': 'http',
              'directPlay': 0, 'directStream': 0, 'directStreamAudio': 0, 'hasMDE': 1, 'musicBitrate': 320, 'maxAudioBitrate': 320,
              'session': uuid.uuid4().hex, 'X-Plex-Session-Identifier': uuid.uuid4().hex}
    return await _relay(s['url'] + '/music/:/transcode/universal/start.mp3', params, h, request)

async def _ffmpeg_offset(key: int, offset: int, s, headers):
    if not shutil.which('ffmpeg'):
        raise HTTPException(501, 'Seek on transcoded tracks needs ffmpeg on the hub.')
    meta = (await pget(f'/library/metadata/{key}')).get('Metadata', [{}])[0]
    part = ((meta.get('Media') or [{}])[0].get('Part') or [{}])[0].get('key')
    if not part or not part.startswith('/library/parts/'): raise HTTPException(404)
    h = dict(headers)
    src = s['url'] + part
    proc = await asyncio.create_subprocess_exec(
        'ffmpeg', '-hide_banner', '-loglevel', 'error',
        '-i', 'pipe:0', '-ss', str(offset), '-vn', '-acodec', 'libmp3lame', '-b:a', '320k', '-f', 'mp3', 'pipe:1',
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    async def body():
        try:
            async with client.stream('GET', src, headers=h, timeout=httpx.Timeout(20, read=300)) as r:
                if r.status_code >= 400:
                    err = (await proc.stderr.read()).decode()[:200] if proc.stderr else ''
                    raise HTTPException(502, f'Plex source returned {r.status_code}')
                async def pump():
                    try:
                        async for chunk in r.aiter_bytes():
                            if not proc.stdin: return
                            proc.stdin.write(chunk)
                            await proc.stdin.drain()
                    except (ConnectionResetError, BrokenPipeError, asyncio.CancelledError):
                        pass
                    finally:
                        if proc.stdin:
                            try: proc.stdin.close()
                            except Exception: pass
                pump_task = asyncio.create_task(pump())
                try:
                    while True:
                        out = await proc.stdout.read(65536)
                        if not out: break
                        yield out
                finally:
                    pump_task.cancel()
        finally:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
    return StreamingResponse(body(), media_type='audio/mpeg', headers={'Cache-Control': 'no-store', 'Accept-Ranges': 'none'})

# ---------- music videos ----------
# Sources: (1) libraries whose title mentions "music video" (movie/other-video type), (2) artist extras with subtype musicVideo.
MV_RE = re.compile(r'music\s*-?\s*videos?|musikvideos?|clips?', re.I)

def vitem(m):
    media = (m.get('Media') or [{}])[0]; part = (media.get('Part') or [{}])[0]
    sub = m.get('type') or ''
    sn, ep = m.get('parentIndex'), m.get('index')
    code = f'S{int(sn):02d}E{int(ep):02d}' if sub == 'episode' and isinstance(sn, int) and isinstance(ep, int) else ''
    return {'key': m.get('ratingKey'), 'type': 'video', 'subtype': sub, 'title': m.get('title', ''),
            'artist': m.get('originalTitle') or m.get('grandparentTitle') or m.get('parentTitle') or m.get('studio') or '',
            'show': m.get('grandparentTitle', ''), 'season': sn, 'episode': ep, 'code': code,
            'year': m.get('year'), 'duration': m.get('duration'),
            'summary': (m.get('summary') or '')[:300],
            'thumb': thumb(m.get('thumb') or m.get('art') or m.get('grandparentThumb')),
            'container': part.get('container') or media.get('container', ''), 'vcodec': media.get('videoCodec', ''), 'acodec': media.get('audioCodec', ''),
            'height': media.get('height')}

def show_item(m):
    return {'key': m.get('ratingKey'), 'type': 'show', 'title': m.get('title', ''), 'year': m.get('year'),
            'thumb': thumb(m.get('thumb') or m.get('art')),
            'seasons': m.get('childCount'), 'episodes': m.get('leafCount'), 'count': m.get('leafCount') or m.get('childCount'),
            'summary': (m.get('summary') or '')[:300]}

def season_item(m, show_title=''):
    return {'key': m.get('ratingKey'), 'type': 'season', 'title': m.get('title', ''), 'index': m.get('index'),
            'year': m.get('year'), 'thumb': thumb(m.get('thumb') or m.get('parentThumb') or m.get('art')),
            'count': m.get('leafCount') or m.get('childCount'), 'show': m.get('parentTitle') or show_title}

def photo_item(m):
    return {'key': m.get('ratingKey'), 'type': 'photo', 'title': m.get('title', ''), 'year': m.get('year'),
            'thumb': thumb(m.get('thumb') or m.get('art')), 'count': m.get('leafCount') or m.get('childCount')}

async def _check_meta_section(meta):
    sec_id = meta.get('librarySectionID')
    if sec_id is not None:
        allowed = {str(x['key']) for x in await sections()}
        if str(sec_id) not in allowed:
            raise HTTPException(404, 'That library is not included in Clearsky.')

@router.get('/library/{section_id}/items')
async def library_items(section_id: str, start: int = 0, size: int = 120, sort: str = 'titleSort'):
    secs = await sections()
    sec = next((x for x in secs if str(x['key']) == str(section_id)), None)
    if not sec: raise HTTPException(404, 'That library is not included in Clearsky.')
    sort = sort if sort in ('titleSort', 'addedAt:desc', 'year:desc') else 'titleSort'
    t = sec.get('type', '')
    if t == 'show':
        mc = await pget(f"/library/sections/{sec['key']}/all", {'type': 2, 'sort': sort}, start, size)
        items = [show_item(m) for m in mc.get('Metadata', [])]
    elif t == 'photo':
        mc = await pget(f"/library/sections/{sec['key']}/all", {'sort': sort}, start, size)
        items = [photo_item(m) for m in mc.get('Metadata', [])]
    elif t == 'artist':
        mc = await pget(f"/library/sections/{sec['key']}/all", {'type': 9, 'sort': sort}, start, size)
        items = [item(m) for m in mc.get('Metadata', [])]
    else:
        mc = await pget(f"/library/sections/{sec['key']}/all", {'type': 1, 'sort': sort}, start, size)
        items = [vitem(m) for m in mc.get('Metadata', [])]
    return {'items': items, 'total': mc.get('totalSize', mc.get('size', 0)), 'section': sec['key'], 'section_type': t}

@router.get('/shows/{show_key}/seasons')
async def show_seasons(show_key: int):
    meta = (await pget(f'/library/metadata/{show_key}')).get('Metadata', [{}])[0]
    await _check_meta_section(meta)
    mc = await pget(f'/library/metadata/{show_key}/children')
    items = [season_item(m, meta.get('title', '')) for m in mc.get('Metadata', []) if m.get('ratingKey')]
    return {'parent': show_item(meta), 'items': items}

@router.get('/seasons/{season_key}/episodes')
async def season_episodes(season_key: int):
    meta = (await pget(f'/library/metadata/{season_key}')).get('Metadata', [{}])[0]
    await _check_meta_section(meta)
    mc = await pget(f'/library/metadata/{season_key}/children')
    items = [vitem(m) for m in mc.get('Metadata', [])]
    return {'parent': season_item(meta), 'items': items}

@router.get('/video-sections')
async def video_sections():
    # v=78: video libraries follow the library selection. Default (uncustomized) = music libraries only, so a
    # "Music Videos" library is NOT included until the user selects it. Once customized, exactly the selected
    # video-type libraries (or music-video-titled ones) are used. Legacy 'video_sections' no longer adds libraries.
    all_s = await _all_sections()
    keys, customized = await _selected_keys()
    if not customized: return []
    return [{'key': d['key'], 'title': d['title'], 'type': d['type']} for d in all_s
            if d['key'] in keys and (d['type'] in ('movie', 'show', 'clip') or (d['type'] != 'artist' and MV_RE.search(d['title'])))]

@router.get('/videos')
async def videos(section: str = '', start: int = 0, size: int = 120, sort: str = 'titleSort'):
    secs = await video_sections()
    if section:
        sec = next((x for x in secs if str(x['key']) == str(section)), None)
        if not sec: raise HTTPException(404, 'That library is not included in Clearsky.')
    else:
        if not secs: return {'items': [], 'total': 0, 'section': ''}
        sec = secs[0]
    sort = sort if sort in ('titleSort', 'addedAt:desc', 'year:desc') else 'titleSort'
    params = {'sort': sort}
    params['type'] = 4 if sec['type'] == 'show' else 1  # episodes for show-type libraries
    mc = await pget(f"/library/sections/{sec['key']}/all", params, start, size)
    return {'items': [vitem(m) for m in mc.get('Metadata', [])], 'total': mc.get('totalSize', mc.get('size', 0)), 'section': sec['key']}

@router.get('/shuffle-videos')
async def shuffle_videos(section: str = '', size: int = 80):
    """Random music videos from the video library (Plex sort=random)."""
    secs = await video_sections()
    if section:
        sec = next((x for x in secs if str(x['key']) == str(section)), None)
        if not sec: raise HTTPException(404, 'That library is not included in Clearsky.')
    else:
        if not secs: return {'items': [], 'total': 0, 'section': '', 'more': False}
        sec = secs[0]
    size = max(1, min(int(size), 200))
    typ = 4 if sec['type'] == 'show' else 1
    mc = await pget(f"/library/sections/{sec['key']}/all", {'sort': 'random', 'type': typ}, start=0, size=min(200, size + 20))
    items = [vitem(m) for m in mc.get('Metadata') or []]
    total = mc.get('totalSize', mc.get('size', 0))
    return {'items': items[:size], 'total': total, 'section': sec['key'], 'more': total > len(items[:size])}

@router.get('/artist-videos/{key}')
async def artist_videos(key: int):
    if not await video_sections(): return []  # v=78: artist extras only when a music-video library is included
    mc = await pget(f'/library/metadata/{key}/extras')
    return [vitem(m) for m in mc.get('Metadata', []) if m.get('subtype') in ('musicVideo', None) or m.get('extraType') in (4, '4')]

@router.get('/video-search')
async def video_search(q: str, section: str = ''):
    secs = await video_sections()
    if section:
        secs = [x for x in secs if str(x['key']) == str(section)]
        if not secs: raise HTTPException(404, 'That library is not included in Clearsky.')
    out = []
    for sec in secs:
        mc = await pget('/hubs/search', {'query': q, 'limit': 30, 'sectionId': sec['key']})
        for hub in mc.get('Hub', []):
            if hub.get('type') in ('movie', 'episode', 'clip'): out += [vitem(m) for m in hub.get('Metadata', [])]
            elif hub.get('type') == 'show': out += [show_item(m) for m in hub.get('Metadata', [])]
    return out

@router.get('/vmeta/{key}')
async def vmeta(key: int):
    return vitem((await pget(f'/library/metadata/{key}')).get('Metadata', [{}])[0])

PROFILE = ('add-transcode-target(type=videoProfile&context=streaming&protocol=hls&container=mpegts&videoCodec=h264&audioCodec=aac)'
           '+add-transcode-target-audio-codec(type=videoProfile&context=streaming&protocol=hls&audioCodec=aac)'
           '+add-limitation(scope=videoCodec&scopeName=*&type=upperBound&name=video.bitDepth&value=8)')

@router.get('/vplay/{key}')
async def vplay(key: int, request: Request):
    """Start an HLS h264/aac transcode; returns a hub-relative playlist URL (no token)."""
    s = need(); sess = uuid.uuid4().hex
    params = {'path': f'/library/metadata/{key}', 'mediaIndex': 0, 'partIndex': 0, 'protocol': 'hls', 'fastSeek': 1,
              'directPlay': 0, 'directStream': 1, 'directStreamAudio': 0, 'videoQuality': 100, 'videoResolution': '1920x1080',
              'maxVideoBitrate': 8000, 'subtitles': 'burn', 'audioBoost': 100, 'location': 'lan', 'mediaBufferSize': 102400,
              'session': sess, 'X-Plex-Session-Identifier': sess, 'X-Plex-Client-Profile-Extra': PROFILE}
    h = hdrs(s)
    d = await client.get(s['url'] + '/video/:/transcode/universal/decision', params=params, headers=h)
    if d.status_code >= 400: raise HTTPException(502, f'Plex transcode decision failed ({d.status_code})')
    if await request.is_disconnected():  # v=83: client closed the video while the transcode was starting; stop it now
        try: await client.get(s['url'] + '/video/:/transcode/universal/stop', params={'session': sess}, headers=hdrs(s))
        except Exception: pass
        return Response(status_code=499)
    return {'url': '/api/plex/hls/start.m3u8?' + urllib.parse.urlencode(params), 'session': sess}

@router.get('/hls/{rest:path}')
async def hls(rest: str, request: Request):
    """Relay the HLS playlist and segments for /video/:/transcode/universal/*; token added server-side."""
    if '..' in rest or not re.match(r'^(start\.m3u8|session/[A-Za-z0-9-]+/[A-Za-z0-9_/.-]+)$', rest): raise HTTPException(400)
    s = need(); h = hdrs(s); h.pop('Accept', None)
    params = dict(request.query_params)
    for k in list(params):
        if k.lower() == 'x-plex-token': params.pop(k)
    r = await client.get(f"{s['url']}/video/:/transcode/universal/{rest}", params=params, headers=h, timeout=httpx.Timeout(20, read=120))
    if r.status_code >= 400: raise HTTPException(502, f'Plex returned {r.status_code}')
    ct = r.headers.get('content-type', 'application/octet-stream')
    body = r.content
    if rest.endswith('.m3u8') and b'X-Plex-Token' in body:  # never pass a token through
        body = re.sub(rb'([?&])X-Plex-Token=[^&\s]*&?', rb'\1', body)
    return Response(body, media_type=ct, headers={'Cache-Control': 'no-store'})

@router.post('/vstop/{session}')
async def vstop(session: str):
    if not re.match(r'^[a-f0-9]{32}$', session): raise HTTPException(400)
    s = need()
    try: await client.get(s['url'] + '/video/:/transcode/universal/stop', params={'session': session}, headers=hdrs(s))
    except Exception: pass
    return {'ok': True}


# ---------- server discovery (v=58): plex.tv lists the account's servers and their connection addresses ----------
async def _try(uri, tok, s):
    if netsafe.check(uri): return False
    try:
        r = await client.get(uri.rstrip('/') + '/identity', headers=hdrs(dict(s, token=tok)), timeout=4)
        return r.status_code == 200
    except Exception: return False

async def discover(tok, s):
    """[{name, id, owned, connections:[{uri, local, relay}], reachable: uri|''}] — local, non-relay connections are tried first."""
    r = await client.get('https://plex.tv/api/v2/resources', params={'includeHttps': 1, 'includeRelay': 0, 'includeIPv6': 0}, headers=hdrs(dict(s, token=tok)))
    if r.status_code == 401: raise HTTPException(502, 'plex.tv rejected the token. Link Plex again.')
    if r.status_code >= 400: raise HTTPException(502, f'plex.tv returned {r.status_code}')
    out = []
    for res in r.json() or []:
        if 'server' not in (res.get('provides') or ''): continue
        conns = [{'uri': c.get('uri', ''), 'local': bool(c.get('local')), 'relay': bool(c.get('relay'))} for c in res.get('connections') or [] if c.get('uri')]
        conns.sort(key=lambda c: (c['relay'], not c['local']))
        tok2 = res.get('accessToken') or tok
        ok = await asyncio.gather(*[_try(c['uri'], tok2, s) for c in conns if not c['relay']])
        reach = next((c['uri'] for c, good in zip([c for c in conns if not c['relay']], ok) if good), '')
        out.append({'name': res.get('name', ''), 'id': res.get('clientIdentifier', ''), 'owned': bool(res.get('owned')), 'connections': conns, 'reachable': reach})
    out.sort(key=lambda x: (not x['reachable'], not x['owned'], x['name'].lower()))
    return out

@router.get('/servers')
async def servers(x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin); s = need()
    return {'current': s.get('url', ''), 'from_env': bool(config.PLEX_URL) and s.get('url') == config.PLEX_URL, 'servers': await discover(s['token'], s)}

@router.put('/server')
async def set_server(request: Request, x_hub_pin: str = Header('')):
    """Use one of the discovered connection addresses (never an arbitrary URL)."""
    _need_pin(x_hub_pin); s = need(); b = await request.json()
    uri = str(b.get('uri') or '')
    srv = next((x for x in await discover(s['token'], s) if any(c['uri'] == uri for c in x['connections'])), None)
    if not srv: raise HTTPException(400, 'That address is not one of your Plex servers.')
    if not await _try(uri, s['token'], s): raise HTTPException(502, 'That address did not answer from the hub.')
    s['url'] = uri; s['server_name'] = srv['name']; _save(s)
    return {'ok': True, 'server': srv['name'], 'url': uri}
