"""Jellyfin music (v=59). Same JSON shapes as /api/plex/* so the Music screen and the hub player reuse one code path.
The access token stays server-side in the encrypted store ('jellyfin'); the browser only ever talks to /api/jellyfin/*.
Sign-in is Quick Connect (approve a code in a signed-in Jellyfin app; no password typed here) or username + password.
Needs Jellyfin 10.9 or newer (the /Items?userId= routes)."""
import re, uuid, asyncio, time
import httpx
from fastapi import APIRouter, HTTPException, Request, Header
from fastapi.responses import Response, StreamingResponse
from . import config, db, secretbox, netsafe
from . import pin as pinmod

router = APIRouter(prefix='/api/jellyfin')
client = httpx.AsyncClient(timeout=httpx.Timeout(20, read=60), follow_redirects=False)
ID_RE = re.compile(r'^[0-9a-fA-F-]{8,40}$')
_qc = {}  # pending Quick Connect: {'secret', 'code', 'url', 't'} (short-lived, memory only)

def cfg():
    s = dict(db.get_setting('jellyfin') or {})
    if not s.get('device_id'):
        s['device_id'] = uuid.uuid4().hex; db.set_setting('jellyfin', s)
    t = (secretbox.get('jellyfin') or {}).get('token')
    if t: s['token'] = t
    return s

def _save(s):
    s = dict(s); t = s.pop('token', None)
    if t: secretbox.put('jellyfin', {'token': t})
    db.set_setting('jellyfin', s)

def _need_pin(pin):
    pinmod.require(pin)

def hdrs(s, token=None):
    tok = token if token is not None else s.get('token', '')
    a = f'MediaBrowser Client="{config.APP_NAME}", Device="{config.APP_NAME} hub", DeviceId="{s["device_id"]}", Version="59"'
    if tok: a += f', Token="{tok}"'
    return {'Authorization': a, 'Accept': 'application/json'}

def _url(u):
    u = (u or '').strip().rstrip('/')
    if u and not re.match(r'^https?://', u, re.I): u = 'http://' + u
    err = netsafe.check(u) if u else 'Enter the Jellyfin server address.'
    if err: raise HTTPException(400, err)
    return u

def need():
    s = cfg()
    if not (s.get('token') and s.get('url') and s.get('user_id')): raise HTTPException(409, 'Jellyfin is not connected yet (Settings → Music).')
    return s

async def jget(path, params=None):
    s = need()
    try: r = await client.get(s['url'] + path, params=params, headers=hdrs(s))
    except httpx.HTTPError: raise HTTPException(502, 'Jellyfin did not answer.')
    if r.status_code == 401: raise HTTPException(502, 'Jellyfin rejected the sign-in. Connect Jellyfin again in Settings.')
    if r.status_code >= 400: raise HTTPException(502, f'Jellyfin returned {r.status_code}')
    return r.json()

def img(iid): return f'/api/jellyfin/img?id={iid}' if iid else ''

def item(m):
    t = {'Audio': 'track', 'MusicAlbum': 'album', 'MusicArtist': 'artist', 'Playlist': 'playlist'}.get(m.get('Type'), (m.get('Type') or '').lower())
    tags = m.get('ImageTags') or {}
    th = img(m['Id']) if tags.get('Primary') else img(m.get('AlbumId')) if m.get('AlbumPrimaryImageTag') else ''
    o = {'key': m.get('Id'), 'type': t, 'title': m.get('Name', ''), 'thumb': th, 'year': m.get('ProductionYear'),
         'count': m.get('ChildCount') or m.get('AlbumCount') or m.get('SongCount'), 'src': 'jellyfin'}
    if t == 'album': o['artist'] = m.get('AlbumArtist') or ', '.join(m.get('Artists') or [])
    if t == 'track':
        ms = (m.get('MediaSources') or [{}])[0]
        a = next((x for x in ms.get('MediaStreams') or [] if x.get('Type') == 'Audio'), {})
        dur = int((m.get('RunTimeTicks') or ms.get('RunTimeTicks') or 0) / 10000) or None
        o.update(artist=', '.join(m.get('Artists') or []) or m.get('AlbumArtist', ''), album=m.get('Album', ''), albumKey=m.get('AlbumId'),
                 index=m.get('IndexNumber'), disc=m.get('ParentIndexNumber'), duration=dur, codec=(a.get('Codec') or '').lower(),
                 container=(ms.get('Container') or m.get('Container') or '').lower().split(',')[0], playable=bool(dur or ms))
        if not o['title']: o['title'] = 'Untitled track'
    if t == 'playlist': o['duration'] = int((m.get('RunTimeTicks') or 0) / 10000) or None
    return o

