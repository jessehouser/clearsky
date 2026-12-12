"""Microsoft 365 / Outlook.com (planned: Graph device-code sign-in with the shared Clearsky app ID, read-only first). Not ready yet:
the shared app registration's client ID is still needed."""
meta = {'id': 'microsoft', 'name': 'Outlook / Microsoft 365', 'kind': 'calendar', 'auth': 'device_code', 'ready': False,
        'caps': {'read': True, 'write': False}, 'blurb': 'Sign in with a code. Read-only.'}
setup = {}
