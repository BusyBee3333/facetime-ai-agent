# Configuration

Keep settings in the ignored, mode-0600 `.env` in the repository root. `bun run configure` creates it from `.env.example`. Bun loads it for root commands and the generated launch agents explicitly select it. Use absolute paths; a `~` in an environment value is not expanded automatically.

| Variable | Default / meaning |
|---|---|
| `AUTH_MODE` | `codex-oauth`: use your own Codex ChatGPT login |
| `CODEX_AUTH_PATH` | Explicit file cache override; otherwise `CODEX_HOME` or `~/.codex` |
| `REALTIME_MODEL` | `gpt-realtime-2.1`; must be accessible to your account |
| `REALTIME_VOICE` | `marin` |
| `START_GREETING` | `1` |
| `START_GREETING_TEXT` | Short greeting instruction; optional override |
| `REALTIME_INSTRUCTIONS` | Optional voice persona/instructions override |
| `SESSION_MAX_SECS` | `3300` (55 minutes), planned voice-session boundary |
| `FACETIME_BRIDGE_POLL_MS` | `300` |
| `FACETIME_BRIDGE_AUTHORIZED_CALLER_E164` | Required caller identity, exact full E.164; Keychain fallback if absent |
| `FACETIME_BRIDGE_ADDITIONAL_CALLER_E164` | Optional second exact, distinct caller; omit when unused |
| `FACETIME_BRIDGE_BIN` | `~/.local/bin/facetime-bridge-ax` |
| `FACETIME_BRIDGE_SOCKET` | `~/.facetime-bridge/bridge.sock`; use the same path for both services |
| `FACETIME_SIGNING_IDENTITY` | Existing Apple Development identity for stable receiver signing |
| `CODEX_ENABLED` | `1`; set `0` for speech only |
| `CODEX_BIN` | `codex`, resolved on the constructed executable PATH |
| `CODEX_WORKDIR` | Selected project; if absent, current repository directory |
| `CODEX_MODEL` | Omitted by default, so Codex selects its configured model |
| `CODEX_SANDBOX` | `workspace-write`; alternatives `read-only` or explicit `danger-full-access` |
| `CODEX_OAUTH_MIN_VALIDITY_SECS` | `3600`; token freshness requirement |

## Caller authorization

The primary number can be stored in `.env` or in the current user's Keychain under service `org.facetime-ai-agent.bridge.authorized-caller`, account equal to their username. The public launcher reads a Keychain primary only when `.env` has no primary; it never prints its value. The public launcher's optional second caller is explicitly supplied through the environment, not inherited from a private deployment's Keychain entry.

The vendored native receiver checks exact caller authority and the action-owning call UI. It can resolve the exact number to a unique local Contacts name when the Contacts database is readable. Missing or ambiguous matches fail closed. A FaceTime caller presenting only an email/name without a verified mapping may not be answered; use a configured number identity and inspect diagnostics rather than loosening the match.

## Codex tasks and approvals

The voice model receives two tools:

- `run_codex_task`: start a saved task on the first request, then send new instructions to the selected task. Active work can be steered without redispatching a duplicate task.
- `codex_tasks`: start a separate task, list saved tasks, read status, select, continue, cancel or answer one described command approval.

Task names begin `FaceTime —`. The bridge records ownership so a later authorized call can continue a job that survived hangup. It does not forcibly take over work owned by another active Codex client. A service restart loses live in-memory ownership; inspect saved task status before retrying an uncertain action.

The portable default is `workspace-write` with `on-request` approvals. Choose a specific project, not the entire home folder. A user can explicitly choose `danger-full-access` for a dedicated trusted installation, but that grants much broader capability and is not necessary to validate the call. No spoken instruction silently changes this configuration.

One described command approval can be accepted once after the caller explicitly approves it. File-change, root/session-wide permission grants and interactive plugin sign-ins need desktop review. Hangup denies pending/future approvals and discards undispatched work. Already-started jobs may finish, with a 30-minute turn limit, but no automatic notification is sent.

Codex runs through the documented local stdio app-server. Skills, plugins, authentication and supported tool capabilities come from that user's installation. The bridge does not export them from the author's Mac or simulate unavailable UI tools.
