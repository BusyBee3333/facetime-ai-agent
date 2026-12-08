# Contributing to FaceTime AI Agent

We welcome clearer setup instructions, macOS compatibility reports and fixes that help people call their Codex agent reliably.

## Report a setup problem

Start with [troubleshooting](docs/troubleshooting.md). Include:

- macOS, Bun, Swift and Codex versions.
- The first failing layer: receiving a call, answering it, two-way audio, OAuth, or Codex tasks.
- Whether a normal manual FaceTime Audio call works.
- The diagnostic command and a short, sanitized error excerpt.

Remove caller numbers, contact names, account emails, personal paths, tokens and task contents. Do not upload `.env`, `auth.json`, recordings or unreviewed logs. Follow [SECURITY.md](SECURITY.md) for security-sensitive reports.

## Make a change

Read [AGENTS.md](AGENTS.md) and, for bridge changes, `bridge/AGENTS.md` plus its ADR index. Keep exact caller authorization, task deduplication and verified audio teardown intact. Use configurable values rather than personal deployment information.

Run `bun run check` for code changes and `bun run native:build` for native changes on macOS. Document what you tested. Distinguish fixture tests and provider diagnostics from an actual answered call with two-way speech and task completion.

For documentation changes, check relative links and commands against the implementation. Keep the OAuth/Codex path primary and describe prerequisites accurately. See [the listing research](docs/maintainers/discoverability.md) for naming and positioning decisions.
