# RTSP, MJPEG and snapshot cameras (no Frigate)

- **Snapshot / MJPEG URL**: Settings → Cameras → Add → type Snapshot or MJPEG, paste the camera's LAN URL; a username and
  password can be saved (encrypted).
- **RTSP via the bundled go2rtc (Docker)**: copy `go2rtc.yaml.example` to `go2rtc.yaml`, list each camera under `streams:`
  (e.g. `front_door: rtsp://user:pass@192.168.1.50:554/stream1`), set `CLEARSKY_GO2RTC_URL=http://go2rtc:1984` and run
  `docker compose --profile cameras up -d`. In Settings add a camera of type **RTSP** with stream name `front_door`.
  go2rtc is only on the internal Compose network; nothing is published.
- **Your own go2rtc** (no Docker): set `HUB_GO2RTC_URL=http://<go2rtc-host>:1984`.
