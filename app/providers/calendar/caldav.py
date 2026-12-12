"""CalDAV calendars, including iCloud (v=57). Read-only in v1. One CalDAV client covers iCloud (app-specific password,
caldav.icloud.com), Nextcloud, Fastmail, Synology, Radicale and other servers. Discovery: /.well-known/caldav →
current-user-principal → calendar-home-set → calendars (VEVENT only). Events come from a calendar-query REPORT with a time range and
recurrences are expanded on the hub. The username and password live in the encrypted store; the login is only ever sent to the
server's own host or a sibling host of the same domain (iCloud hands out pNN-caldav.icloud.com)."""
import time, types, xml.etree.ElementTree as ET
from urllib.parse import urljoin, urlsplit
from ... import netsafe
from . import ics

NS = {'d': 'DAV:', 'c': 'urn:ietf:params:xml:ns:caldav', 'a': 'http://apple.com/ns/ical/', 'cs': 'http://calendarserver.org/ns/'}
P_PRINCIPAL = '<d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>'
P_HOME = '<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>'
P_CALS = ('<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/"><d:prop><d:resourcetype/>'
          '<d:displayname/><a:calendar-color/><c:supported-calendar-component-set/></d:prop></d:propfind>')
Q_EVENTS = ('<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop>'
            '<c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="{s}" end="{e}"/></c:comp-filter>'
            '</c:comp-filter></c:filter></c:calendar-query>')
XML = {'Content-Type': 'application/xml; charset=utf-8'}

def _steps_generic():
    return [{'text': 'Find your server’s CalDAV address. Examples: Nextcloud https://cloud.example.com/remote.php/dav · Fastmail https://caldav.fastmail.com · Synology https://nas:5001/caldav · Radicale https://host:5232'},
            {'text': 'Use an app password if your service offers one (Nextcloud, Fastmail).'},
            {'text': 'Tap Test. The hub finds your calendars and you pick which to show.'}]

icloud = types.SimpleNamespace(
    meta={'id': 'icloud', 'name': 'iCloud Calendar', 'kind': 'calendar', 'auth': 'password', 'ready': True, 'caps': {'read': True, 'write': False},
          'blurb': 'Apple calendars, with an app-specific password. Read-only.', 'server': 'https://caldav.icloud.com'},
    setup={'steps': [
        {'text': 'Sign in at account.apple.com → Sign-In and Security → App-Specific Passwords → Generate. Name it “Clearsky”.', 'link': 'https://account.apple.com/account/manage'},
        {'text': 'Enter your Apple Account email and the generated password (xxxx-xxxx-xxxx-xxxx). Your normal Apple password will not work.'},
        {'text': 'Tap Test, then pick the calendars to show.'}],
        'fields': [{'key': 'username', 'label': 'Apple Account email', 'type': 'email', 'secret': True, 'required': True, 'placeholder': 'name@icloud.com'},
                   {'key': 'password', 'label': 'App-specific password', 'type': 'password', 'secret': True, 'required': True, 'placeholder': 'xxxx-xxxx-xxxx-xxxx'}],
        'picker': True})
generic = types.SimpleNamespace(
    meta={'id': 'caldav', 'name': 'CalDAV (Nextcloud, Fastmail, …)', 'kind': 'calendar', 'auth': 'password', 'ready': True, 'caps': {'read': True, 'write': False},
          'blurb': 'Nextcloud, Fastmail, Synology, Radicale and other CalDAV servers. Read-only.'},
    setup={'steps': _steps_generic(),
           'fields': [{'key': 'server', 'label': 'Server address', 'type': 'url', 'required': True, 'placeholder': 'https://cloud.example.com/remote.php/dav'},
                      {'key': 'username', 'label': 'Username', 'type': 'text', 'secret': True, 'required': True},
                      {'key': 'password', 'label': 'Password or app password', 'type': 'password', 'secret': True, 'required': True}],
           'picker': True})
PROVIDERS = [icloud, generic]

def server_of(pid, cfg):
    return icloud.meta['server'] if pid == 'icloud' else (cfg.get('server') or '').strip().rstrip('/')

def same_site(url, server):
    """The login may go to the server's host, or a sibling under the same parent domain (pNN-caldav.icloud.com for caldav.icloud.com)."""
    a, b = (urlsplit(url).hostname or '').lower(), (urlsplit(server).hostname or '').lower()
    if not a or not b: return False
    if a == b: return True
    parts = b.split('.')
    return len(parts) >= 3 and a.endswith('.' + '.'.join(parts[1:]))

def _auth(secret): return ((secret or {}).get('username') or '', (secret or {}).get('password') or '')