async def _items(params, start=None, size=None):
    s = need(); p = {'userId': s['user_id'], 'Recursive': 'true', **params}
    if start is not None: p.update(StartIndex=start, Limit=size or 100)
    j = await jget('/Items', p)
    return [item(m) for m in j.get('Items') or []], j.get('TotalRecordCount', 0)

async def _selected_libs():
    """Effective library selection: saved IDs, else the default (music libraries, or all if none are music)."""
    saved = [str(k) for k in (cfg().get('libraries') or []) if str(k).strip()]
    if saved: return saved
    all_l = await _all_libraries()
    music = [x['key'] for x in all_l if x['type'] == 'music']
    return music if music else [x['key'] for x in all_l]

async def _require_lib(section: str):
    all_l = await _all_libraries()
    sel = set(await _selected_libs())
    sec = next((x for x in all_l if x['key'] == str(section) and x['key'] in sel), None)
    if not sec: raise HTTPException(404, 'That library is not included in Clearsky.')
    return sec

async def _items_libs(params, start=None, size=None, section: str = ''):
    if section:
        await _require_lib(section)
        libs = [str(section)]
    else:
        libs = await _selected_libs()
    if not libs:
        return await _items(params, start, size)
    if len(libs) == 1:
        return await _items({**params, 'ParentId': libs[0]}, start, size)
    all_items, total = [], 0
    lim = size or 100
    for lib_id in libs:
        its, tot = await _items({**params, 'ParentId': lib_id}, 0, lim)
        all_items.extend(its)
        total += tot
    st = start or 0
    return all_items[st:st + lim], total

TRACK_FIELDS = 'MediaSources,ParentId'

# ---------- connection ----------
@router.get('/status')
async def status():
    s = cfg()
    return {'linked': bool(s.get('token') and s.get('user_id')), 'account': s.get('user', ''), 'server': s.get('server_name', ''), 'url': s.get('url', ''), 'libraries': list(s.get('libraries') or [])}

async def _all_libraries():
    s = need()
    j = await jget(f"/Users/{s['user_id']}/Views")
    return [{'key': str(v.get('Id', '')), 'title': v.get('Name', ''), 'type': (v.get('CollectionType') or 'other').lower()} for v in j.get('Items') or [] if v.get('Id')]

@router.get('/libraries')
async def libraries():
    s = cfg()
    all_l = await _all_libraries()
    saved = [str(k) for k in (s.get('libraries') or []) if str(k).strip()]
    if saved:
        sel = set(saved)
    else:
        music = {x['key'] for x in all_l if x['type'] == 'music'}
        sel = music if music else {x['key'] for x in all_l}
    out = [{**x, 'selected': x['key'] in sel} for x in all_l]
    return {'libraries': out, 'selected': [x['key'] for x in out if x['selected']], 'customized': bool(saved)}

@router.put('/libraries')
async def set_libraries(request: Request, x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin)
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
    all_l = await _all_libraries()
    sel = set(await _selected_libs())
    return [{'key': x['key'], 'title': x['title'], 'type': x['type']} for x in all_l if x['key'] in sel]

async def _public_info(u):
    try: r = await client.get(u + '/System/Info/Public', timeout=8)
    except httpx.HTTPError: raise HTTPException(502, 'Nothing answered at that address.')
    if r.status_code != 200: raise HTTPException(502, f'That address answered {r.status_code}; is it a Jellyfin server?')
    try: j = r.json()
    except Exception: raise HTTPException(502, 'That address is not a Jellyfin server.')
    if not j.get('Id'): raise HTTPException(502, 'That address is not a Jellyfin server.')
    return j

async def _finish(s, u, info, auth):
    s.update(url=u, token=auth['AccessToken'], user_id=auth['User']['Id'], user=auth['User'].get('Name', ''),
             server_name=info.get('ServerName', ''), server_id=info.get('Id', ''))
    _save(s); _qc.clear()
    return {'linked': True, 'account': s['user'], 'server': s['server_name']}

