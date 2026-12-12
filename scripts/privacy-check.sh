#!/usr/bin/env bash
# Private-data check for this repository. Fails on anything that looks like a real home network address, a personal email,
# a Plex relay hostname, a token, a private key or a Google calendar id. Generic patterns only; documented example values are
# allowlisted below. Optional: PRIVACY_TERMS_FILE=/path/terms.txt (one term per line, kept OUTSIDE the repo) adds your own
# names and hostnames to the scan; hits are reported by file only. The copyright line (LICENSE, README) and .github/FUNDING.yml (the repository owner's own funding link) are the allowed hits.
set -uo pipefail
cd "$(dirname "$0")/.."
fail=0
files() { if git rev-parse --git-dir >/dev/null 2>&1; then git ls-files --cached --others --exclude-standard; else find . -type f -not -path './.git/*' | sed 's#^\./##'; fi; }
mapfile -t ALL < <(files | grep -vxE 'scripts/privacy-check\.sh')
TEXT=(); BIN=()
for f in "${ALL[@]}"; do [ -f "$f" ] || continue; if [ ! -s "$f" ] || grep -Iq . "$f" 2>/dev/null; then TEXT+=("$f"); else BIN+=("$f"); fi; done
report() { echo "privacy-check: $1"; sed 's/^/    /'; fail=1; }
scan() {  # scan <label> <regex> <allow-regex applied to each match>
  local out; out=$( { grep -nHoiE "$2" "${TEXT[@]}" 2>/dev/null; for b in "${BIN[@]}"; do strings -n 6 "$b" 2>/dev/null | grep -oiE "$2" | sed "s#^#$b:bin:#"; done; } | grep -viE "$3" || true)
  [ -z "$out" ] || report "$1" <<<"$out"
}
# private IPv4 (RFC 1918). Allowed: network ranges (x.0.0/N, x.0/N), 192.168.x.x placeholders, documented example hosts 192.168.1.10/.20/.50
scan 'private IP address' '\b(10\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}|172\.(1[6-9]|2[0-9]|3[01])\.[0-9]{1,3}\.[0-9]{1,3}|192\.168\.[0-9x]{1,3}\.[0-9x]{1,3})(/[0-9]+)?' '(\.0/[0-9]+|192\.168\.x\.x|192\.168\.1\.(10|20|50))$'
# email addresses. Allowed: example domains, GitHub noreply, git@github.com, name@icloud.com (form placeholder), and the font
# authors named in the bundled SIL OFL license texts
scan 'email address' '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}' '(@example\.(com|org|net)|users\.noreply\.github\.com|git@github\.com|:name@icloud\.com|OFL-[a-z0-9]+\.txt:[0-9]+:[a-z.]+@(carrois|oikoi)\.com)$'
scan 'plex.direct hostname' '[A-Za-z0-9.-]*\.plex\.direct' '^$'
scan 'local hostname' '\b[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.(lan|home\.arpa|internal|localdomain)\b' '(example\.|metadata\.google\.internal$)'
scan 'token or key' '(X-Plex-Token=[A-Za-z0-9_-]{8,}|Bearer [A-Za-z0-9._-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|xox[abp]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,})' '^app/calsrc\.py:[0-9]+:-----BEGIN PRIVATE KEY-----$'
scan 'Google calendar id' '[A-Za-z0-9._-]+@group\.calendar\.google\.com' '^$'
# The repository's own owner/name (from GITHUB_REPOSITORY or the origin remote) is not a finding.
SLUG="${GITHUB_REPOSITORY:-$(git remote get-url origin 2>/dev/null | sed -E 's#^.*[:/]([^/:]+/[^/]+)$#\1#; s#\.git$##')}"
noslug() { if [ -n "$SLUG" ]; then sed "s#${SLUG%%/*}/#<owner>/#Ig"; else cat; fi; }
if [ -n "${PRIVACY_TERMS_FILE:-}" ] && [ -s "$PRIVACY_TERMS_FILE" ]; then
  out=$( { grep -nHiF -f "$PRIVACY_TERMS_FILE" "${TEXT[@]}" 2>/dev/null | noslug | grep -iF -f "$PRIVACY_TERMS_FILE" | grep -vE '^\.github/FUNDING\.yml:[0-9]+:' | grep -vE '^(LICENSE:[0-9]+:Copyright \(C\) [0-9]{4} |README\.md:[0-9]+:Copyright \(C\) [0-9]{4} )'
          for b in "${BIN[@]}"; do strings -n 4 "$b" | grep -iF -f "$PRIVACY_TERMS_FILE" | sed "s#^#$b:bin:#"; done
          printf '%s\n' "${ALL[@]}" | grep -iF -f "$PRIVACY_TERMS_FILE" | sed 's#^#filename:#'; } || true)
  [ -z "$out" ] || report 'local term' <<<"$(wc -l <<<"$out") hit(s) in: $(cut -d: -f1 <<<"$out" | sort -u | tr '\n' ' ')"
fi
[ "$fail" = 0 ] && echo "privacy-check: clean (${#TEXT[@]} text files, ${#BIN[@]} binary files)"
exit "$fail"
