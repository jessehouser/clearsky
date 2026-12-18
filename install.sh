#!/usr/bin/env bash
# Clearsky installer for Debian/Ubuntu (VM, LXC or bare metal).
#   curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash
#   sudo bash install.sh              from a checkout: fresh install (or repair: safe to run again)
#   sudo bash install.sh --upgrade    snapshot the database, update the app and dependencies, restart (settings and data are kept; --update does the same)
#   curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash -s -- --upgrade    the same, piped
# Options: --port N (default 8000)  --with-nginx (optional reverse proxy on :80)  --no-start (don't touch systemd; for images/containers)
#          --ref REF (branch/tag/commit to fetch when not run from a checkout, default main; or CLEARSKY_REF)
#          --repo URL (or CLEARSKY_REPO)  --yes (never prompt)   Piped with options: ... | sudo bash -s -- --upgrade
# Names: user 'clearsky', app /opt/clearsky, config /etc/clearsky, data /var/lib/clearsky, service clearsky.service.
[ -f "${BASH_SOURCE[0]:-}" ] && grep -q "$(printf '\r')" "${BASH_SOURCE[0]}" && { echo "install.sh has Windows (CRLF) line endings. Fix: sed -i 's/\r\$//' install.sh   (or dos2unix install.sh), then run it again." >&2; exit 1; } # crlf-guard
main(){
set -Eeuo pipefail
umask 022   # a restrictive root umask must not make the app or venv unreadable to the service user
APP=/opt/clearsky; ETC=/etc/clearsky; DATA=/var/lib/clearsky; USR=clearsky; SVC=clearsky; PORT=8000
UPGRADE=0; NGINX=0; START=1; ASSUME_YES=0; PORT_SET=0; NGINX_SET=0
REPO="${CLEARSKY_REPO:-https://github.com/jessehouser/clearsky}"; REF="${CLEARSKY_REF:-main}"; SRC="${CLEARSKY_SRC:-}"
usage(){ sed -n '2,10p' <<'U'
#   curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash
#   sudo bash install.sh              from a checkout: fresh install (or repair: safe to run again)
#   sudo bash install.sh --upgrade    snapshot the database, update the app and dependencies, restart (settings and data are kept; --update does the same)
#   curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash -s -- --upgrade    the same, piped
# Options: --port N (default 8000)  --with-nginx (optional reverse proxy on :80)  --no-start (containers without systemd)
#          --ref REF (branch/tag/commit to fetch when not run from a checkout, default main)  --repo URL  --yes (never prompt)
U
}
while [ $# -gt 0 ]; do case "$1" in
  --upgrade|--update) UPGRADE=1;; --with-nginx) NGINX=1; NGINX_SET=1;; --no-start) START=0;; -y|--yes) ASSUME_YES=1;;
  --port) PORT="${2:?--port needs a number}"; PORT_SET=1; shift;;
  --ref) REF="${2:?--ref needs a branch, tag or commit}"; shift;;
  --repo) REPO="${2:?--repo needs a URL}"; shift;;
  -h|--help) usage; exit 0;;
  *) echo "Unknown option: $1" >&2; exit 2;; esac; shift; done
say(){ printf '\033[1m==> %s\033[0m\n' "$*"; }
die(){ echo "ERROR: $*" >&2; exit 1; }
trap 'echo "install.sh stopped at line $LINENO. A \"Permission denied\" / \"os error 13\" here usually means: not run with sudo, a noexec /tmp or /opt, or a checkout on a Windows drive (/mnt/c). See README > Troubleshooting." >&2' ERR

