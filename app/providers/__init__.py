"""Integration provider registry (v=57). Each provider module declares `meta` (id, name, kind, auth, capability flags, ready) and
`setup` (declarative steps and fields, so Settings can render any provider without provider-specific UI code), plus its data calls.
Calendar providers: test(cfg, secret), events(conn, secret, start, end). Music providers arrive in a later release."""
from importlib import import_module

CALENDAR = {}
_ORDER = ['google', 'ics', 'icloud', 'caldav', 'microsoft']

def _load():
    for name in ('google', 'ics', 'caldav', 'microsoft'):
        m = import_module(f'.calendar.{name}', __name__)
        for p in getattr(m, 'PROVIDERS', [m]):
            CALENDAR[p.meta['id']] = p
_load()

def get(pid): return CALENDAR.get(pid)

def describe(kind='calendar', all_=False):
    """Public catalog for Settings / the setup wizard: meta + setup steps. Never contains secrets."""
    out = []
    for pid in _ORDER:
        p = CALENDAR.get(pid)
        if p and (all_ or p.meta.get('ready')): out.append({**p.meta, 'setup': getattr(p, 'setup', {})})
    return out
