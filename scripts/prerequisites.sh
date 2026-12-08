#!/bin/zsh
# Read-only, usable on a fresh Mac before Bun or the project dependencies exist.
set -u
export PATH="$HOME/.local/bin:$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
autoload -Uz is-at-least
typeset -i missing=0
ok() { print -r -- "PASS: $1"; }
need() { print -r -- "NEEDED: $1"; missing=$((missing + 1)); }

if [[ "$(uname -s)" != Darwin ]]; then
  print 'NEEDED: Run setup on the Mac that will receive FaceTime calls, not a Linux/Windows/cloud agent sandbox.'
  exit 1
fi
mac_version="$(sw_vers -productVersion)"
if is-at-least 15 "$mac_version"; then ok "macOS $mac_version"; else need 'macOS 15 or newer'; fi
if xcode-select -p >/dev/null 2>&1; then
  swift_version="$(xcrun swift --version 2>/dev/null | sed -nE 's/.*Swift version ([0-9]+\.[0-9]+(\.[0-9]+)?).*/\1/p' | head -1)"
  if [[ -n "$swift_version" ]] && is-at-least 6.1 "$swift_version"; then ok "Swift $swift_version"; else need 'Swift 6.1+; update Xcode command-line tools'; fi
else
  need 'Xcode command-line tools: xcode-select --install'
fi
if command -v git >/dev/null 2>&1 && git --version >/dev/null 2>&1; then ok 'Git'; else need 'Git (included with Xcode command-line tools)'; fi
if command -v bun >/dev/null 2>&1; then
  bun_version="$(bun --version 2>/dev/null)"
  if [[ -n "$bun_version" ]] && is-at-least 1.3.10 "$bun_version"; then ok "Bun $bun_version"; else need 'Bun 1.3.10+; see docs/agent-setup.md'; fi
else
  need 'Bun 1.3.10+; see docs/agent-setup.md'
fi
if command -v brew >/dev/null 2>&1; then ok 'Homebrew'; else need 'Homebrew; use the official installer linked in docs/agent-setup.md'; fi
if command -v "${CODEX_BIN:-codex}" >/dev/null 2>&1; then ok 'Codex executable (login is checked separately)'; else need 'Codex CLI: brew install --cask codex'; fi
for channels in 2 16; do
  if [[ -d "/Library/Audio/Plug-Ins/HAL/BlackHole${channels}ch.driver" ]]; then ok "BlackHole ${channels}ch installed (device routing still needs verification)"; else need "BlackHole ${channels}ch: brew install --cask blackhole-${channels}ch"; fi
done
if [[ "$(stat -f %u /dev/console)" == "$(id -u)" ]]; then ok 'Current user owns the GUI console (unlock and permissions still need verification)'; else need 'A usable logged-in GUI session for the receiving Mac user'; fi
print 'Next: follow docs/agent-setup.md. These checks do not verify Apple sign-in, OAuth, permissions, audio or a live call.'
(( missing == 0 ))