# --- environment checks (before anything is changed) ---
case "$(uname -s 2>/dev/null)" in MINGW*|MSYS*|CYGWIN*) die "This installer is for Linux, not Windows. On Windows use Docker Desktop (WSL 2 backend): docker compose up -d. Or open an Ubuntu (WSL) terminal and run it from the Linux filesystem (cd ~), not /mnt/c.";; esac
[ "$(id -u)" = 0 ] || die "Run with sudo: sudo bash install.sh   (or: curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash)"
command -v apt-get >/dev/null 2>&1 || die "This installer needs Debian or Ubuntu (apt). On other systems use Docker: docker compose up -d"
IS_WSL=0; if [ -n "${WSL_DISTRO_NAME:-}" ] || grep -qi microsoft /proc/version 2>/dev/null; then IS_WSL=1
  echo "WSL detected. Docker Desktop (docker compose up -d) is the simplest way on Windows. Installing here also works from the Linux filesystem; keep the checkout under ~ rather than /mnt/c, and enable systemd (/etc/wsl.conf: [boot] systemd=true, then 'wsl --shutdown') to run it as a service." >&2; fi
[[ "$PORT" =~ ^[0-9]+$ ]] && [ "$PORT" -ge 1 ] && [ "$PORT" -le 65535 ] || die "Bad port: $PORT"
have_systemd(){ [ "$START" = 1 ] && [ -d /run/systemd/system ]; }

# questions: asked on the terminal (/dev/tty, opened once) even when the script itself is piped; --yes or no usable terminal = defaults
TTY_FD=""
if [ "$ASSUME_YES" = 0 ] && ( : </dev/tty >/dev/tty ) 2>/dev/null; then exec 3<>/dev/tty && TTY_FD=3 || true; fi
exec </dev/null   # from here on nothing reads the script pipe or the keyboard except through fd 3
ask(){  # ask VAR "question" default   (sets VAR; never run in a subshell, so no second /dev/tty open)
  local a="" def="$3" got=0 had="$TTY_FD"
  if [ -n "$TTY_FD" ]; then
    if printf '%s [%s]: ' "$2" "$def" >&3 2>/dev/null; then
      if IFS= read -r -u 3 a 2>/dev/null; then got=1; else printf '\n' >&3 2>/dev/null || true; fi
    else TTY_FD=""; fi
  fi
  if [ "$got" = 0 ]; then a="$def"; if [ "$ASSUME_YES" = 1 ]; then :; else [ -z "$had" ] || echo "    $2: no answer could be read from the terminal, using the default ($def)" >&2; fi; fi
  printf -v "$1" '%s' "${a:-$def}"
}

# a private, writable, executable temp folder (pip may build wheels there; /tmp is sometimes noexec); never HOME or the invoking user's files
WORK=""
for base in "${TMPDIR:-/tmp}" /var/tmp /root /opt; do
  [ -d "$base" ] && [ -w "$base" ] || continue
  d=$(mktemp -d "$base/clearsky-install.XXXXXX" 2>/dev/null) || continue
  printf '#!/bin/sh\nexit 0\n' > "$d/t"; chmod 700 "$d/t"
  if "$d/t" 2>/dev/null; then WORK=$d; break; fi; rm -rf "$d"
done
[ -n "$WORK" ] || die "No temp folder that allows running programs (is /tmp mounted noexec?). Re-run with TMPDIR=/some/executable/folder"
LOG=/var/log/clearsky-install.log; : > "$LOG" 2>/dev/null || LOG="$WORK/install.log"
run(){  # run a quiet step: never reads our stdin, output goes to the log, and a failure shows the log's tail
  local rc=0; "$@" </dev/null >>"$LOG" 2>&1 || rc=$?
  [ "$rc" = 0 ] || { echo "ERROR: step failed (exit $rc): $*" >&2; echo "---- last lines of $LOG:" >&2; tail -n 20 "$LOG" >&2; return "$rc"; }
}
FINISHED=0
trap 'rc=$?; [ "$FINISHED" = 1 ] || echo "Clearsky install did not finish (exit $rc). Details: $LOG" >&2; rm -rf "$WORK"' EXIT
mkdir -p "$WORK/tmp" "$WORK/home"
export TMPDIR="$WORK/tmp" HOME="$WORK/home" XDG_CACHE_HOME="$WORK/home/.cache" CARGO_HOME="$WORK/home/.cargo" PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
export DEBIAN_FRONTEND=noninteractive

