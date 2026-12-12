"""Tab registry + household tab visibility (v=56). Setting 'tabs' = {"order": [...], "hidden": [...]}; missing or older entries
mean every tab visible in the default order, so existing installs are unchanged. Settings is not a tab here: it can never be hidden.
Hiding is a UI choice (and stops that tab's background work), not access control: the API stays reachable."""
REGISTRY = [  # id, label (default order)
    ('calendar', 'Calendar'), ('chores', 'Chores'), ('meals', 'Meals'), ('cameras', 'Cameras'), ('music', 'Music'), ('weather', 'Weather')]
IDS = [k for k, _ in REGISTRY]
LABELS = dict(REGISTRY)
PRESETS = {  # for the setup wizard (plan 5): visible tabs, in order
    'everything': IDS[:], 'organizer': ['calendar', 'chores', 'meals'], 'calendar': ['calendar'], 'cameras': ['cameras']}

def clean(v, strict=False):
    """Normalise {order, hidden}. strict: raise ValueError on unknown ids, duplicates or zero visible tabs."""
    v = v if isinstance(v, dict) else {}
    order, hidden = v.get('order') or [], v.get('hidden') or []
    if not isinstance(order, list) or not isinstance(hidden, list):
        if strict: raise ValueError('tabs.order and tabs.hidden must be lists')
        order, hidden = [], []
    if strict:
        bad = [x for x in order + hidden if x not in IDS]
        if bad: raise ValueError('Unknown tab: ' + ', '.join(map(str, bad))[:80])
        if len(set(order)) != len(order): raise ValueError('A tab is listed twice')
    o = [x for i, x in enumerate(order) if x in IDS and x not in order[:i]]
    o += [x for x in IDS if x not in o]                      # tabs added in later versions appear at the end, visible
    h = [x for x in o if x in hidden]
    if len(h) == len(o):
        if strict: raise ValueError('At least one tab must stay visible')
        h = []
    return {'order': o, 'hidden': h}

def state(db):
    return clean(db.get_setting('tabs'))

def visible(db):
    s = state(db); return [x for x in s['order'] if x not in s['hidden']]

def is_hidden(db, tab):
    try: return tab in state(db)['hidden']
    except Exception: return False

def describe(db):
    s = state(db)
    return {**s, 'visible': [x for x in s['order'] if x not in s['hidden']], 'registry': [{'id': k, 'label': l} for k, l in REGISTRY],
            'presets': PRESETS, 'locked': ['settings']}
