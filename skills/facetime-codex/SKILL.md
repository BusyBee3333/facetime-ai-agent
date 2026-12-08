---
name: facetime-codex
description: Set up or troubleshoot this repository's FaceTime Audio bridge to GPT Realtime using ChatGPT/Codex OAuth and a local Codex work agent.
---

# FaceTime Codex setup and recovery

Locate the user's `facetime-ai-agent` checkout (previously `facetime-ai-agent`) and read its README plus the relevant `docs/setup.md`, `docs/oauth.md` or `docs/troubleshooting.md`. The repository and nearest AGENTS.md are authoritative for implementation. Do not assume the author's machine, numbers, account, paths, signing identity or permissions.

The main route is FaceTime Audio → native authorized bridge → BlackHole → GPT Realtime using the user's Codex ChatGPT OAuth cache. Work uses the local Codex stdio app-server. Keep OAuth and Codex task integration central; do not silently substitute an API-key product or a separate chat agent.

For a new setup, verify normal FaceTime reception first, configure exact caller authority and a specific project, check the user's own OAuth with `auth:status` and `doctor:voice`, then install/configure native audio and permissions. Run the idle doctor and a live incoming call before claiming success. Use CUA for application interactions, CLI for services/logs, and respect the user's existing confirmation requirements.

For repair, identify the first failing layer:

- No desktop ring: receiving address, Focus, Apple's delivery/registration services.
- Ring but no answer: exact caller authorization, Accessibility and semantic UI compatibility.
- Answered but silent: BlackHole 2ch microphone / 16ch output, PCM flow, OAuth and provider response.
- Speech but no work: Codex executable/login/project, task state, approvals and plugin access.

Never broaden caller authority, expose credentials, delete account databases, or overwrite a working signed receiver as a speculative fix. No outbound calls or test messages without explicit user authorization. Do not restart during active calls/work.

A checked number, loaded service, accepted registration or greeting from the provider is only partial evidence. Verify an authorized answer, audible two-way interaction, actual requested task completion and hangup. Do not repeatedly request an unchanged retry. Keep documented startup transport/cancellation quirks separate from successful sustained calls.
