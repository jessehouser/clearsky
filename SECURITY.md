# Security

Please report vulnerabilities privately: use **Security → Report a vulnerability** on this repository (GitHub private
vulnerability reporting). Don't open a public issue for security problems.

Include what you found, how to reproduce it, and the version (Settings → About) or commit. Fixes ship on `main` and in the
`ghcr.io/jessehouser/clearsky` image.

## Design notes
- Clearsky is meant for a home network. By default it only answers private (LAN) addresses (`HUB_NETGUARD=lan`).
  Don't expose it to the internet without a VPN or an authenticating proxy in front.
- Sign-ins and tokens are encrypted at rest with `secret.key` and never sent to the browser. The Settings PIN is hashed,
  with a lockout after repeated wrong tries.
- `HUB_TRUST_PEER_HEADER` must be `off` unless a reverse proxy on the same host sets `X-Hub-Peer`.
