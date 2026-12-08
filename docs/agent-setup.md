# Agent-led setup from a repository link

This is the complete runbook for an agent asked to “set this up.” Begin here even if the Mac has no developer tools, Homebrew, Bun or Codex. Carry out the work on the user's **receiving Mac**, within their request and your available permissions. A link alone cannot grant access to a device, sign in to accounts or approve macOS privacy prompts.

## 1. Establish the host and collect only missing inputs

- Confirm you can run commands on the intended Mac and access its logged-in GUI. A cloud/Linux sandbox, Windows PC or iPhone alone cannot host this receiver. If you lack Mac access, give the user the local-agent handoff below; do not install into an unrelated environment.
- Require macOS 15+, internet access, a usable FaceTime account, a FaceTime-capable calling device, and the user's own ChatGPT/Codex account with working Realtime access. Entitlement is tested later, not assumed from subscription branding.
- Ask for the **caller's** full E.164 number if unknown. This is the iPhone identity allowed to call, not the Mac's receiving number/email. Never use a suffix, contact name, guessed identity or the fictional examples from the docs.
- Use the user's requested Codex project. If none was specified, explain and create a dedicated `~/Documents/FaceTimeAgentWorkspace` for initial tasks. Do not use the entire home directory or assume a pre-existing private project.
- Let the user complete Apple/ChatGPT sign-in, two-factor authentication, admin-password prompts and OS privacy grants themselves when your tools cannot do so. Never ask for passwords or tokens in chat. Resume after each handoff; do not treat the handoff as completed setup.

