"""v=46 kitchen timers, stored server-side so they survive reloads and sync between screens.
Row: name, duration_s (the length it was set to, used by Restart), state running|paused|ringing, end_ms (running/ringing: epoch ms when it ends),
remain_ms (paused: ms left). A running timer whose end has passed becomes 'ringing' (checked on every read). Times are epoch ms from the server clock;
responses include server_ms so clients can correct their own clock offset."""
import time
from . import db

MAX_TIMERS = 12
MAX_S = 24 * 3600


def now_ms(): return int(time.time() * 1000)


def _settle():
    db.x("UPDATE timers SET state='ringing' WHERE state='running' AND end_ms<=?", (now_ms(),))


def _row(r):
    return {'id': r['id'], 'name': r['name'], 'duration_s': r['duration_s'], 'state': r['state'], 'end_ms': r['end_ms'], 'remain_ms': r['remain_ms']}


def listing():
    _settle()
    rows = db.q("SELECT * FROM timers ORDER BY CASE state WHEN 'ringing' THEN 0 WHEN 'running' THEN 1 ELSE 2 END, COALESCE(end_ms, 9e15), id")
    return {'timers': [_row(r) for r in rows], 'server_ms': now_ms()}


def _get(tid):
    r = db.q("SELECT * FROM timers WHERE id=?", (tid,))
    if not r: raise KeyError(tid)
    return r[0]


def create(name, seconds):
    seconds = int(seconds)
    if seconds < 1 or seconds > MAX_S: raise ValueError('timer must be between 1 second and 24 hours')
    if len(db.q("SELECT id FROM timers")) >= MAX_TIMERS: raise ValueError(f'at most {MAX_TIMERS} timers')
    name = (name or '').strip()[:40]
    n = now_ms()
    db.x("INSERT INTO timers(name,duration_s,state,end_ms,created_ms) VALUES(?,?,'running',?,?)", (name, seconds, n + seconds * 1000, n))
    return listing()


def action(tid, act, seconds=None):
    _settle(); t = _get(tid); n = now_ms()
    if act == 'pause':
        if t['state'] == 'running':
            db.x("UPDATE timers SET state='paused', remain_ms=?, end_ms=NULL WHERE id=?", (max(0, t['end_ms'] - n), tid))
    elif act == 'resume':
        if t['state'] == 'paused':
            db.x("UPDATE timers SET state='running', end_ms=?, remain_ms=NULL WHERE id=?", (n + max(1000, t['remain_ms'] or 0), tid))
    elif act == 'restart':
        db.x("UPDATE timers SET state='running', end_ms=?, remain_ms=NULL WHERE id=?", (n + t['duration_s'] * 1000, tid))
    elif act == 'cancel':
        db.x("DELETE FROM timers WHERE id=?", (tid,))
    elif act == 'dismiss':
        db.x("DELETE FROM timers WHERE id=?", (tid,))
    elif act == 'add':  # +1 min / -1 min while running or paused; snooze from ringing (+1 / +5 min)
        d = int(seconds or 0)
        if abs(d) > 3600 * 6: raise ValueError('bad adjustment')
        if t['state'] == 'ringing':
            if d <= 0: raise ValueError('snooze must be positive')
            db.x("UPDATE timers SET state='running', end_ms=?, duration_s=? WHERE id=?", (n + d * 1000, d, tid))
        elif t['state'] == 'running':
            left = t['end_ms'] - n + d * 1000
            if left <= 0: db.x("UPDATE timers SET state='ringing', end_ms=? WHERE id=?", (n, tid))
            else: db.x("UPDATE timers SET end_ms=?, duration_s=MAX(1, duration_s+?) WHERE id=?", (n + left, d, tid))
        elif t['state'] == 'paused':
            left = max(0, (t['remain_ms'] or 0) + d * 1000)
            db.x("UPDATE timers SET remain_ms=?, duration_s=MAX(1, duration_s+?) WHERE id=?", (max(1000, left) if left else 1000, d, tid))
    elif act == 'rename':
        db.x("UPDATE timers SET name=? WHERE id=?", ((seconds or '').strip()[:40] if isinstance(seconds, str) else t['name'], tid))
    else:
        raise ValueError('unknown action')
    return listing()