@router.post('/quickconnect/start')
async def qc_start(request: Request, x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin); b = await request.json(); u = _url(b.get('url')); s = cfg()
    info = await _public_info(u)
    r = await client.post(u + '/QuickConnect/Initiate', headers=hdrs(s, ''))
    if r.status_code in (401, 403, 404): raise HTTPException(409, 'Quick Connect is turned off on this server. Sign in with a username and password instead.')
    if r.status_code >= 400: raise HTTPException(502, f'Jellyfin returned {r.status_code}')
    j = r.json(); _qc.clear(); _qc.update(secret=j['Secret'], code=j['Code'], url=u, info=info, t=time.time())
    return {'code': j['Code'], 'server': info.get('ServerName', '')}

@router.get('/quickconnect/poll')
async def qc_poll(x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin)
    if not _qc or time.time() - _qc['t'] > 600: _qc.clear(); raise HTTPException(410, 'Code expired. Start again.')
    s = cfg(); u = _qc['url']
    r = await client.get(u + '/QuickConnect/Connect', params={'secret': _qc['secret']}, headers=hdrs(s, ''))
    if r.status_code == 404: _qc.clear(); raise HTTPException(410, 'Code expired. Start again.')
    if r.status_code >= 400 or not r.json().get('Authenticated'): return {'linked': False}
    a = await client.post(u + '/Users/AuthenticateWithQuickConnect', json={'Secret': _qc['secret']}, headers=hdrs(s, ''))
    if a.status_code >= 400: raise HTTPException(502, f'Jellyfin returned {a.status_code}')
    return await _finish(s, u, _qc['info'], a.json())

@router.post('/login')
async def login(request: Request, x_hub_pin: str = Header('')):
    """Username + password: the password goes straight to Jellyfin and is never stored (only the access token it returns)."""
    _need_pin(x_hub_pin); b = await request.json(); u = _url(b.get('url')); s = cfg()
    info = await _public_info(u)
    r = await client.post(u + '/Users/AuthenticateByName', json={'Username': str(b.get('username') or ''), 'Pw': str(b.get('password') or '')}, headers=hdrs(s, ''))
    if r.status_code in (400, 401): raise HTTPException(401, 'Jellyfin did not accept that username and password.')
    if r.status_code >= 400: raise HTTPException(502, f'Jellyfin returned {r.status_code}')
    return await _finish(s, u, info, r.json())

@router.post('/unlink')
async def unlink(x_hub_pin: str = Header('')):
    _need_pin(x_hub_pin); s = cfg()
    if s.get('token') and s.get('url'):
        try: await client.post(s['url'] + '/Sessions/Logout', headers=hdrs(s), timeout=5)  # revoke the hub's token on the server
        except Exception: pass
    for k in ('token', 'user_id', 'user', 'server_id'): s.pop(k, None)
    secretbox.delete('jellyfin'); _save(s)
    return {'ok': True}

# ---------- library (shapes match /api/plex/*) ----------
SORTS = {'artist.titleSort,year,titleSort': 'AlbumArtist,ProductionYear,SortName', 'titleSort': 'SortName', 'artist.titleSort': 'AlbumArtist,SortName',
         'addedAt:desc': 'DateCreated', 'year:desc': 'ProductionYear', 'artist.titleSort,album.titleSort': 'AlbumArtist,SortName'}

@router.get('/albums')
async def albums(section: str = '', start: int = 0, size: int = 120, sort: str = 'artist.titleSort,year,titleSort'):
    sb = SORTS.get(sort, SORTS['artist.titleSort,year,titleSort'])
    items, total = await _items_libs({'IncludeItemTypes': 'MusicAlbum', 'SortBy': sb, 'SortOrder': 'Descending' if sort.endswith(':desc') else 'Ascending', 'Fields': 'ChildCount'}, max(0, start), max(1, min(size, 300)), section=section)
    return {'items': items, 'total': total, 'section': section}

