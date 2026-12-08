#!/bin/zsh
set -euo pipefail

repo_root="${0:A:h:h}"
native_root="$repo_root/bridge/native"
destination="${FACETIME_BRIDGE_BIN:-$HOME/.local/bin/facetime-bridge-ax}"
swift build --package-path "$native_root" -c release --product facetime-bridge
build_root="$(swift build --package-path "$native_root" -c release --show-bin-path)"

if [[ -f "$destination" && -z "${FACETIME_SIGNING_IDENTITY:-}" ]]; then
  print -u2 'Existing receiver found. Set its stable FACETIME_SIGNING_IDENTITY before replacing it; an ad-hoc update can invalidate privacy grants.'
  exit 1
fi
codesign --force --sign "${FACETIME_SIGNING_IDENTITY:--}" \
  --identifier org.facetime-ai-agent.bridge --timestamp=none "$build_root/facetime-bridge"
codesign --verify --strict "$build_root/facetime-bridge"
"$build_root/facetime-bridge" --self-check
mkdir -p "${destination:h}"
if [[ -f "$destination" ]]; then
  cp -p "$destination" "$destination.backup-$(date +%Y%m%d-%H%M%S)"
fi
install -m 755 "$build_root/facetime-bridge" "$destination.next"
mv -f "$destination.next" "$destination"
print 'Native receiver installed. Approve its Accessibility/Microphone permissions, then start the bridge. No services were restarted.'
