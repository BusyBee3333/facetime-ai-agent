# Third-party notices and provenance

## facetime-bridge

`bridge/` includes source from [kingbootoshi/facetime-bridge](https://github.com/kingbootoshi/facetime-bridge), based on revision `902254755fafeaf023e9baa7ffd3eb5b161a7bd5` (MIT). Its original [LICENSE](bridge/LICENSE) and architectural records are retained.

This snapshot also contains local integration changes from the working deployment: fresh call-UI process discovery, additional exact caller support, unique local contact resolution, call-state classification/control changes, native audio routing/teardown work, sanitized incoming diagnostics, and associated native authorization tests. It is a vendored snapshot with modifications, not an unmodified upstream release or a Git submodule. The top-level setup and adapter are maintained here.

## BlackHole

[BlackHole](https://github.com/ExistentialAudio/BlackHole) is installed separately through official Homebrew casks. No driver binaries or driver source are included here. Its upstream GPLv3/commercial licensing is separate from this repository's MIT license.

## Other dependencies

JavaScript dependencies are declared in the package manifests and pinned in `bun.lock`. Swift/gRPC dependencies are declared in `bridge/native/Package.swift` and pinned in its `Package.resolved`. Their respective licenses continue to apply. No compiled dependencies, user credentials or private service state are bundled.
