"""ICS / webcal calendar links (v=57). Read-only. Several links can coexist; each has its own refresh interval, color and an optional
login. The link itself is stored in the encrypted store (a private feed address works like a password). ETag / Last-Modified
caching, an 8 MB cap, and every fetch goes through netsafe (SSRF guard)."""
import time, hashlib, datetime as dt
from ... import netsafe, config

meta = {'id': 'ics', 'name': 'Calendar link (ICS)', 'kind': 'calendar', 'auth': 'none|basic', 'ready': True,
        'caps': {'read': True, 'write': False}, 'blurb': 'Any calendar that gives you an iCal / ICS / webcal link. Read-only.'}
setup = {
    'steps': [
        {'text': 'Google Calendar: Settings → your calendar → Integrate calendar → “Secret address in iCal format”.', 'link': 'https://calendar.google.com/calendar/r/settings'},
        {'text': 'Outlook.com / Microsoft 365: Settings → Calendar → Shared calendars → Publish a calendar → copy the ICS link.', 'link': 'https://outlook.live.com/calendar/0/options/calendar/SharedCalendars'},
        {'text': 'School, team and sports sites: look for “Subscribe”, “iCal” or “webcal”.'},
        {'text': 'Published links can lag behind by a few hours. That is the calendar service, not the hub.'}],
    'fields': [
        {'key': 'url', 'label': 'Calendar link', 'type': 'url', 'secret': True, 'required': True, 'placeholder': 'https://… or webcal://…'},
        {'key': 'username', 'label': 'Username (only if the link asks for one)', 'type': 'text', 'secret': True, 'advanced': True},
        {'key': 'password', 'label': 'Password', 'type': 'password', 'secret': True, 'advanced': True}],
    'picker': False,
}

_cache = {}   # conn id -> {'url_h', 'etag', 'lm', 'body', 'cal', 't'}

def _iso(v):
    if v is None: return None
    if isinstance(v, dt.datetime):
        if v.tzinfo is None: v = v.replace(tzinfo=config.TZ)
        return v.astimezone(config.TZ).isoformat()
    return v.isoformat()

def parse(raw):
    import icalendar
    try: return icalendar.Calendar.from_ical(raw)
    except Exception: raise netsafe.NetError('That address did not return a calendar (ICS) file')

def to_events(cal, s_dt, e_dt, idp, source, calendar, cal_name, color):
    """Expand VEVENTs (recurrences included) between s_dt and e_dt into hub events. Same shape as the pre-v=57 iCal events."""
    import recurring_ical_events
    out = []
    for e in recurring_ical_events.of(cal).between(s_dt, e_dt):
        ds = e.get('DTSTART')
        if ds is None: continue
        ds = ds.dt; de = e.get('DTEND').dt if e.get('DTEND') else None
        all_day = not isinstance(ds, dt.datetime)
        if all_day and de is not None and not isinstance(de, dt.datetime) and de > ds:
            de = de - dt.timedelta(days=1)  # DTEND is exclusive for all-day events
        out.append({'id': idp + hashlib.md5((str(e.get('UID')) + _iso(ds)).encode()).hexdigest()[:12], 'source': source, 'calendar': calendar,
                    'calendarName': cal_name, 'title': str(e.get('SUMMARY', '(no title)')), 'start': _iso(ds), 'end': _iso(de),
                    'allDay': all_day, 'location': str(e.get('LOCATION', '') or ''), 'notes': str(e.get('DESCRIPTION', '') or ''),
                    'color': color, 'editable': False})
    return out

def _auth(secret):
    u, p = (secret or {}).get('username') or '', (secret or {}).get('password') or ''
    return (u, p) if (u or p) else None

def fetch(conn_id, secret, ttl):
    """Parsed calendar for a connection, refreshed at most every ttl seconds (conditional GET when the server supports it)."""
    url = netsafe.norm_url((secret or {}).get('url'))
    if not url: raise netsafe.NetError('The calendar link is missing. Edit this calendar and paste the link again')
    uh = hashlib.sha256(url.encode()).hexdigest()
    c = _cache.get(conn_id)
    if c and c['url_h'] != uh: c = None
    if c and time.time() - c['t'] < ttl: return c['cal']
    h = {'Accept': 'text/calendar, */*;q=0.5'}
    if c and c.get('etag'): h['If-None-Match'] = c['etag']
    if c and c.get('lm'): h['If-Modified-Since'] = c['lm']
    st, hd, body, _ = netsafe.request('GET', url, auth=_auth(secret), headers=h, what='calendar server')
    if st == 304 and c:
        c['t'] = time.time(); return c['cal']
    if st != 200: raise netsafe.NetError(netsafe.status_error(st, 'calendar server', bool(_auth(secret))))
    cal = parse(body)
    _cache[conn_id] = {'url_h': uh, 'etag': hd.get('etag'), 'lm': hd.get('last-modified'), 'cal': cal, 't': time.time()}
    return cal

def forget(conn_id): _cache.pop(conn_id, None)

def test(cfg, secret):
    url = netsafe.norm_url((secret or {}).get('url'))
    if not url: return {'ok': False, 'error': 'Paste the calendar link'}
    st, hd, body, _ = netsafe.request('GET', url, auth=_auth(secret), headers={'Accept': 'text/calendar, */*;q=0.5'}, what='calendar server')
    if st != 200: return {'ok': False, 'error': netsafe.status_error(st, 'calendar server', bool(_auth(secret)))}
    cal = parse(body)
    now = dt.datetime.now(config.TZ)
    n = len(to_events(cal, now - dt.timedelta(days=30), now + dt.timedelta(days=60), 't', 'ical', 't', '', ''))
    name = str(cal.get('X-WR-CALNAME') or '').strip()[:60]
    return {'ok': True, 'name': name, 'summary': f'Found {n} event{"s" if n != 1 else ""} in the last month and next two months.', 'calendars': []}

def events(conn, secret, s_dt, e_dt):
    cal = fetch(conn['id'], secret, conn.get('refresh_min', 15) * 60)
    return to_events(cal, s_dt, e_dt, conn['id'] + '-', 'ical', conn['id'], conn.get('name') or 'Calendar', conn.get('color') or '#b388ff')
