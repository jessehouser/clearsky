"""Tests for tokenless setup wizard, theme step, combined finish, setup_complete lock, and zero native dialogs (v=73)."""
import os, re, sys, tempfile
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


def test_fresh_install_tokenless_flow_and_lock():
    with tempfile.TemporaryDirectory() as d:
        c, _ = _make_app(d)

        r = c.get('/setup', follow_redirects=False)
        assert r.status_code == 200, r.status_code

        st = c.get('/api/setup/status').json()
        assert st['needed'] is True
        assert st['steps'][-2:] == ['theme', 'finish']
        assert 'integrations' not in st['steps']
        assert st['values']['ui_theme'] == 'glass'
        assert c.get('/api/settings').json()['chore_celebration'] == 'subtle'

        # Legacy token endpoint removed
        assert c.post('/api/setup/token', json={'token': 'anything'}).status_code in (404, 405)

        # Full walkthrough with NO setup token
        assert c.put('/api/setup/step/household', json={'household_name': 'Test Home'}).status_code == 200
        assert c.put('/api/setup/step/time', json={'timezone': 'America/Chicago', 'clock24': False, 'week_start': 0, 'units': 'fahrenheit'}).status_code == 200
        assert c.put('/api/setup/step/weather', json={'name': '', 'lat': None, 'lon': None}).status_code == 200

        m1 = c.post('/api/setup/members', json={'name': 'Alice', 'emoji': '🦊', 'color': '#49d49d'})
        assert m1.status_code == 200 and m1.json()['name'] == 'Alice'
        m2 = c.post('/api/setup/members', json={'name': 'Bob', 'emoji': '🚀', 'color': '#6ea8fe'})
        assert m2.status_code == 200
        assert c.delete(f"/api/setup/members/{m2.json()['id']}").status_code == 200
        assert c.put('/api/setup/step/members', json={}).status_code == 200

        assert c.put('/api/setup/step/pin', json={}).status_code == 200
        assert c.put('/api/setup/step/network', json={'mode': 'lan'}).status_code == 200
        assert c.put('/api/setup/step/screens', json={'tabs': st['values']['tabs']}).status_code == 200

        assert c.put('/api/setup/step/theme', json={'ui_theme': 'bogus'}).status_code == 400
        assert c.put('/api/setup/step/theme', json={'ui_theme': 'paper'}).status_code == 200

        fin = c.put('/api/setup/step/finish', json={})
        assert fin.status_code == 200 and fin.json().get('complete') is True

        # Strict setup_complete lock verification
        st2 = c.get('/api/setup/status').json()
        assert st2['needed'] is False
        assert st2['values']['ui_theme'] == 'paper'
        assert st2['values']['household_name'] == 'Test Home'

        r_redir = c.get('/setup', follow_redirects=False)
        assert r_redir.status_code == 302 and r_redir.headers['location'] == '/'

        assert c.put('/api/setup/step/household', json={'household_name': 'Hacked'}).status_code == 403
        assert c.put('/api/setup/step/theme', json={'ui_theme': 'terminal'}).status_code == 403
        assert c.put('/api/setup/step/finish', json={}).status_code == 403
        assert c.post('/api/setup/members', json={'name': 'Mallory'}).status_code == 403
        assert c.delete(f"/api/setup/members/{m1.json()['id']}").status_code == 403
        assert c.get('/api/setup/geocode?q=austin').status_code == 403


def test_pin_enforced_during_wizard_once_set():
    with tempfile.TemporaryDirectory() as d:
        c, _ = _make_app(d)
        assert c.put('/api/setup/step/pin', json={'pin': '1234'}).status_code == 200
        assert c.put('/api/setup/step/theme', json={'ui_theme': 'flat'}).status_code == 403
        assert c.put('/api/setup/step/theme', json={'ui_theme': 'flat'}, headers={'X-Hub-Pin': '1234'}).status_code == 200


def test_zero_native_dialogs_and_static_invariants():
    for js_file in sorted((ROOT / 'app/static').glob('*.js')):
        txt = js_file.read_text(encoding='utf-8')
        hits = re.findall(r'\b(?:window\.)?(?:confirm|alert|prompt)\s*\(', txt)
        assert not hits, f'Native dialog found in {js_file.name}: {hits}'

    setup_js = (ROOT / 'app/static/setup.js').read_text(encoding='utf-8')
    assert 'X-Setup-Token' not in setup_js and '/api/setup/token' not in setup_js
    assert "this.kbAfter = pref ? pref === 'on' : true;" in setup_js
    assert "this.kbDuring = sessionStorage.getItem('hubSetupKb') === 'on';" in setup_js

    app_js = (ROOT / 'app/static/app.js').read_text(encoding='utf-8')
    assert '<div class="meal-head">' in app_js and '<div class="meal-lbl">' in app_js
    assert 'window.uiConfirm = uiConfirm' in app_js
    rewards_js = (ROOT / 'app/static/rewards.js').read_text(encoding='utf-8')
    assert "if (mode !== 'full') return;" in rewards_js

    index_html = (ROOT / 'app/static/index.html').read_text(encoding='utf-8')
    vers = set(int(v) for v in re.findall(r'(?:href|src)="/(?!vendor/)[^"]+\?v=(\d+)"', index_html))
    assert len(vers) == 1 and next(iter(vers)) >= 75, f'unexpected asset versions: {vers}'


def test_dialog_layer_above_setup_and_modals():
    app_js = (ROOT / 'app/static/app.js').read_text(encoding='utf-8')
    css = (ROOT / 'app/static/style.css').read_text(encoding='utf-8')
    assert "const root = dialog ? document.body : $('#modalRoot');" in app_js
    assert app_js.count('{ dialog: true,') == 3  # uiConfirm, uiAlert, uiPrompt
    z = lambda sel: int(re.search(re.escape(sel) + r'\{[^}]*z-index:(\d+)', css).group(1))
    dlg = int(re.search(r'\.modal-bg\.uidlg\{z-index:(\d+)\}', css).group(1))
    assert dlg > z('.setup') and dlg > z('.modal-bg') and dlg > z('.osk') and dlg > z('.dim') and dlg > z('.tmalarm')
    assert "not(#modalRoot):not(.uidlg)" in css  # visible while body.setupmode hides other siblings


if __name__ == '__main__':
    test_fresh_install_tokenless_flow_and_lock()
    test_pin_enforced_during_wizard_once_set()
    test_zero_native_dialogs_and_static_invariants()
    test_dialog_layer_above_setup_and_modals()
    print('ALL SETUP WIZARD & DIALOG TESTS PASSED')