# --- find the code: this checkout, or download main (or --ref) ---
if [ -z "$SRC" ] && [ -f "${BASH_SOURCE[0]:-}" ]; then d="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || true)"; [ -f "$d/app/main.py" ] && SRC="$d"; fi
if [ -z "$SRC" ]; then
  say "Downloading Clearsky ($REF)"
  for p in curl ca-certificates tar gzip; do dpkg -s "$p" </dev/null >/dev/null 2>&1 || NEED="${NEED:-} $p"; done
  [ -z "${NEED:-}" ] || { echo "    Installing $NEED ..."; run apt-get update -qq; run apt-get install -y -qq --no-install-recommends $NEED; }
  mkdir -p "$WORK/src"
  if curl -fsSL --retry 2 -o "$WORK/src.tgz" "$REPO/archive/$REF.tar.gz" </dev/null 2>/dev/null && tar xzf "$WORK/src.tgz" -C "$WORK/src" --strip-components=1 </dev/null; then :
  elif command -v git >/dev/null 2>&1 && GIT_TERMINAL_PROMPT=0 git clone -q --depth 1 --branch "$REF" "$REPO" "$WORK/src" </dev/null 2>/dev/null; then :
  else die "Could not download $REPO ($REF). Check the network and the --repo/--ref values, or clone the repository and run: sudo bash install.sh (from inside the clone)."; fi
  SRC="$WORK/src"
fi
[ -f "$SRC/app/main.py" ] && [ -f "$SRC/deploy/requirements.txt" ] || die "Not a Clearsky checkout: $SRC"
case "$SRC" in /mnt/[a-z]|/mnt/[a-z]/*) echo "Note: $SRC is on a Windows drive; files there have odd permissions and line endings, so the installer copies and normalizes what it needs." >&2;; esac
# normalized copies (a Windows checkout can turn these text files into CRLF)
tr -d '\r' < "$SRC/deploy/requirements.txt" > "$WORK/requirements.txt"
tr -d '\r' < "$SRC/deploy/nginx-clearsky.conf" > "$WORK/nginx-clearsky.conf"

if [ "$UPGRADE" = 1 ]; then  # upgrade: needs an existing install; never asks anything; keeps the port from the config file
  [ -d "$APP/app" ] && [ -f "$ETC/clearsky.env" ] || die "Nothing to upgrade: no Clearsky install found ($APP and $ETC/clearsky.env). For a first install, run without --upgrade/--update: curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash"
  if [ "$PORT_SET" = 0 ]; then P=$(sed -n 's/^HUB_PORT=\([0-9][0-9]*\).*/\1/p' "$ETC/clearsky.env" | tail -n 1); [ -z "$P" ] || PORT=$P; fi
fi

if [ "$UPGRADE" = 0 ] && [ ! -f "$ETC/clearsky.env" ]; then  # first install: offer the two real choices (skipped with --yes, --port and --with-nginx)
  [ -n "$TTY_FD" ] || [ "$ASSUME_YES" = 1 ] || { [ "$PORT_SET" = 1 ] && [ "$NGINX_SET" = 1 ]; } || echo "    No terminal for questions: using the defaults (port $PORT, no nginx). Use --port N and --with-nginx to choose." >&2
  if [ "$PORT_SET" = 0 ]; then ask ANS "Port to listen on" "$PORT"; PORT="$ANS"; [[ "$PORT" =~ ^[0-9]+$ ]] && [ "$PORT" -ge 1 ] && [ "$PORT" -le 65535 ] || die "Bad port: $PORT"; fi
  echo "    Port: $PORT"
  if [ "$NGINX_SET" = 0 ]; then ask ANS "Put nginx in front (optional)? y/N" "n"; case "$ANS" in y|Y|yes|YES|Yes) NGINX=1;; esac; fi
  echo "    nginx: $([ "$NGINX" = 1 ] && echo yes || echo no)"
fi

say "Installing system packages (this can take a few minutes)..."
PKGS="python3 python3-venv python3-pip ffmpeg ca-certificates tzdata rsync"; [ "$NGINX" = 1 ] && PKGS="$PKGS nginx"
missing=$(for p in $PKGS; do dpkg -s "$p" </dev/null >/dev/null 2>&1 || echo "$p"; done)
if [ -n "$missing" ]; then echo "    Installing:" $missing; run apt-get update -qq; run apt-get install -y -qq --no-install-recommends $missing; else echo "    Already installed."; fi
python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' || die "Python 3.11 or newer is required"

