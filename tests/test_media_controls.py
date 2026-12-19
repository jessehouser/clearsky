"""Tests for Spotify playlist prefs (DB v6 + export/import) and Plex/Jellyfin library selection (v=76)."""
import os, sqlite3, sys, tempfile
from pathlib import Path
from unittest.mock import AsyncMock, patch

ROOT = Path(__file__).resolve().parents[1]


def _make_app(tmp_dir: str, legacy: bool = False):
    os.environ['HUB_DATA_DIR'] = tmp_dir
    if legacy:
        os.environ['HUB_DB'] = os.path.join(tmp_dir, 'hub.db')
    else:
        os.environ.pop('HUB_DB', None)
    for m in list(sys.modules):
        if m == 'app' or m.startswith('app.'):
            del sys.modules[m]
    sys.path.insert(0, str(ROOT))
    from fastapi.testclient import TestClient
    import app.main as main, app.rewards as rewards
    rewards.init()
    return TestClient(main.app, client=('127.0.0.1', 50000)), main


def test_spotify_playlist_prefs_and_backup_roundtrip():
    with tempfile.TemporaryDirectory() as d:
        c, main = _make_app(d)
        import app.db as db
        ver = db.conn.execute('PRAGMA user_version').fetchone()[0]
        assert ver == 6

        # Initial prefs
        r = c.get('/api/spotify/playlists/prefs')
        assert r.status_code == 200
        assert r.json() == {'sort': 'default', 'prefs': {}}

        # Favorite + hide
        assert c.put('/api/spotify/playlists/prefs/pl1', json={'favorite': True}).json()['favorite'] is True
        assert c.put('/api/spotify/playlists/prefs/pl2', json={'hidden': True}).json()['hidden'] is True

        # Manual reorder
        ro = c.put('/api/spotify/playlists/prefs/order', json={'order': ['pl3', 'pl1', 'pl2']})
        assert ro.status_code == 200 and ro.json()['sort'] == 'manual'

        # Last played
        rp = c.post('/api/spotify/playlists/prefs/played', json={'uri': 'spotify:playlist:pl1'})
        assert rp.status_code == 200 and rp.json()['last_played_at']

        # Sort mode validation
        assert c.put('/api/spotify/playlists/prefs/sort', json={'sort': 'last_played'}).json()['sort'] == 'last_played'
        assert c.put('/api/spotify/playlists/prefs/sort', json={'sort': 'bogus'}).status_code == 400

        # Export includes spotify_playlist_prefs and playlist_sort
        exp = c.get('/api/backup/export').json()
        assert exp['format'] == 'clearsky-export'
        assert len(exp['tables']['spotify_playlist_prefs']) == 3
        assert exp['service_prefs']['spotify']['playlist_sort'] == 'last_played'

        # Wipe prefs and re-import
        db.x('DELETE FROM spotify_playlist_prefs')
        assert c.get('/api/spotify/playlists/prefs').json()['prefs'] == {}
        imp = c.post('/api/backup/import', json={'confirm': True, 'mode': 'replace', 'data': exp})
        assert imp.status_code == 200
        after = c.get('/api/spotify/playlists/prefs').json()
        assert after['sort'] == 'last_played'
        assert after['prefs']['pl1']['favorite'] is True
        assert after['prefs']['pl1']['last_played_at']
        assert after['prefs']['pl2']['hidden'] is True
        assert after['prefs']['pl3']['sort_order'] == 0