@router.get('/artists')
async def artists(section: str = '', start: int = 0, size: int = 120):
    s = need()
    if section:
        await _require_lib(section)
        libs = [str(section)]
    else:
        libs = await _selected_libs()
    start, size = max(0, start), max(1, min(size, 300))
    async def one(lib, st, sz):
        p = {'userId': s['user_id'], 'StartIndex': st, 'Limit': sz, 'SortBy': 'SortName'}
        if lib: p['ParentId'] = lib
        j = await jget('/Artists/AlbumArtists', p)
        return [dict(item(m), type='artist') for m in j.get('Items') or []], j.get('TotalRecordCount', 0)
    if len(libs) <= 1:
        items, total = await one(libs[0] if libs else '', start, size)
        return {'items': items, 'total': total, 'section': ''}
    merged, seen, total = [], set(), 0
    for lib in libs:  # v=78: multiple selected libraries -> merge, de-duplicated by id
        its, tot = await one(lib, 0, min(2000, start + size))
        total += tot
        for it in its:
            if it['key'] not in seen: seen.add(it['key']); merged.append(it)
    return {'items': merged[start:start + size], 'total': len(merged) if len(merged) < total else total, 'section': ''}

def _id(key):
    if not ID_RE.match(key or ''): raise HTTPException(400, 'Bad item id')
    return key

@router.get('/children/{key}')
async def children(key: str):
    s = need(); key = _id(key)
    meta = await jget(f'/Items/{key}', {'userId': s['user_id']})
    if meta.get('Type') == 'MusicArtist':
        items, _ = await _items({'IncludeItemTypes': 'MusicAlbum', 'AlbumArtistIds': key, 'SortBy': 'ProductionYear,SortName', 'Fields': 'ChildCount'})
    else:
        items, _ = await _items({'ParentId': key, 'IncludeItemTypes': 'Audio', 'SortBy': 'ParentIndexNumber,IndexNumber,SortName', 'Fields': TRACK_FIELDS})
        items.sort(key=lambda t: (not t.get('playable', True), t.get('disc') or 1, t.get('index') or 9999, t['title'].lower()))
    return {'parent': item(meta), 'items': items}

@router.get('/artist-tracks/{key}')
async def artist_tracks(key: str):
    items, _ = await _items({'ArtistIds': _id(key), 'IncludeItemTypes': 'Audio', 'SortBy': 'Album,ParentIndexNumber,IndexNumber', 'Fields': TRACK_FIELDS})
    return {'items': items}

@router.get('/shuffle-tracks')
async def shuffle_tracks(section: str = '', size: int = 80):
    size = max(1, min(int(size), 200))
    items, total = await _items_libs({'IncludeItemTypes': 'Audio', 'SortBy': 'Random', 'Fields': TRACK_FIELDS}, 0, size + 20, section=section)
    items = [x for x in items if x.get('playable') is not False][:size]
    return {'items': items, 'total': total, 'section': section, 'more': total > len(items)}

@router.get('/playlists')
async def playlists():
    items, _ = await _items({'IncludeItemTypes': 'Playlist', 'MediaTypes': 'Audio', 'SortBy': 'SortName', 'Fields': 'ChildCount'})
    return items

@router.get('/playlist/{key}')
async def playlist(key: str):
    s = need(); key = _id(key)
    meta = await jget(f'/Items/{key}', {'userId': s['user_id']})
    j = await jget(f'/Playlists/{key}/Items', {'userId': s['user_id'], 'Fields': TRACK_FIELDS})
    return {'parent': item(meta), 'items': [item(m) for m in j.get('Items') or [] if m.get('Type') == 'Audio']}