say "User and folders"
id "$USR" >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin "$USR" </dev/null
install -d -m 755 "$APP"; install -d -m 750 -o root -g "$USR" "$ETC"; install -d -m 750 -o "$USR" -g "$USR" "$DATA"
chmod -R o-rwx "$DATA"

if [ "$UPGRADE" = 1 ]; then
  have_systemd && systemctl stop "$SVC" </dev/null || true
  if [ -f "$DATA/clearsky.db" ]; then
    say "Snapshot before upgrade"
    install -d -m 750 -o "$USR" -g "$USR" "$DATA/backups"
    snap="$DATA/backups/clearsky-preupgrade-$(date +%Y%m%d-%H%M%S).db"
    "$APP/venv/bin/python" - "$DATA/clearsky.db" "$snap" <<'PY'
import sqlite3, sys
s = sqlite3.connect(sys.argv[1]); d = sqlite3.connect(sys.argv[2]); s.backup(d)
assert d.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'; d.close(); s.close()
PY
    chown "$USR:$USR" "$snap"; chmod 600 "$snap"; echo "    $snap"
  fi
fi

say "Installing the app and Python packages (this can take a few minutes)..."
# explicit modes: whatever the source folder's permissions are (700 dirs, 777 on a Windows drive), the service user can read the app
rsync -rlt --delete --no-owner --no-group --chmod=D755,F644 --exclude=__pycache__ "$SRC/app/" "$APP/app/"
[ -x "$APP/venv/bin/python" ] || run python3 -m venv "$APP/venv"
"$APP/venv/bin/python" -c pass 2>/dev/null || die "Can't run programs from $APP (is /opt mounted noexec?)"
echo "    Python packages ..."; run "$APP/venv/bin/pip" install -q --upgrade pip
run "$APP/venv/bin/pip" install -q --prefer-binary -r "$WORK/requirements.txt"   # prefer prebuilt wheels so nothing compiles (Rust packages need a toolchain and an executable temp dir)
chown -R root:root "$APP"; chmod -R u=rwX,go=rX "$APP"
runuser -u "$USR" -- test -r "$APP/app/main.py" && runuser -u "$USR" -- test -x "$APP/venv/bin/python" && runuser -u "$USR" -- test -w "$DATA" || die "The '$USR' service user can't read $APP or write $DATA (a parent folder or mount blocks it)"

if [ ! -f "$ETC/secret.key" ]; then
  say "Encryption key"
  ( umask 077; "$APP/venv/bin/python" -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())' > "$ETC/secret.key" )
  chown "$USR:$USR" "$ETC/secret.key"; chmod 600 "$ETC/secret.key"
  echo "    $ETC/secret.key  (back this up: without it, saved sign-ins must be re-entered)"
fi
if [ ! -f "$ETC/clearsky.env" ]; then
  say "Config file"
  BIND=0.0.0.0; TRUST=off; [ "$NGINX" = 1 ] && { BIND=127.0.0.1; TRUST=on; }
  cat > "$ETC/clearsky.env" <<ENV
# Clearsky settings (non-secret). Everything else is set in the app. See .env.example in the repo for all options.
HUB_DATA_DIR=$DATA
HUB_DB=$DATA/clearsky.db
HUB_SECRET_KEY_FILE=$ETC/secret.key
GOOGLE_SA_FILE=$ETC/google-sa.json
HUB_PORT=$PORT
HUB_BIND=$BIND
# on only when a reverse proxy on this host sets X-Hub-Peer (the --with-nginx setup)
HUB_TRUST_PEER_HEADER=$TRUST
# HUB_TZ=America/Chicago
# HUB_NETGUARD=off            # escape hatch if you lock yourself out
# HUB_ALLOW_CIDRS=100.64.0.0/10
ENV
  chown root:"$USR" "$ETC/clearsky.env"; chmod 640 "$ETC/clearsky.env"
