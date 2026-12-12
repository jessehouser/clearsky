# Contributing

Thanks for helping. Small, focused pull requests are easiest to review.

## Sign your commits (DCO)
Every commit needs a [Developer Certificate of Origin](https://developercertificate.org/) sign-off: a line
`Signed-off-by: Your Name <you@example.com>` certifying you wrote the change or have the right to submit it under the
project's license (AGPL-3.0-or-later). Add it with `git commit -s`; fix the last commit with `git commit --amend -s`.
CI fails on commits without it.

## Develop
```sh
python3 -m venv .venv && . .venv/bin/activate
pip install -r deploy/requirements.txt pytest
HUB_DATA_DIR=$(mktemp -d) uvicorn app.main:app --reload --port 8000   # throwaway data folder; the setup wizard runs on first open
HUB_DATA_DIR=$(mktemp -d) python -m pytest -q tests
```
The front end is plain JavaScript and CSS in `app/static` (no build step). Bump the `?v=` asset version in
`app/static/index.html` when you change a static file.

## Guidelines
- Touch-first and hardware agnostic: no device sniffing; layouts adapt to the screen.
- Reward completion, never punish missed chores.
- Keep secrets server-side; nothing secret goes to the browser, logs or exports.
- Check every theme when you change the UI.
- Never commit real data: no real addresses, names, calendar ids, tokens or screenshots of a real household.
  Run `bash scripts/privacy-check.sh` and `gitleaks dir .` before opening a PR (CI runs both).
