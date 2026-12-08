# Verification and known limits

The private source deployment was confirmed working by its user on December 7, 2026. Sanitized observations:

- Two authorized incoming calls were automatically answered.
- Both calls produced generated speech and non-silent caller capture, then returned to idle after hangup.
- A requested Codex task reached a completed state during a call.
- Backend audio and tool-to-speech doctors passed.

The original native installed binary and the later source build artifact were not byte-identical. This repository publishes the reviewed source snapshot and builds it independently; it does not distribute the private executable or assert an identical binary deployment.

The portable release changes paths, configuration, installer behavior and defaults. OAuth and Codex task integration remain the main route. The project has local fixture tests for auth, exact caller authority, portable launch-agent generation, call lifecycle, PCM transport, tool dispatch, task steering, deduplication, approvals and hangup behavior. CI builds native code on macOS.

Do not mistake these for a fresh-install live-call test on every Mac. Each installation still needs its own Apple account reception, privacy permissions, audio route and actual incoming-call check. Provider/account access and Apple UI behavior can vary.

The agent-led onboarding path includes a pre-Bun prerequisite check and tested noninteractive configuration, including private file permissions and refusal to overwrite existing settings. Startup checks are tested against real fixture sockets for active receivers, stale sockets and non-socket collisions. These tests do not substitute for installing drivers or completing Apple/ChatGPT sign-in on a new Mac; the agent runbook requires live-call verification on that host.

Release preparation also verified a native release build and self-check, TypeScript type checks, and the portable copy's real OAuth-to-Realtime greeting. A separate ephemeral diagnostic completed a real Codex terminal command and an installed documentation-plugin call, then generated spoken audio from the result. These provider checks reused the maintainer's existing login in place; no token, diagnostic session identifier or private result was included in the repository.

Known issues in the original working calls:

- A short native audio `2 UNKNOWN` error near the beginning of each call caused the adapter to open another realtime session. Audio subsequently flowed in both directions.
- A `response_cancel_not_active` warning occurred during one call.
- Long-duration reliability, reboot recovery and every plugin were not established by those calls.

The initial public release preserves these limitations rather than claiming they were repaired while packaging. Avoid using consequential external actions as a test. Report sanitized timestamps, platform version, component state and error codes when opening an issue; do not attach tokens, auth files, caller identities or audio recordings.