**Local-agent handoff if needed:** install/open a local coding agent on the Mac (for example [Codex](https://github.com/openai/codex#quickstart)), then give it the repository URL and the prompt in the README. An agent without desktop controls can still do terminal work and give the user the exact GUI steps below.

## 2. Obtain a permanent checkout and inspect prerequisites

First inspect `uname -s`, `sw_vers -productVersion`, `xcode-select -p`, and whether `git` exists. Do not run an installer if a suitable tool is already present.

If Apple's command-line tools are missing:

```bash
xcode-select --install
```

Wait for Apple's installer to finish, then verify `git --version` and `xcrun swift --version`. Require Swift 6.1+. If older, use the Mac's Software Update or a compatible Xcode installation; do not repeatedly restart the same installer.

Use a permanent checkout path, for example:

```bash
mkdir -p "$HOME/Projects"
git clone https://github.com/BusyBee3333/facetime-ai-agent.git "$HOME/Projects/facetime-ai-agent"
cd "$HOME/Projects/facetime-ai-agent"
/bin/zsh scripts/prerequisites.sh
```

If the destination exists, inspect it before using it; never overwrite another checkout or its `.env`. The read-only prerequisite script works **without Bun**. It lists missing tools/drivers and exits nonzero while prerequisites are missing. It does not install anything or prove that calling works.

Record completed phases, sanitized evidence and the next action in ignored `.local/setup-status.md`. Resume from it after a reboot or interrupted login. Do not store credentials or caller identities in that status file.

## 3. Install missing dependencies

Use the user's existing package managers when suitable. The following is the documented new-Mac route. Install only missing dependencies, within the authorized setup; do not change unrelated package-manager settings.

**Homebrew:** use [Homebrew's official installer](https://brew.sh/). Download the script, inspect it, then run it in an interactive terminal so the user can handle any administrator prompt:

```bash
brew_installer="$(mktemp -t facetime-homebrew)"
curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh -o "$brew_installer"
# Review the downloaded installer before running it.
/bin/bash "$brew_installer"
```

Apply the installer's shell setup. On Apple Silicon the standard executable is `/opt/homebrew/bin/brew`; on Intel it is `/usr/local/bin/brew`. Use the actual installed executable's `shellenv` output, then verify `brew --version`. A terminal opened before installation may need its PATH refreshed.

**Bun and Codex**, if missing:

```bash
brew install oven-sh/bun/bun
brew install --cask codex
bun --version
codex --version
```

Require Bun 1.3.10+ (CI uses 1.3.10). Official installation references: [Bun](https://bun.sh/docs/installation), [Codex](https://github.com/openai/codex#quickstart). Do not downgrade an existing installation or change its login store without understanding the effect.

**Virtual audio**, if missing:

```bash
brew install --cask blackhole-2ch blackhole-16ch
```

Follow the [BlackHole installer](https://github.com/ExistentialAudio/BlackHole#installation-instructions) and restart if requested. Verify both devices are visible in Audio MIDI Setup at 48,000 Hz. Installed files alone do not prove that CoreAudio loaded the devices. Preserve unrelated default audio routes.

Run `/bin/zsh scripts/prerequisites.sh` again, resolve remaining prerequisites, then:

```bash
bun install --frozen-lockfile
```

## 4. Configure the caller and workspace

Inspect for an existing receiver, socket and login services before replacing or starting anything. If there is an existing installation, use [upgrading.md](upgrading.md). Never run two receivers against the same socket or audio devices.

Create the selected workspace if the user does not already have one. Configure without interactive prompts:

```bash
# Replace this fictional caller with the user's actual full number.
mkdir -p "$HOME/Documents/FaceTimeAgentWorkspace"
bun run configure --caller '+15550101001' --project "$HOME/Documents/FaceTimeAgentWorkspace"
```

Use the selected existing project instead if one was provided. The helper validates caller/path values, creates `.env` with mode `0600`, and refuses to overwrite an existing file. Keep the actual caller number out of shared logs and reports. Run `bun run configure --help` for the contract.

OAuth, Codex tasks and `workspace-write` with on-request approvals are defaults. [Configuration](configuration.md) covers optional voices, instructions, models, paths and a second caller. Do not silently broaden caller access or agent permissions to make setup succeed.

## 5. Verify the user's own OAuth and Codex work

```bash
bun run auth:status
```

If a compatible login is missing, explain that this adapter reads Codex's **file credential cache**, then use:

```bash
bun run auth:login
```

The user completes Codex's normal ChatGPT login. This helper explicitly chooses file storage for that invocation; it does not copy credentials into the repo or rewrite Codex's config. If the account is organization-managed, Keychain-only or uses a custom `CODEX_HOME`, follow [oauth.md](oauth.md) before changing anything.

```bash
bun run doctor:voice
bun run doctor:tools
```

The first check requests generated speech without microphone capture/playback. The second asks Codex for a read-only UTC-time command and verifies successful task execution plus generated speech. It does not require optional plugins, place calls, or send messages. These use the user's provider account and may count toward its usage.

Resolve errors at this layer before continuing. A valid login with a 401/403/model denial is not working voice access; report the account/provider blocker. Never silently substitute API-key billing or claim that every account is entitled to this route.

## 6. Configure FaceTime and install the receiver

With the user's authorized desktop-control tools, or with precise instructions for the user:

1. Open FaceTime, sign into the intended Apple Account and enable the **receiving** address in Settings. Read the actual selected address back locally.
2. Verify a normal manually answered FaceTime Audio call reaches this Mac before debugging automation. Let the user initiate the test from the configured caller.
3. Check Focus/Do Not Disturb. If it blocks the chosen caller, adjust only the necessary allowed-person setting with the user's authority; account for Share Across Devices.
4. In FaceTime's Video menu choose **Microphone: BlackHole 2ch** and **Output: BlackHole 16ch**. The caller's voice leaves via 16ch; the agent's voice enters FaceTime via 2ch.

Build and install from the repo root:

```bash
bun run native:install
```

The first build downloads dependencies and can take several minutes. The default executable is `~/.local/bin/facetime-bridge-ax`. First installs can use ad-hoc signing; a paid Apple developer account is not required for that route. Existing-binary updates have a signing guard; use [upgrading.md](upgrading.md), not a blind overwrite.

Grant **Accessibility** to that exact receiver in System Settings → Privacy & Security. Use Command-Shift-G in the file picker to reach `~/.local/bin`. Allow its microphone request when prompted. The terminal or desktop-control tool may need its own permissions. Verify the visible grant; do not edit the privacy database, disable SIP or infer access from a running process.

## 7. Prove the foreground call path

Start `bun run bridge` in a persistent terminal/process session, preserving its output. Run `bun run doctor` from another terminal while no call is active. Handle any microphone prompt and rerun only after resolving the reported cause. The doctor checks call control, virtual capture, silent playback/teardown and provider speech.

When it passes, start `bun start` in a second persistent session. Ask the user to initiate **FaceTime Audio** to the Mac's verified receiving address. Verify all of these:

- The authorized call rings and is answered automatically.
- The user hears the agent and the agent hears the user.
- A harmless request such as “Check the time with your terminal and tell me the result” completes in Codex and is spoken back.
- Hangup returns the controller to idle and releases the audio session.

Do not claim the user's audible experience from byte counts alone. Obtain their confirmation. If a step fails, use [troubleshooting.md](troubleshooting.md), identify the first failed layer, fix it and request a retry only when something relevant changed. No purchases, messages or destructive actions as diagnostics.

## 8. Start at login and finish the handoff

After the successful foreground call, stop both foreground processes with Control-C. Confirm the receiver is no longer listening, then:

```bash
bun run services:preview
bun run services:install
launchctl list | rg 'org.facetime-ai-agent'
bun run doctor
```

The installer refuses existing matching plists/jobs or an active receiver. Do not run an install loop against a collision. A stale socket without a listener is handled by the receiver; inspect other failures before changing files.

Repeat the live-call checklist after switching to launchd. Background privacy behavior can differ. These are per-user login services: keep the Mac awake with a usable GUI session when calls are needed. Discuss the desired availability before changing sleep/lock settings. FileVault/login screens are not bypassed.

Give the user a short final handoff: their receiving FaceTime address, the selected workspace, the checkout and log locations, what was actually verified, and how to stop/resume the services. Keep personal details out of public issues. Mark `.local/setup-status.md` complete only after the second live call succeeds; otherwise record the exact pending step.

Stop using `bun run services:stop`. To resume existing inspected plists, bootstrap receiver then voice in `gui/$(id -u)` using the paths under `~/Library/LaunchAgents`. Do not reinstall over preserved plists. See [setup.md](setup.md) for manual operation and [upgrading.md](upgrading.md) for replacement or rollback.
