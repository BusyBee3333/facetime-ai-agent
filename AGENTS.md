# Working on FaceTime AI Agent

## When the user says to set this up

Read [docs/agent-setup.md](docs/agent-setup.md) and carry out that runbook on the receiving Mac. It is the canonical end-to-end path, including a fresh Mac without Bun, Homebrew or Codex. Do not stop at explaining the README. Ask only for missing caller/account information and actions requiring the user's own sign-in or OS approval. Respect the user's existing authorization and tool permissions.

If you are a cloud agent or cannot control the target Mac, identify that limitation before installing anything locally. Obtain the user's authorized Mac connection or give them the exact local handoff. A repository link cannot grant device access or complete Apple/ChatGPT sign-in.

Use `/bin/zsh scripts/prerequisites.sh` before Bun exists, then `bun run configure --caller ... --project ...` for noninteractive configuration. Use actual user inputs, never the fictional examples. Follow through OAuth, native build, FaceTime routing, a real incoming call and startup-at-login verification. Track phases locally in ignored `.local/setup-status.md`, with observed evidence and the next action; never record tokens. Resume from that file after reboot or interrupted sign-in.

Completion requires an answered authorized call, audible speech both ways, a completed harmless Codex task, hangup cleanup, and the same behavior after switching to login services. Before then, report the exact pending step, not “ready.” See [docs/upgrading.md](docs/upgrading.md) for an existing installation.

## Development rules

- Use Bun for TypeScript. Run `bun run check` after code changes; native changes also need `bun run native:build` on macOS.
- The provider-neutral bridge lives in `bridge/`; read its AGENTS.md and ADR index before native changes. Keep provider authentication and prompts in `adapter/`.
- Keep exact caller authority, fail-closed semantic answering, the single audio-session lock, deduplicated tasks and verified teardown. Never weaken them to make a demo pass.
- Do not commit `.env`, credentials, phone/contact identities, recordings, logs, personal deployment notes or build products.
- Use generic paths/configuration. Never assume this repository is running on its original author's Mac.
- Test through injected dependencies and local fixture servers. Do not place calls, send messages, change system settings, install launch agents or rebuild the installed receiver as part of ordinary tests.
- Backend checks and Apple registration success are not a live-call test. Report the exact verification boundary.