def test_plex_and_jellyfin_library_selection():
    with tempfile.TemporaryDirectory() as d:
        c, _ = _make_app(d)
        import app.plex as plex_mod
        import app.jellyfin as jf_mod

        fake_plex_sections = {
            'Directory': [
                {'key': '1', 'title': 'Music', 'type': 'artist'},
                {'key': '2', 'title': 'Movies', 'type': 'movie'},
                {'key': '3', 'title': 'Audiobooks', 'type': 'artist'},
            ]
        }
        with patch.object(plex_mod, 'pget', new=AsyncMock(return_value=fake_plex_sections)):
            # Default: music (artist) libraries selected automatically with zero config
            r = c.get('/api/plex/libraries')
            assert r.status_code == 200
            body = r.json()
            assert body['customized'] is False
            assert len(body['libraries']) == 3
            assert body['selected'] == ['1', '3']
            assert [s['key'] for s in c.get('/api/plex/sections').json()] == ['1', '3']

            # Select non-music library alongside music
            assert c.put('/api/plex/libraries', json={'libraries': ['1', '2']}).status_code == 200
            body2 = c.get('/api/plex/libraries').json()
            assert body2['customized'] is True
            assert body2['selected'] == ['1', '2']
            assert [s['key'] for s in c.get('/api/plex/sections').json()] == ['1', '2']

            # Reset to default
            assert c.put('/api/plex/libraries', json={'libraries': []}).status_code == 200
            assert c.get('/api/plex/libraries').json()['customized'] is False

        # Jellyfin libraries
        fake_jf_views = {
            'Items': [
                {'Id': 'jf-music', 'Name': 'Music', 'CollectionType': 'music'},
                {'Id': 'jf-movies', 'Name': 'Movies', 'CollectionType': 'movies'},
            ]
        }
        with patch.object(jf_mod, 'need', return_value={'url': 'http://jf', 'token': 't', 'user_id': 'u1', 'device_id': 'd1'}),              patch.object(jf_mod, 'jget', new=AsyncMock(return_value=fake_jf_views)):
            rj = c.get('/api/jellyfin/libraries')
            assert rj.status_code == 200
            assert rj.json()['selected'] == ['jf-music']
            assert c.put('/api/jellyfin/libraries', json={'libraries': ['jf-music', 'jf-movies']}).status_code == 200
            assert c.get('/api/jellyfin/libraries').json()['selected'] == ['jf-music', 'jf-movies']

        # Export carries plex & jellyfin libraries
        assert c.put('/api/plex/libraries', json={'libraries': ['1', '2']}).status_code == 200
        exp = c.get('/api/backup/export').json()
        assert exp['service_prefs']['plex']['libraries'] == ['1', '2']
        assert exp['service_prefs']['jellyfin']['libraries'] == ['jf-music', 'jf-movies']


# ---- v=78: library selection filters video libraries (Plex) and library-scoped queries (Jellyfin) ----


def _make_app_lib(tmp_dir: str):
    os.environ['HUB_DATA_DIR'] = tmp_dir
    os.environ.pop('HUB_DB', None)
    for m in list(sys.modules):
        if m == 'app' or m.startswith('app.'):
            del sys.modules[m]
    sys.path.insert(0, str(ROOT))
    from fastapi.testclient import TestClient
    import app.main as main, app.rewards as rewards
    rewards.init()
    return TestClient(main.app, client=('127.0.0.1', 50000))


SECTIONS = {'Directory': [
    {'key': '3', 'title': 'Music', 'type': 'artist'},
    {'key': '5', 'title': 'Music Videos', 'type': 'movie'},
    {'key': '6', 'title': 'Movies', 'type': 'movie'},
]}


def _plex_pget(calls):
    async def fake(path, params=None, start=None, size=None):
        calls.append((path, dict(params or {})))
        if path == '/library/sections':
            return SECTIONS
        if path.endswith('/extras'):
            return {'Metadata': [{'ratingKey': 'x1', 'title': 'Extra video', 'subtype': 'musicVideo'}]}
        if path == '/hubs/search':
            return {'Hub': [{'type': 'movie', 'Metadata': [{'ratingKey': 'v9', 'title': 'Video hit'}]}]}
        sec = path.split('/')[3] if path.startswith('/library/sections/') else ''
        name = {'3': 'Song', '5': 'Music Video', '6': 'Movie'}.get(sec, 'Item')
        return {'Metadata': [{'ratingKey': sec + '01', 'title': name, 'type': 'movie' if sec in ('5', '6') else 'album'}], 'totalSize': 1, 'size': 1}
    return fake


def _video_secs(c):
    return [x['key'] for x in c.get('/api/plex/video-sections').json()]


