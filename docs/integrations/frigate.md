# Frigate cameras

Settings → Cameras → Connect Frigate: enter Frigate's address (e.g. `https://frigate.local:8971`) and a Frigate user
(a viewer account is enough). The password is stored encrypted; `FRIGATE_URL`/`FRIGATE_USER`/`FRIGATE_PASSWORD` in the
environment win over Settings. Then add cameras of type **Frigate** and pick the camera name. Live video plays through the hub
(the browser never talks to Frigate directly), so phones and tablets need no Frigate login.