def _dav(method, url, body, depth, secret, server):
    if not same_site(url, server): raise netsafe.NetError('The server pointed to a different site. Check the server address')
    st, hd, raw, final = netsafe.request(method, url, auth=_auth(secret), headers={**XML, 'Depth': str(depth)}, content=body.encode(), what='calendar server')
    if st in (401, 403): raise netsafe.NetError(netsafe.status_error(st, 'calendar server', True))
    if st != 207: raise netsafe.NetError(netsafe.status_error(st, 'calendar server') if st != 200 else 'That address is not a CalDAV server')
    try: root = ET.fromstring(raw)
    except ET.ParseError: raise netsafe.NetError('The server sent a reply the hub could not read')
    return root, final

def _href(resp_root, prop):
    el = resp_root.find(f'.//d:propstat/d:prop/{prop}/d:href', NS)
    return el.text.strip() if el is not None and el.text else None

def discover(server, secret):
    """[{id: absolute calendar URL, name, color}]"""
    if netsafe.check(server): raise netsafe.NetError(netsafe.check(server))
    starts = [server] if urlsplit(server).path not in ('', '/') else []
    starts += [urljoin(server + '/', '/.well-known/caldav'), urljoin(server + '/', '/')]
    principal = None; last = None
    for u in starts:
        try:
            root, final = _dav('PROPFIND', u, P_PRINCIPAL, 0, secret, server)
            h = _href(root, 'd:current-user-principal')
            if h: principal = urljoin(final, h); break
        except netsafe.NetError as e:
            last = e
            if 'refused the login' in str(e): raise
    if not principal: raise last or netsafe.NetError('No CalDAV account found at that address')
    root, final = _dav('PROPFIND', principal, P_HOME, 0, secret, server)
    h = _href(root, 'c:calendar-home-set')
    if not h: raise netsafe.NetError('The server did not say where your calendars are')
    home = urljoin(final, h)
    root, final = _dav('PROPFIND', home, P_CALS, 1, secret, server)
    out = []
    for r in root.findall('d:response', NS):
        href = r.findtext('d:href', '', NS).strip()
        prop = r.find('d:propstat/d:prop', NS)
        if prop is None or prop.find('d:resourcetype/c:calendar', NS) is None: continue
        comps = prop.findall('c:supported-calendar-component-set/c:comp', NS)
        if comps and not any(c.get('name') == 'VEVENT' for c in comps): continue
        color = (prop.findtext('a:calendar-color', '', NS) or '').strip()
        color = color[:7] if len(color) >= 7 and color.startswith('#') else ''
        out.append({'id': urljoin(final, href), 'name': (prop.findtext('d:displayname', '', NS) or '').strip()[:60] or 'Calendar', 'color': color})
    if not out: raise netsafe.NetError('Signed in, but no calendars with events were found')
    return out

def test(cfg, secret, pid='caldav'):
    srv = server_of(pid, cfg)
    if not srv: return {'ok': False, 'error': 'Enter the server address'}
    if not (secret or {}).get('username') or not (secret or {}).get('password'): return {'ok': False, 'error': 'Enter the username and password'}
    cals = discover(srv, secret)
    return {'ok': True, 'name': '', 'summary': f'Signed in. Found {len(cals)} calendar{"s" if len(cals) != 1 else ""}.', 'calendars': cals}

_cache = {}

def _utc(d): return d.astimezone(__import__('datetime').timezone.utc).strftime('%Y%m%dT%H%M%SZ')

def events(conn, secret, s_dt, e_dt):
    import icalendar
    srv = server_of(conn['provider'], conn)
    out = []
    ttl = conn.get('refresh_min', 15) * 60
    for i, c in enumerate(conn.get('calendars') or []):
        if not c.get('on', True): continue
        key = (conn['id'], c['id'], s_dt.isoformat(), e_dt.isoformat())
        hit = _cache.get(key)
        if hit and time.time() - hit[0] < ttl: out += hit[1]; continue
        root, _ = _dav('REPORT', c['id'], Q_EVENTS.format(s=_utc(s_dt), e=_utc(e_dt)), 1, secret, srv)
        evs = []
        for r in root.findall('d:response', NS):
            data = r.findtext('d:propstat/d:prop/c:calendar-data', '', NS)
            if not data: continue
            try: cal = icalendar.Calendar.from_ical(data)
            except Exception: continue
            evs += ics.to_events(cal, s_dt, e_dt, f"{conn['id']}{i}-", 'caldav', f"{conn['id']}:{i}", c.get('name') or conn.get('name') or 'Calendar',
                                 c.get('color') or conn.get('color') or '#b388ff')
        seen = set(); evs = [e for e in evs if not (e['id'] in seen or seen.add(e['id']))]
        if len(_cache) > 200: _cache.clear()
        _cache[key] = (time.time(), evs); out += evs
    return out

def forget(conn_id):
    for k in [k for k in _cache if k[0] == conn_id]: _cache.pop(k, None)

for _p in PROVIDERS:
    _p.test = (lambda pid: (lambda cfg, secret: test(cfg, secret, pid)))(_p.meta['id'])
    _p.events = events; _p.forget = forget; _p.discover = discover
