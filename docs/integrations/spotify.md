# Spotify (Advanced)

Spotify requires each install to use its own developer app, and playback control needs Spotify Premium.

1. At developer.spotify.com create an app (Web API). Add a redirect URI: `https://<HUB_PUBLIC_HOST>/api/spotify/callback`
   if the hub has a public HTTPS name, otherwise `http://127.0.0.1:8765/callback` (the sign-in page explains how to finish
   from that address).
2. Settings → Music → Spotify (Advanced): enter the client ID and secret (stored encrypted) and sign in. Several household
   accounts can be connected.
3. Music plays on your Spotify devices (speakers, phones); pick the default device in the Spotify card.

In the Playlists view, star playlists as favorites, hide playlists you don't want shown, and sort them manually or by last played.
