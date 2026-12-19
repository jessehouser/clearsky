"""Tests for per-person meal planning (DB v5) and customizable meal slot toggles."""
import os, tempfile

d = tempfile.mkdtemp(prefix='cs-meals-')
os.environ['HUB_DATA_DIR'] = d
os.environ['HUB_DB'] = os.path.join(d, 'clearsky.db')
os.environ['HUB_SECRET_KEY_FILE'] = os.path.join(d, 'secret.key')
os.environ['HUB_TZ'] = 'America/Chicago'
os.environ['HUB_TRUST_PEER_HEADER'] = 'off'

from fastapi.testclient import TestClient
from app import db, main

with TestClient(main.app, client=('127.0.0.1', 50000)) as client:
    # 1. Schema version 5 & meal_plan.member_id
    assert db.conn.execute('PRAGMA user_version').fetchone()[0] == 5
    cols = [r['name'] for r in db.conn.execute('PRAGMA table_info(meal_plan)').fetchall()]
    assert 'member_id' in cols

    # 2. Default meal slots = all 4
    s = client.get('/api/settings').json()
    assert s['meal_slots'] == ['breakfast', 'lunch', 'dinner', 'snack']

    # Add two members + two recipes
    m1 = client.post('/api/members', json={'name': 'Alex', 'color': '#5ec8ff', 'emoji': 'A'}).json()['id']
    m2 = client.post('/api/members', json={'name': 'Sam', 'color': '#ff9f5a', 'emoji': 'S'}).json()['id']
    r1 = client.post('/api/recipes', json={'title': 'Turkey Wrap', 'ingredients': ['Tortilla', 'Turkey']}).json()['id']
    r2 = client.post('/api/recipes', json={'title': 'Caesar Salad', 'ingredients': ['Romaine', 'Croutons']}).json()['id']

    # 3. Shared ("Everyone") dinner + per-person lunches on same day
    assert client.put('/api/meals', json={'date': '2026-12-18', 'slot': 'dinner', 'text': 'Family Pasta'}).status_code == 200
    assert client.put('/api/meals', json={'date': '2026-12-18', 'slot': 'lunch', 'member_id': m1, 'recipe_id': r1}).status_code == 200
    assert client.put('/api/meals', json={'date': '2026-12-18', 'slot': 'lunch', 'member_id': m2, 'recipe_id': r2}).status_code == 200
    # Also allow an Everyone row alongside per-person rows in same slot without conflict
    assert client.put('/api/meals', json={'date': '2026-12-18', 'slot': 'lunch', 'member_id': None, 'text': 'Soup'}).status_code == 200
    # Updating Everyone row replaces it (no duplicate NULL member_id row)
    assert client.put('/api/meals', json={'date': '2026-12-18', 'slot': 'lunch', 'text': 'Tomato Soup'}).status_code == 200

    rows = client.get('/api/meals?start=2026-12-14&days=7').json()
    lunches = [r for r in rows if r['date'] == '2026-12-18' and r['slot'] == 'lunch']
    assert len(lunches) == 3, lunches
    assert lunches[0]['member_id'] is None and lunches[0]['text'] == 'Tomato Soup'
    assert {r['member_id']: r['recipe_title'] for r in lunches if r['member_id']} == {m1: 'Turkey Wrap', m2: 'Caesar Salad'}

    # 4. Grocery from-plan includes recipes from ALL per-person meals in enabled slots
    gr = client.post('/api/grocery/from-plan', json={'start': '2026-12-14', 'days': 7}).json()
    assert gr['recipes'] == 2 and gr['added'] == 4, gr
    gitems = {g['text'] for g in client.get('/api/grocery').json()}
    assert {'Tortilla', 'Turkey', 'Romaine', 'Croutons'} <= gitems

    # 5. Clearing one member's meal leaves Everyone and other member intact
    assert client.put('/api/meals', json={'date': '2026-12-18', 'slot': 'lunch', 'member_id': m1}).status_code == 200
    lunches2 = [r for r in client.get('/api/meals?start=2026-12-14&days=7').json() if r['date'] == '2026-12-18' and r['slot'] == 'lunch']
    assert len(lunches2) == 2 and all(r['member_id'] != m1 for r in lunches2)

    # 6. Customizable meal slots: toggle off breakfast & snack -> saved rows stay in DB
    assert client.put('/api/meals', json={'date': '2026-12-18', 'slot': 'breakfast', 'text': 'Oatmeal'}).status_code == 200
    res_slots = client.put('/api/meals/slots', json={'slots': ['lunch', 'dinner']}).json()
    assert res_slots['slots'] == ['lunch', 'dinner']
    assert client.get('/api/settings').json()['meal_slots'] == ['lunch', 'dinner']
    # Breakfast row is still in DB when slot is turned off
    assert any(r['slot'] == 'breakfast' and r['text'] == 'Oatmeal' for r in client.get('/api/meals?start=2026-12-14&days=7').json())

    # At-least-one-slot guard
    assert client.put('/api/meals/slots', json={'slots': []}).status_code == 400
    assert client.put('/api/settings', json={'meal_slots': []}).status_code == 400
    assert client.put('/api/meals/slots', json={'slots': ['brunch']}).status_code == 400

    # Turn breakfast back on -> Oatmeal still intact
    assert client.put('/api/meals/slots', json={'slots': ['breakfast', 'lunch', 'dinner']}).json()['slots'] == ['breakfast', 'lunch', 'dinner']

    # 7. Backup export & import round-trip preserves member_id and meal_slots
    exp = client.get('/api/backup/export?history=0&images=0').json()
    assert exp['format'] == 'clearsky-export'
    assert exp['settings']['meal_slots'] == ['breakfast', 'lunch', 'dinner']
    assert any(r.get('member_id') == m2 for r in exp['tables']['meal_plan'])
    assert any(r.get('member_id') is None for r in exp['tables']['meal_plan'])

    # Import back into the hub (Replace mode)
    imp = client.post('/api/backup/import', json={'data': exp, 'confirm': True}).json()
    assert imp['ok'] is True
    assert client.get('/api/settings').json()['meal_slots'] == ['breakfast', 'lunch', 'dinner']
    restored = client.get('/api/meals?start=2026-12-14&days=7').json()
    assert any(r['slot'] == 'lunch' and r['member_id'] == m2 and r['recipe_title'] == 'Caesar Salad' for r in restored)
    assert any(r['slot'] == 'breakfast' and r['member_id'] is None and r['text'] == 'Oatmeal' for r in restored)

print('test_meals_slots PASSED!')
