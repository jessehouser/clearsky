"""Regression tests for chore assignment (no auto-assign) and rewards week-close countdown/floor logic."""
import datetime as dt
import os, tempfile

d = tempfile.mkdtemp(prefix='cs-cr-')
clock_file = os.path.join(d, 'now.txt')
os.environ['HUB_DATA_DIR'] = d
os.environ['HUB_DB'] = os.path.join(d, 'clearsky.db')
os.environ['HUB_SECRET_KEY_FILE'] = os.path.join(d, 'secret.key')
os.environ['HUB_TZ'] = 'America/Chicago'
os.environ['HUB_TRUST_PEER_HEADER'] = 'off'
os.environ['HUB_FAKE_NOW_FILE'] = clock_file

def set_now(iso):
    with open(clock_file, 'w') as f:
        f.write(iso)

set_now('2026-12-18T17:58:00-06:00')

from fastapi.testclient import TestClient
from app import db, main, rewards

with TestClient(main.app, client=('127.0.0.1', 50000)) as client:
    # --- 1. Chore assignment tests ---
    m1 = client.post('/api/members', json={'name': 'Alex', 'color': '#5ec8ff', 'emoji': 'A'}).json()['id']
    m2 = client.post('/api/members', json={'name': 'Sam', 'color': '#ff9f5a', 'emoji': 'S'}).json()['id']

    # One-off chore without member stays unassigned
    c1 = client.post('/api/chores', json={'title': 'Wipe counter', 'recurrence': 'none', 'points': 1}).json()['id']
    r1 = db.q1('SELECT * FROM chores WHERE id=?', (c1,))
    assert r1['member_id'] is None and r1['rotate'] == 0
    assert db.q('SELECT * FROM chore_assignees WHERE chore_id=?', (c1,)) == []

    # Recurring chore without member stays unassigned even if rotate=1 is sent
    c2 = client.post('/api/chores', json={'title': 'Take out trash', 'recurrence': 'daily', 'rotate': 1, 'points': 2}).json()['id']
    r2 = db.q1('SELECT * FROM chores WHERE id=?', (c2,))
    assert r2['member_id'] is None and r2['rotate'] == 0
    # Completing it as Alex credits Alex WITHOUT assigning the recurring chore to Alex
    res = client.post(f'/api/chores/{c2}/done', json={'member_id': m1, 'member_ids': [m1]}).json()
    assert res['ok'] is True
    r2_after = db.q1('SELECT * FROM chores WHERE id=?', (c2,))
    assert r2_after['member_id'] is None
    assert db.q('SELECT * FROM chore_assignees WHERE chore_id=?', (c2,)) == []

    # Explicitly assigned recurring chore preserves its assignee (and rotates only when explicitly set)
    c3 = client.post('/api/chores', json={'title': 'Feed dog', 'recurrence': 'daily', 'member_ids': [m1], 'rotate': 0, 'points': 1}).json()['id']
    assert db.q1('SELECT member_id, rotate FROM chores WHERE id=?', (c3,)) == {'member_id': m1, 'rotate': 0}
    client.post(f'/api/chores/{c3}/done', json={'member_id': m2, 'member_ids': [m2]})
    assert db.q1('SELECT member_id FROM chores WHERE id=?', (c3,))['member_id'] == m1

    # Explicitly assigned rotating chore updates both chores.member_id and chore_assignees
    c4 = client.post('/api/chores', json={'title': 'Dishes', 'recurrence': 'daily', 'member_ids': [m1], 'rotate': 1, 'points': 1}).json()['id']
    done4 = client.post(f'/api/chores/{c4}/done', json={'member_id': m1, 'member_ids': [m1]}).json()
    assert db.q1('SELECT member_id FROM chores WHERE id=?', (c4,))['member_id'] == m2
    assert [r['member_id'] for r in db.q('SELECT member_id FROM chore_assignees WHERE chore_id=?', (c4,))] == [m2]
    client.post(f"/api/chores/undo/{done4['id']}")
    assert db.q1('SELECT member_id FROM chores WHERE id=?', (c4,))['member_id'] == m1
    assert [r['member_id'] for r in db.q('SELECT member_id FROM chore_assignees WHERE chore_id=?', (c4,))] == [m1]

    # --- 2. Rewards countdown & floor tests ---
    # Set close to Saturday (5) 17:00
    st = client.put('/api/rewards/settings', json={'close_day': 5, 'close_time': '17:00'}).json()
    assert st['week']['end'] == '2026-12-19T17:00:00-06:00', st['week']
    assert st['week']['closes_label'] == 'Sat 5:00 PM'
    assert 22 * 3600 < st['week']['remaining_s'] < 24 * 3600, st['week']['remaining_s']

    # Inject stale far-future floor (exact CT107 bug state: open_start Sun Dec 13, floor Sat Dec 26)
    rw_st = rewards.state()
    rw_st['open_start'] = '2026-12-13T18:44:44-06:00'
    rw_st['changed_at'] = '2026-12-07T23:21:14-06:00'
    rw_st['floor'] = '2026-12-26T17:00:00-06:00'
    rewards.save_state(rw_st)
    rewards.init()
    assert 'floor' not in rewards.state(), rewards.state()
    st2 = client.get('/api/rewards/state').json()
    assert st2['week']['end'] == '2026-12-19T17:00:00-06:00', st2['week']
    assert 22 * 3600 < st2['week']['remaining_s'] < 24 * 3600

    # Manual close-now on Sunday (6 days before Sat close) must NOT skip upcoming Saturday
    set_now('2026-12-13T18:45:00-06:00')
    rw_st = rewards.state(); rw_st['open_start'] = '2026-12-12T17:00:00-06:00'; rewards.save_state(rw_st)
    assert client.post('/api/rewards/close-now', json={'confirm': True}).status_code == 200
    assert 'floor' not in rewards.state()
    assert client.get('/api/rewards/state').json()['week']['end'] == '2026-12-19T17:00:00-06:00'

    # Manual close-now on Saturday 15:00 (2h before Sat 17:00) skips imminent 17:00 -> next Saturday Dec 26
    set_now('2026-12-19T15:00:00-06:00')
    assert client.post('/api/rewards/close-now', json={'confirm': True}).status_code == 200
    assert rewards.state().get('floor') == '2026-12-19T17:00:00-06:00'
    assert client.get('/api/rewards/state').json()['week']['end'] == '2026-12-26T17:00:00-06:00'

    # Changing close_day/close_time clears floor and immediately re-targets
    st3 = client.put('/api/rewards/settings', json={'close_day': 6, 'close_time': '18:00'}).json()
    assert 'floor' not in rewards.state()
    assert st3['week']['end'] == '2026-12-20T18:00:00-06:00', st3['week']

    # Right after Sat 5:01 PM -> next week (~6d 23h)
    set_now('2026-12-19T17:01:00-06:00')
    st4 = client.put('/api/rewards/settings', json={'close_day': 5, 'close_time': '17:00'}).json()
    assert st4['week']['end'] == '2026-12-26T17:00:00-06:00', st4['week']
    assert 6 * 86400 + 23 * 3600 <= st4['week']['remaining_s'] < 7 * 86400

print('test_chores_rewards PASSED!')
