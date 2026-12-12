"""Google Calendar (v=57 catalog entry). The working code stays in calsrc.py; existing setups are unchanged. Two ways in:
a service account (default: no consent screen, never expires) or the household's own Google Cloud OAuth client."""
meta = {'id': 'google', 'name': 'Google Calendar', 'kind': 'calendar', 'auth': 'service_account|oauth', 'single': True, 'ready': True,
        'caps': {'read': True, 'write': True}, 'blurb': 'Two-way: see and add events on one shared Google calendar.'}
setup = {
    'default': 'service_account',
    'paths': {
        'service_account': {'title': 'Service account (recommended)', 'steps': [
            {'text': 'Open Google Cloud Console and create a project (any name).', 'link': 'https://console.cloud.google.com/projectcreate'},
            {'text': 'Enable the Google Calendar API for that project.', 'link': 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com'},
            {'text': 'Create a service account (IAM & Admin → Service accounts → Create). No roles are needed.', 'link': 'https://console.cloud.google.com/iam-admin/serviceaccounts'},
            {'text': 'Open the service account → Keys → Add key → JSON. A .json file downloads.'},
            {'text': 'Paste the contents of that file below (or load the file).'},
            {'text': 'In Google Calendar, open your calendar’s Settings and sharing → Share with specific people → add the service account’s email with “Make changes to events”.', 'link': 'https://calendar.google.com/calendar/r/settings'},
            {'text': 'Copy the Calendar ID from “Integrate calendar” on the same page and paste it below.'}]},
        'oauth': {'title': 'Sign in with your own Google project', 'steps': [
            {'text': 'Create a project and enable the Google Calendar API (steps 1–2 above).'},
            {'text': 'OAuth consent screen: User type External. Add yourself as a test user.', 'link': 'https://console.cloud.google.com/auth/overview'},
            {'text': 'Important: click “Publish app” (In production). In Testing mode Google signs the hub out every 7 days. The app stays unverified; you will see an “unverified app” warning once. Click Advanced → Continue.'},
            {'text': 'Credentials → Create credentials → OAuth client ID → Desktop app. Copy the client ID and secret below.', 'link': 'https://console.cloud.google.com/apis/credentials'}]},
    },
    'note': 'Google does not allow calendar access through a TV-style sign-in code, so these are the two options.',
}