def test_plex_music_videos_follow_library_selection():
    with tempfile.TemporaryDirectory() as d:
        c = _make_app_lib(d)
        import app.plex as plex_mod
        calls = []
        with patch.object(plex_mod, 'pget', new=_plex_pget(calls)), \
             patch.object(plex_mod, 'need', return_value={'url': 'http://plex', 'token': 't'}):
            # Default (uncustomized): music only -> no video sections, no videos anywhere
            assert [s['key'] for s in c.get('/api/plex/sections').json()] == ['3']
            assert _video_secs(c) == []
            assert c.get('/api/plex/videos').json() == {'items': [], 'total': 0, 'section': ''}
            assert c.get('/api/plex/shuffle-videos').json()['items'] == []
            assert c.get('/api/plex/video-search?q=a').json() == []
            assert c.get('/api/plex/artist-videos/301').json() == []
            assert not any('/library/sections/5/' in p for p, _ in calls)

            # Customized to only Music: still no Music Videos
            assert c.put('/api/plex/libraries', json={'libraries': ['3']}).status_code == 200
            assert [s['key'] for s in c.get('/api/plex/sections').json()] == ['3']
            assert _video_secs(c) == []
            assert c.get('/api/plex/videos').json()['items'] == []
            assert c.get('/api/plex/shuffle-videos').json()['items'] == []
            assert c.get('/api/plex/video-search?q=a').json() == []
            assert c.get('/api/plex/albums?section=5').status_code == 404  # unselected section can't be requested directly

            # Music + Music Videos: both included, Movies not
            assert c.put('/api/plex/libraries', json={'libraries': ['3', '5']}).status_code == 200
            assert [s['key'] for s in c.get('/api/plex/sections').json()] == ['3', '5']
            assert _video_secs(c) == ['5']
            v = c.get('/api/plex/videos').json()
            assert v['section'] == '5' and [i['title'] for i in v['items']] == ['Music Video']
            assert c.get('/api/plex/videos?section=6').json()['section'] == '5'
            assert len(c.get('/api/plex/artist-videos/301').json()) == 1

            # Only a video library
            assert c.put('/api/plex/libraries', json={'libraries': ['5']}).status_code == 200
            assert [s['key'] for s in c.get('/api/plex/sections').json()] == ['5']
            assert _video_secs(c) == ['5']
            assert c.get('/api/plex/shuffle-videos').json()['section'] == '5'


def test_jellyfin_default_and_selection_scope_queries():
    with tempfile.TemporaryDirectory() as d:
        c = _make_app_lib(d)
        import app.jellyfin as jf
        views = {'Items': [
            {'Id': 'jfm', 'Name': 'Music', 'CollectionType': 'music'},
            {'Id': 'jfv', 'Name': 'Music Videos', 'CollectionType': 'musicvideos'},
        ]}
        calls = []

        async def fake_jget(path, params=None):
            params = dict(params or {})
            calls.append((path, params))
            if path.endswith('/Views'):
                return views
            return {'Items': [{'Id': 'a' + params.get('ParentId', 'all'), 'Name': 'Artist', 'Type': 'MusicArtist'}], 'TotalRecordCount': 1}

        with patch.object(jf, 'need', return_value={'url': 'http://jf', 'token': 't', 'user_id': 'u1', 'device_id': 'd1'}), \
             patch.object(jf, 'cfg', return_value=jf.cfg()), \
             patch.object(jf, 'jget', new=fake_jget):
            # default: only the music library is queried
            c.get('/api/jellyfin/albums'); c.get('/api/jellyfin/artists'); c.get('/api/jellyfin/shuffle-tracks'); c.get('/api/jellyfin/search?q=a')
            parents = {p.get('ParentId') for path, p in calls if not path.endswith('/Views')}
            assert parents == {'jfm'}, parents
            calls.clear()
            assert c.put('/api/jellyfin/libraries', json={'libraries': ['jfm', 'jfv']}).status_code == 200
            c.get('/api/jellyfin/artists'); c.get('/api/jellyfin/albums')
            parents = {p.get('ParentId') for path, p in calls if not path.endswith('/Views')}
            assert parents == {'jfm', 'jfv'}, parents
