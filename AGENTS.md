# Working on FaceTime AI Agent (FaceTimeAgent)

- Use Bun for TypeScript. Run `bun run check` after code changes; native changes also need `bun run native:build` on macOS.
- The provider-neutral bridge lives in `bridge/`; read its AGENTS.md and ADR index before native changes. Keep provider authentication and prompts in `adapter/`.
- Keep exact caller authority, fail-closed semantic answering, the single audio-session lock, deduplicated tasks and verified teardown. Never weaken them to make a demo pass.
- Do not commit `.env`, credentials, phone/contact identities, recordings, logs, personal deployment notes or build products.
- Use generic paths/configuration. Never assume this repository is running on its original author's Mac.
- Test through injected dependencies and local fixture servers. Do not place calls, send messages, change system settings, install launch agents or rebuild the installed receiver as part of ordinary tests.
- Backend checks and Apple registration success are not a live-call test. Report the exact verification boundary.