fi

if [ "$NGINX" = 1 ]; then  # behind a local proxy: only the proxy reaches the app, and the app trusts the proxy's X-Hub-Peer
  for kv in HUB_BIND=127.0.0.1 HUB_TRUST_PEER_HEADER=on; do k=${kv%%=*}
    if grep -q "^$k=" "$ETC/clearsky.env"; then sed -i "s#^$k=.*#$kv#" "$ETC/clearsky.env"; else echo "$kv" >> "$ETC/clearsky.env"; fi; done
fi

say "Service"
cat > /etc/systemd/system/$SVC.service <<UNIT
[Unit]
Description=Clearsky home dashboard
After=network-online.target
Wants=network-online.target

[Service]
User=$USR
Group=$USR
WorkingDirectory=$APP
EnvironmentFile=$ETC/clearsky.env
ExecStart=/bin/sh -c 'exec $APP/venv/bin/uvicorn app.main:app --host \${HUB_BIND:-0.0.0.0} --port \${HUB_PORT:-8000} --workers 1'
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true
UMask=0027
CapabilityBoundingSet=
AmbientCapabilities=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK
RestrictNamespaces=true
RestrictRealtime=true
ProtectClock=true
ProtectHostname=true
ProtectKernelLogs=true
SystemCallArchitectures=native
SystemCallFilter=@system-service
ReadWritePaths=$DATA
ReadOnlyPaths=$ETC

[Install]
WantedBy=multi-user.target
UNIT

if [ "$NGINX" = 1 ]; then
  say "nginx (optional reverse proxy)"
  sed -e "s#127.0.0.1:8000#127.0.0.1:$PORT#g" -e "s#/var/lib/clearsky/photos/#$DATA/photos/#g" "$WORK/nginx-clearsky.conf" > /etc/nginx/sites-available/clearsky
  ln -sf /etc/nginx/sites-available/clearsky /etc/nginx/sites-enabled/clearsky; rm -f /etc/nginx/sites-enabled/default
  nginx -t -q </dev/null && { if have_systemd; then systemctl enable -q --now nginx </dev/null && systemctl reload nginx </dev/null; fi; }
fi

URLPORT=$PORT; [ "$NGINX" = 1 ] && URLPORT=80
IP=$(hostname -I 2>/dev/null | awk '{print $1}'); IP=${IP:-<this-host>}
if have_systemd; then
  echo "    Starting the service ..."; systemctl daemon-reload </dev/null; systemctl enable -q "$SVC" </dev/null; systemctl restart "$SVC" </dev/null
  ok=0; for i in $(seq 1 30); do sleep 1; if "$APP/venv/bin/python" -c "import urllib.request,sys; urllib.request.urlopen('http://127.0.0.1:$PORT/healthz', timeout=2)" 2>/dev/null; then ok=1; break; fi; done
  [ "$ok" = 1 ] || { echo "The service didn't answer. Check: journalctl -u $SVC -n 50" >&2; exit 1; }
  say "Clearsky is running: http://$IP:$URLPORT"
else
  say "Installed (the service was not started: systemd isn't running here). Start it with:"
  echo "    sudo -u $USR sh -c 'set -a; . $ETC/clearsky.env; cd $APP && exec venv/bin/uvicorn app.main:app --host \$HUB_BIND --port \$HUB_PORT'"
fi
if [ -f "$DATA/setup-token" ]; then
  echo "    First-run setup: open http://$IP:$URLPORT/setup  and enter setup token: $(cat "$DATA/setup-token")"
fi
echo "    Back up $DATA and $ETC/secret.key. Upgrade later with: sudo bash install.sh --upgrade  (from a checkout) or: curl -fsSL https://raw.githubusercontent.com/jessehouser/clearsky/main/install.sh | sudo bash -s -- --upgrade"
FINISHED=1
if [ "$UPGRADE" = 1 ]; then say "Clearsky upgraded successfully (settings and data kept). Install log: $LOG"
else say "Clearsky installed successfully. Install log: $LOG"; fi
}
main "$@"
