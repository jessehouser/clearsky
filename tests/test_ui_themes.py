"""Tests for Flat Light theme, UI scaling presets, setup wording, weather effects gating, and month dots (v=75)."""
import os, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _make_app(tmp_dir: str):
    os.environ['HUB_DATA_DIR'] = tmp_dir
    for m in list(sys.modules):
        if m == 'app' or m.startswith('app.'):
            del sys.modules[m]
    sys.path.insert(0, str(ROOT))
    from fastapi.testclient import TestClient
    import app.main as main
    return TestClient(main.app, client=('127.0.0.1', 50000)), main


def test_flat_light_theme_setup_and_settings():
    with tempfile.TemporaryDirectory() as d:
        c, main = _make_app(d)
        assert len(main.UI_THEMES) == 8
        assert 'flat-light' in main.UI_THEMES
        # Setup wizard accepts flat-light
        r = c.put('/api/setup/step/theme', json={'ui_theme': 'flat-light'})
        assert r.status_code == 200
        assert c.get('/api/ui-theme').json()['theme'] == 'flat-light'
        # Settings PUT accepts all 8 themes and rejects bogus
        for th in main.UI_THEMES:
            assert c.put('/api/settings', json={'ui_theme': th}).status_code == 200
            assert c.get('/api/ui-theme').json()['theme'] == th
        assert c.put('/api/settings', json={'ui_theme': 'invalid-theme'}).status_code == 400


def test_static_assets_v75_features():
    html = (ROOT / 'app/static/index.html').read_text()
    assert '?v=81' in html
    assert 'flat-light' in html
    assert '50|60|70|80|90|110|125|150' in html
    app_js = (ROOT / 'app/static/app.js').read_text()
    for p in ("['50', '50%']", "['60', '60%']", "['70', '70%']"):
        assert p in app_js
    assert 'dotsHtml(' in app_js and 'mdots' in app_js
    setup_js = (ROOT / 'app/static/setup.js').read_text()
    assert 'not</b> serve or expose' in setup_js
    assert 'LAN-only safety check' in setup_js
    uitheme_js = (ROOT / 'app/static/uitheme.js').read_text()
    assert 'flat-light' in uitheme_js
    assert 'resource-intensive' in uitheme_js
    assert 'thGlassOpts' in uitheme_js


def test_auto_theme_settings_validation_and_backup_roundtrip():
    with tempfile.TemporaryDirectory() as d:
        c, main = _make_app(d)
        import app.rewards as rewards
        rewards.init()

        st = c.get('/api/settings').json()
        assert st['ui_theme_auto'] is False
        assert st['ui_theme_day'] == 'flat-light'
        assert st['ui_theme_night'] == 'flat'

        ut = c.get('/api/ui-theme').json()
        assert ut == {'theme': 'glass', 'auto': False, 'day': 'flat-light', 'night': 'flat'}

        # Update auto-theme settings
        r = c.put('/api/settings', json={'ui_theme_auto': True, 'ui_theme_day': 'paper', 'ui_theme_night': 'terminal'})
        assert r.status_code == 200
        assert c.get('/api/ui-theme').json() == {'theme': 'glass', 'auto': True, 'day': 'paper', 'night': 'terminal'}

        # Reject invalid themes
        assert c.put('/api/settings', json={'ui_theme_day': 'nope'}).status_code == 400
        assert c.put('/api/settings', json={'ui_theme_night': 'nope'}).status_code == 400

        # Export & import round-trip
        exp = c.get('/api/backup/export').json()
        assert exp['settings']['ui_theme_auto'] is True
        assert exp['settings']['ui_theme_day'] == 'paper'
        assert exp['settings']['ui_theme_night'] == 'terminal'

        assert c.put('/api/settings', json={'ui_theme_auto': False, 'ui_theme_day': 'flat-light', 'ui_theme_night': 'flat'}).status_code == 200
        imp = c.post('/api/backup/import', json={'confirm': True, 'mode': 'replace', 'data': exp})
        assert imp.status_code == 200
        assert c.get('/api/ui-theme').json() == {'theme': 'glass', 'auto': True, 'day': 'paper', 'night': 'terminal'}


def test_flat_light_contrast_and_auto_theme_static_assets():
    css = (ROOT / 'app/static/themes.css').read_text()
    assert '[data-theme=flat-light]' in css
    assert ':root[data-theme=flat-light] .nowfull' in css
    assert ':root[data-theme=flat-light] :is(.camfull,.vidfull,.vidpip)' in css
    assert ':root[data-theme=flat-light] .vcard .vplay' in css
    assert ':root[data-theme=flat-light] .cam .nostream' in css
    uit = (ROOT / 'app/static/uitheme.js').read_text()
    assert 'syncFromSettings' in uit and 'thAutoSeg' in uit and 'thDaySel' in uit and 'thNightSel' in uit
    assert 'rise: 420, set: 1140' in uit
    html = (ROOT / 'app/static/index.html').read_text()
    assert 'hubThemeAuto' in html and 'hubSun' in html
