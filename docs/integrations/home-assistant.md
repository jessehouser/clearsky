# Home Assistant speakers

Settings → Music → Home Assistant: enter Home Assistant's address (e.g. `http://homeassistant.local:8123`) and a
long-lived access token (Home Assistant → your profile → Security → Long-lived access tokens). The token is stored encrypted.
Music → Speakers then lists your `media_player` entities: play/pause, next, volume, seek and browsing their media.
Create a dedicated Home Assistant user for the hub if you want to limit what the token can do.
