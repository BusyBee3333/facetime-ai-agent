# FaceTime AI Agent

**Call your Codex agent with FaceTime Audio. Talk naturally, give it work, and hear the results.**

FaceTimeAgent connects a Mac's FaceTime Audio calls to GPT Realtime using your existing **ChatGPT/Codex OAuth sign-in**. Spoken work requests go to a real Codex app-server, with your project, skills, connected tools and approvals. The default setup does not require an OpenAI API key.

```mermaid
flowchart LR
  Phone[Your iPhone] -->|FaceTime Audio| Mac[Your Mac]
  Mac <-->|BlackHole audio| Bridge[Native FaceTime bridge]
  Bridge <-->|24 kHz PCM| Voice[GPT Realtime]
  Login[Your Codex ChatGPT sign-in] -->|OAuth| Voice
  Voice <-->|Tasks and results| Codex[Codex app-server]
  Codex --> Project[Your project and connected tools]
```

## What you can do

- Call an enabled FaceTime number or email and have your agent answer automatically for an authorized caller.
- Speak and interrupt naturally through two-way audio.
- Ask Codex to work in your chosen project, continue a task, start a separate job, or report progress.
- Keep tasks in normal Codex history; hear a result only when the task actually completes.
- Use your existing ChatGPT sign-in without pasting OAuth tokens into this project.

The original deployment has been used for real answered calls, two-way speech and completed Codex work. This portable release packages its source with configurable paths and setup tools. See [verification and known limitations](docs/verification.md) for exactly what was tested.

## Start here

You need a Mac with FaceTime signed in, a calling device, [Bun](https://bun.sh), Xcode command-line tools with Swift 6.1 or newer, [Homebrew](https://brew.sh), and [Codex](https://learn.chatgpt.com/docs/quickstart). The native package targets macOS 15+, but FaceTime UI compatibility must be checked on your macOS version.

```bash
git clone https://github.com/BusyBee3333/facetime-ai-agent.git
cd facetime-ai-agent
bun install --frozen-lockfile
bun run configure
bun run auth:status
```

The configuration prompt asks for **your caller number** and **your Codex project folder**. It writes a private `.env`, enables ChatGPT OAuth and Codex tasks, and uses `workspace-write` with on-request approvals.

If no compatible local sign-in is available:

```bash
bun run auth:login
```

This opens Codex's own ChatGPT login and explicitly selects its file credential store. Read [OAuth setup](docs/oauth.md) before using it if your credentials are stored only in the OS keychain or your organization manages authentication.

Verify realtime voice access before configuring FaceTime automation:

```bash
bun run doctor:voice
```

Then follow the [Mac setup guide](docs/setup.md) to install BlackHole, build the receiver, grant macOS permissions, select audio devices and start the services. A successful provider check does not prove that a call reaches your Mac.

## Guides

| Guide | Covers |
|---|---|
| [Mac setup](docs/setup.md) | Drivers, signed receiver, FaceTime settings, launch agents and first call |
| [ChatGPT/Codex OAuth](docs/oauth.md) | Login cache, refresh, account access and credential handling |
| [Configuration](docs/configuration.md) | Models, voice, project, tools, sandbox and caller identity |
| [Troubleshooting](docs/troubleshooting.md) | No desktop ring, no answer, silent calls and task failures |
| [Verification](docs/verification.md) | Test coverage and remaining startup issues |
| [Agent skill](skills/facetime-codex/SKILL.md) | Reusable instructions for an assistant helping with setup or repair |

## How it is organized

```text
adapter/       Realtime speech, OAuth, call lifecycle and Codex tasks
bridge/        Vendored MIT facetime-bridge source and native Swift receiver
scripts/       Portable configuration, login, diagnosis and launch-agent helpers
docs/          Setup and recovery guides
skills/        Shareable setup/repair skill
```

No personal account identifiers, login caches, recordings or private deployment history are included. Your configuration stays on your Mac. The software sends live call audio to OpenAI for realtime responses; requested tasks and tool results also pass through the configured Codex/Realtime services. See [security and privacy](SECURITY.md).

## Development

```bash
bun run check
bun run native:build
```

The tests use fixtures and local servers; these commands do not install services or place calls. `native:build` only builds into the ignored Swift build directory. Tests and builds are also configured in GitHub Actions on macOS.

## Credits and license

The native bridge is based on [kingbootoshi/facetime-bridge](https://github.com/kingbootoshi/facetime-bridge), with local integration changes preserved. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). [BlackHole](https://github.com/ExistentialAudio/BlackHole) is installed separately and is not bundled.

MIT licensed. This is an independent community project, not an Apple or OpenAI product. OAuth-to-Realtime access was observed in the original deployment and must be verified for each account; signing into Codex alone does not guarantee access to every realtime model.
