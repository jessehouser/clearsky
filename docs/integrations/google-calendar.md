# Google Calendar (two-way)

Settings → Calendar & Accounts → Google. Two ways to connect:

- **Service account (recommended for a shared family calendar)**: in Google Cloud, create a project, enable the Google
  Calendar API, create a service account and a JSON key. Paste the key in Settings (stored encrypted) or put the file at
  `GOOGLE_SA_FILE`. In Google Calendar, share the family calendar with the service account's email ("Make changes to events"),
  then enter that calendar's ID in Settings.
- **Sign in with Google**: create an OAuth client (Desktop or Web) in Google Cloud, enter its client ID and secret in Settings,
  and follow the sign-in steps shown there.

Events created on the hub go to the pinned calendar (or the one named by `HUB_HOME_CALENDAR`).
