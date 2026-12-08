# FaceTime AI Agent — ChatGPT & Codex Voice for iPhone

**Call your Codex agent from your iPhone. Talk through a task. Hear what gets done.**

[![macOS checks](https://github.com/BusyBee3333/facetime-ai-agent/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/BusyBee3333/facetime-ai-agent/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![macOS 15+](https://img.shields.io/badge/host-macOS%2015%2B-black.svg)](docs/setup.md)
[![ChatGPT OAuth](https://img.shields.io/badge/auth-ChatGPT%20OAuth-008060.svg)](docs/oauth.md)

FaceTime AI Agent is an open-source **AI voice agent for iPhone callers**, hosted on your Mac. It connects **FaceTime Audio → OpenAI Realtime → Codex**, using your own **ChatGPT/Codex OAuth sign-in**. Speak to your agent, give it work in your project, and hear the result through the call.

**[Set up your agent →](docs/setup.md)** · [OAuth guide](docs/oauth.md) · [Fix a calling problem](docs/troubleshooting.md) · [What is verified](docs/verification.md)

> **You need a Mac to receive the call.** Your iPhone uses FaceTime Audio; the receiver, audio routing and Codex agent run on macOS. OAuth is the default, with no separate API key required for that route. Account access must pass the included voice diagnostic.

## Let your agent set it up

Give an agent with terminal access to your Mac this message:

> Set up https://github.com/BusyBee3333/facetime-ai-agent on my Mac so I can call my Codex agent from my iPhone. Read AGENTS.md and follow docs/agent-setup.md, including missing prerequisites. Ask me for my caller number and any sign-in or macOS approval you need. Continue through a verified two-way call and a completed Codex task.

The [agent setup runbook](docs/agent-setup.md) starts from a Mac without Homebrew, Bun or Codex. Your agent handles installation, configuration and diagnostics; you provide your own accounts, authorize OS prompts and make the test call. A cloud-only agent needs an authorized connection to the Mac or a handoff to a local agent.

**Agents: start with [AGENTS.md](AGENTS.md), then [the complete setup runbook](docs/agent-setup.md).** The first check, `/bin/zsh scripts/prerequisites.sh`, does not require Bun.

## What can you do over a call?

| Say something like… | Your agent can… |
|---|---|
| “Check the tests in this project and tell me what failed.” | Run a Codex task in your configured workspace and report the result. |
| “What’s the status of that task?” | Check the selected task and describe its progress. |
| “Keep working, but focus on the login issue.” | Steer active work without starting a duplicate job. |
| “Start a separate task to review the README.” | Create a separate Codex task while preserving the existing one. |

These are example requests, not recorded demo transcripts. Available actions depend on your Codex configuration, tools and approvals.

## How iPhone → FaceTime → Codex works

```mermaid
flowchart LR
  Phone[Your iPhone] <-->|FaceTime Audio| Mac[Your Mac]
  Mac <-->|BlackHole audio| Bridge[Native FaceTime bridge]
  Bridge <-->|24 kHz PCM| Voice[GPT Realtime]
  Login[Your Codex ChatGPT sign-in] -->|OAuth| Voice
  Voice <-->|Tasks and results| Codex[Codex app-server]
  Codex --> Project[Your project and connected tools]
```

## Voice and agent features

- Call an enabled FaceTime number or email and have your agent answer automatically for an authorized caller.
- Speak and interrupt naturally through two-way audio.
- Ask Codex to work in your chosen project, continue a task, start a separate job, or report progress.
- Keep tasks in normal Codex history; hear a result only when the task actually completes.
- Use your existing ChatGPT sign-in without pasting OAuth tokens into this project.

The original deployment has handled real incoming calls, two-way speech and completed Codex work. The portable release passed automated tests, type checks and a native macOS build; its OAuth voice and Codex task diagnostics were also exercised live. See [verification and known limitations](docs/verification.md) for the evidence boundary and startup issues.

## Quick start: configure your AI voice agent

You need a Mac with FaceTime signed in, a calling device, [Bun 1.3.10+](https://bun.sh), Xcode command-line tools with Swift 6.1 or newer, [Homebrew](https://brew.sh), and [Codex](https://learn.chatgpt.com/docs/quickstart). The native package targets macOS 15+, but FaceTime UI compatibility must be checked on your macOS version.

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

## Questions about ChatGPT voice, iPhone and AI calling

### Can I call my Codex agent from my iPhone?

Yes, using **FaceTime Audio** to the number or email enabled in FaceTime on your Mac. Configure your calling number as an authorized caller. The [setup guide](docs/setup.md) walks through reception, audio routing, agent startup and a live-call test.

### Does this use ChatGPT/Codex OAuth instead of an API key?

Yes. OAuth is the default. The voice adapter reads your existing Codex ChatGPT login locally, and Codex runs tasks with your own configuration. Run `bun run doctor:voice` to check your account. The working deployment’s access does not establish access, unlimited usage or a particular billing treatment for every subscription. See [OAuth details](docs/oauth.md).

### Is this the same as ChatGPT Voice on iPhone?

This is a **custom FaceTime voice client** using OpenAI Realtime and a Codex agent. It does not attach to an existing ChatGPT Voice conversation or inherit that chat’s history. Its purpose is to let you call your configured Codex workspace through FaceTime.

### Can it answer ordinary phone calls or make outbound calls for me?

This setup covers **incoming FaceTime Audio calls from authorized callers**. Regular cellular/PSTN calls, business phone lines and outbound AI calling are outside the documented workflow. A FaceTime-enabled phone number is a FaceTime receiving address here.

### Do I need a separate iPhone app or Twilio number?

The documented route uses the iPhone’s existing FaceTime app and your Mac’s enabled FaceTime address. It does not require a separate iPhone app, Twilio number or SIP service. The Mac still needs the receiver, BlackHole audio drivers and Codex.

### Does everything run locally?

The receiver and configuration live on your Mac. Live audio goes to OpenAI for realtime responses, and requested work uses your configured Codex services and tools. Credentials, caller details and recordings are not bundled in this repository. Read [security and privacy](SECURITY.md).

### The call does not ring, answer or play audio. Where do I start?

Follow the [troubleshooting guide](docs/troubleshooting.md) in order: FaceTime reception, caller authorization, macOS permissions, audio routing, then OAuth and task execution. It includes the recovery steps used with the original working installation.

## Setup and troubleshooting guides

| Guide | Covers |
|---|---|
| [Agent-led setup from scratch](docs/agent-setup.md) | Host access, missing dependencies, sign-in, configuration and verified calls |
| [Mac setup](docs/setup.md) | Drivers, signed receiver, FaceTime settings, launch agents and first call |
| [ChatGPT/Codex OAuth](docs/oauth.md) | Login cache, refresh, account access and credential handling |
| [Configuration](docs/configuration.md) | Models, voice, project, tools, sandbox and caller identity |
| [Troubleshooting](docs/troubleshooting.md) | No desktop ring, no answer, silent calls and task failures |
| [Verification](docs/verification.md) | Test coverage and remaining startup issues |
| [Agent skill](skills/facetime-codex/SKILL.md) | Reusable instructions for an assistant helping with setup or repair |

## Contribute or share your setup

If this helps you call your agent, **star the repo** so you can find it again. Improvements to setup, compatibility and troubleshooting are welcome. [Open a setup issue](https://github.com/BusyBee3333/facetime-ai-agent/issues/new?template=setup-help.yml) with sanitized details, or read [the contribution guide](CONTRIBUTING.md) before a pull request.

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

**Existing users:** read the [upgrade notes](docs/upgrading.md) before replacing an existing receiver or starting a second installation. To update your checkout’s remote URL:

```bash
git remote set-url origin https://github.com/BusyBee3333/facetime-ai-agent.git
```

## Credits and license

The native bridge is based on [kingbootoshi/facetime-bridge](https://github.com/kingbootoshi/facetime-bridge), with local integration changes preserved. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). [BlackHole](https://github.com/ExistentialAudio/BlackHole) is installed separately and is not bundled.

MIT licensed. This is an independent community project, not an Apple or OpenAI product. OAuth-to-Realtime access was observed in the original deployment and must be verified for each account; signing into Codex alone does not guarantee access to every realtime model.