def vitem_jf(m):
    t = m.get('Type', '')
    dur = int(m['RunTimeTicks'] // 10_000) if m.get('RunTimeTicks') else None
    sn, ep = m.get('ParentIndexNumber'), m.get('IndexNumber')
    code = f'S{int(sn):02d}E{int(ep):02d}' if t == 'Episode' and isinstance(sn, int) and isinstance(ep, int) else ''
    img = m.get('Id') if (m.get('ImageTags') or {}).get('Primary') else (m.get('SeriesId') or m.get('ParentId'))
    return {'key': m.get('Id', ''), 'type': 'video', 'src': 'jellyfin', 'subtype': t.lower(), 'title': m.get('Name', ''),
            'artist': m.get('SeriesName') or (m.get('Artists') or [''])[0] or '',
            'show': m.get('SeriesName', ''), 'season': sn, 'episode': ep, 'code': code,
            'year': m.get('ProductionYear'), 'duration': dur,
            'summary': (m.get('Overview') or '')[:300],
            'thumb': thumb(img) if img else ''}

def show_item_jf(m):
    img = m.get('Id') if (m.get('ImageTags') or {}).get('Primary') else ''
    return {'key': m.get('Id', ''), 'type': 'show', 'title': m.get('Name', ''), 'year': m.get('ProductionYear'),
            'thumb': thumb(img) if img else '', 'count': m.get('ChildCount') or m.get('RecursiveItemCount'),
            'summary': (m.get('Overview') or '')[:300]}

def season_item_jf(m, show_title=''):
    img = m.get('Id') if (m.get('ImageTags') or {}).get('Primary') else m.get('SeriesId', '')
    return {'key': m.get('Id', ''), 'type': 'season', 'title': m.get('Name', ''), 'index': m.get('IndexNumber'),
            'year': m.get('ProductionYear'), 'thumb': thumb(img) if img else '',
            'count': m.get('ChildCount'), 'show': m.get('SeriesName') or show_title}

def photo_item_jf(m):
    img = m.get('Id') if (m.get('ImageTags') or {}).get('Primary') else ''
    return {'key': m.get('Id', ''), 'type': 'photo', 'title': m.get('Name', ''), 'year': m.get('ProductionYear'),
            'thumb': thumb(img) if img else '', 'count': m.get('ChildCount')}

@router.get('/library/{section_id}/items')
async def library_items(section_id: str, start: int = 0, size: int = 120, sort: str = 'titleSort'):
    sec = await _require_lib(section_id)
    s = need(); t = sec.get('type', '')
    sb = {'titleSort': 'SortName', 'addedAt:desc': 'DateCreated', 'year:desc': 'ProductionYear,SortName'}.get(sort, 'SortName')
    so = 'Descending' if sort.endswith(':desc') else 'Ascending'
    base = {'userId': s['user_id'], 'ParentId': sec['key'], 'Recursive': 'true', 'SortBy': sb, 'SortOrder': so,
            'StartIndex': max(0, start), 'Limit': max(1, min(size, 300))}
    if t == 'tvshows':
        j = await jget('/Items', {**base, 'IncludeItemTypes': 'Series', 'Fields': 'ChildCount,Overview'})
        items = [show_item_jf(m) for m in j.get('Items') or []]
    elif t == 'photos':
        j = await jget('/Items', {**base, 'IncludeItemTypes': 'Photo,PhotoAlbum'})
        items = [photo_item_jf(m) for m in j.get('Items') or []]
    elif t == 'music':
        j = await jget('/Items', {**base, 'IncludeItemTypes': 'MusicAlbum', 'Fields': 'ChildCount'})
        items = [item(m) for m in j.get('Items') or []]
    else:
        j = await jget('/Items', {**base, 'IncludeItemTypes': 'Movie,MusicVideo,Video', 'Fields': 'MediaSources,Overview'})
        items = [vitem_jf(m) for m in j.get('Items') or []]
    return {'items': items, 'total': j.get('TotalRecordCount', len(items)), 'section': sec['key'], 'section_type': t}

@router.get('/shows/{show_key}/seasons')
async def show_seasons(show_key: str):
    s = need(); show_key = _id(show_key)
    meta = await jget(f'/Items/{show_key}', {'userId': s['user_id']})
    j = await jget(f'/Shows/{show_key}/Seasons', {'userId': s['user_id'], 'Fields': 'ChildCount'})
    return {'parent': show_item_jf(meta), 'items': [season_item_jf(m, meta.get('Name', '')) for m in j.get('Items') or []]}

@router.get('/seasons/{season_key}/episodes')
async def season_episodes(season_key: str):
    s = need(); season_key = _id(season_key)
    meta = await jget(f'/Items/{season_key}', {'userId': s['user_id']})
    j = await jget('/Items', {'userId': s['user_id'], 'ParentId': season_key, 'IncludeItemTypes': 'Episode',
                              'SortBy': 'ParentIndexNumber,IndexNumber,SortName', 'Fields': 'MediaSources,Overview'})
    return {'parent': season_item_jf(meta), 'items': [vitem_jf(m) for m in j.get('Items') or []]}

@router.get('/vmeta/{key}')
async def vmeta(key: str):
    s = need(); key = _id(key)
    return vitem_jf(await jget(f'/Items/{key}', {'userId': s['user_id']}))

@router.get('/vstream/{key}')
async def vstream(key: str, request: Request):
    s = need()
    return await _relay(f"{s['url']}/Videos/{_id(key)}/stream", {'static': 'true'}, s, request)

@router.get('/vtranscode/{key}')
async def vtranscode(key: str, request: Request):
    s = need()
    p = {'videoCodec': 'h264', 'audioCodec': 'aac', 'static': 'false', 'deviceId': s['device_id']}
    return await _relay(f"{s['url']}/Videos/{_id(key)}/stream.mp4", p, s, request)

@router.get('/search')
async def search(q: str, section: str = ''):
    s = need()
    if section:
        sec = await _require_lib(section)
        libs = [sec['key']]
        sec_type = sec.get('type', '')
    else:
        libs = await _selected_libs()
        sec_type = 'music'
    out = {'artist': [], 'album': [], 'track': [], 'show': [], 'video': []}
    if sec_type in ('movies', 'tvshows', 'musicvideos', 'homevideos'):
        seen = set()
        for lib in libs:
            j = await jget('/Items', {'userId': s['user_id'], 'ParentId': lib, 'Recursive': 'true', 'searchTerm': q[:100],
                                      'IncludeItemTypes': 'Movie,Series,Episode,MusicVideo,Video', 'Limit': 40, 'Fields': 'MediaSources,ChildCount,Overview'})
            for m in j.get('Items') or []:
                mid = m.get('Id', '')
                if not mid or mid in seen: continue
                seen.add(mid)
                if m.get('Type') == 'Series': out['show'].append(show_item_jf(m))
                else: out['video'].append(vitem_jf(m))
        return out
    items = []
    for lib in (libs or ['']):
        p = {'searchTerm': q[:100], 'IncludeItemTypes': 'MusicArtist,MusicAlbum,Audio', 'Limit': 60, 'Fields': TRACK_FIELDS}
        if lib: p['ParentId'] = lib
        its, _ = await _items(p)
        items.extend(its)
    seen = set()
    items = [it for it in items if not (it['key'] in seen or seen.add(it['key']))]
    for it in items:
        if it['type'] in out and len(out[it['type']]) < 20: out[it['type']].append(it)
    return out

@router.get('/img')
async def img_proxy(id: str, w: int = 300):
    key = id
    s = need(); w = max(60, min(w, 1000))
    r = await client.get(f"{s['url']}/Items/{_id(key)}/Images/Primary", params={'fillWidth': w, 'fillHeight': w, 'quality': 90}, headers=hdrs(s))
    if r.status_code != 200: raise HTTPException(404)
    return Response(r.content, media_type=r.headers.get('content-type', 'image/jpeg'), headers={'Cache-Control': 'public, max-age=86400'})

async def _relay(url, params, s, request):
    h = hdrs(s); h.pop('Accept', None)
    if request.headers.get('range'): h['Range'] = request.headers['range']
    req = client.build_request('GET', url, params=params, headers=h, timeout=httpx.Timeout(20, read=300))
    r = await client.send(req, stream=True)
    if r.status_code >= 400:
        await r.aclose(); raise HTTPException(502, f'Jellyfin returned {r.status_code}')
    out_h = {k: v for k, v in r.headers.items() if k.lower() in ('content-type', 'content-length', 'content-range', 'accept-ranges')}
    out_h['Cache-Control'] = 'no-store'
    async def body():
        try:
            async for c in r.aiter_raw(): yield c
        finally:
            await r.aclose()
    return StreamingResponse(body(), status_code=r.status_code, headers=out_h)

@router.get('/direct/{key}')
async def direct(key: str, request: Request):
    """The original file, with Range support (the hub player falls back to /transcode if the browser can't play it)."""
    s = need()
    return await _relay(f"{s['url']}/Audio/{_id(key)}/stream", {'static': 'true'}, s, request)

@router.get('/transcode/{key}')
async def transcode(key: str, request: Request, offset: int = 0):
    """MP3 320k made by Jellyfin; mid-track seeks restart the stream at the offset (startTimeTicks)."""
    s = need(); p = {'audioCodec': 'mp3', 'audioBitRate': 320000, 'static': 'false', 'deviceId': s['device_id']}
    if offset > 0: p['startTimeTicks'] = int(offset) * 10_000_000
    return await _relay(f"{s['url']}/Audio/{_id(key)}/stream.mp3", p, s, request)
