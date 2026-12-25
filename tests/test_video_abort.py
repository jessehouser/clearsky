"""v=83: closing a music video while Plex is still starting its transcode stops that session."""
import os, sys, tempfile
from pathlib import Path
from unittest.mock import AsyncMock, patch

ROOT = Path(__file__).resolve().parents[1]


def _app(tmp_dir):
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


class _Resp:
    status_code = 200


def test_vplay_stops_session_when_client_disconnected():
    with tempfile.TemporaryDirectory() as d:
        c = _app(d)
        import app.plex as plex
        from starlette.requests import Request
        calls = []

        async def fake_get(url, params=None, headers=None, timeout=None):
            calls.append(url)
            return _Resp()

        async def gone(self):
            return True

        with patch.object(plex, 'need', lambda: {'url': 'http://plex.invalid', 'token': 't', 'client_id': 'c'}), \
             patch.object(plex.client, 'get', AsyncMock(side_effect=fake_get)), \
             patch.object(Request, 'is_disconnected', gone):
            r = c.get('/api/plex/vplay/1')
        assert r.status_code == 499
        assert any(u.endswith('/video/:/transcode/universal/stop') for u in calls)


def test_vplay_returns_session_when_client_connected():
    with tempfile.TemporaryDirectory() as d:
        c = _app(d)
        import app.plex as plex
        calls = []

        async def fake_get(url, params=None, headers=None, timeout=None):
            calls.append(url)
            return _Resp()

        with patch.object(plex, 'need', lambda: {'url': 'http://plex.invalid', 'token': 't', 'client_id': 'c'}), \
             patch.object(plex.client, 'get', AsyncMock(side_effect=fake_get)):
            r = c.get('/api/plex/vplay/1')
        assert r.status_code == 200
        j = r.json()
        assert len(j['session']) == 32 and j['url'].startswith('/api/plex/hls/start.m3u8?')
        assert not any(u.endswith('/stop') for u in calls)
