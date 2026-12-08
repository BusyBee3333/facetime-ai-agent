# Set up your FaceTime-to-Codex agent

**Starting from scratch or asking an agent to install this?** Follow [the complete agent setup runbook](agent-setup.md), which includes Git, Xcode tools, Homebrew, Bun and Codex installation. This page is the shorter manual route once those prerequisites exist. For an existing installation, read [upgrade notes](upgrading.md).

Run these steps on the Mac that will receive calls. Keep the checkout in a permanent location: launch agents reference it by absolute path. Do not install over another working voice bridge.

## 1. Confirm FaceTime can receive a normal call

Sign into FaceTime with the intended Apple Account. In **FaceTime → Settings → General**, check the phone number or email you want people to call. Test a manual **FaceTime Audio** call before adding automation.

The receiving address belongs to the Mac's FaceTime account. `FACETIME_BRIDGE_AUTHORIZED_CALLER_E164` is the separate number of the person allowed to call the agent. Use the full number, such as `+15550101001`, not a suffix, contact name, or receiving address. The example is fictional.

In **System Settings → Focus**, allow the authorized caller if Focus is on. Be aware that Share Across Devices can synchronize a Focus change. Regular cellular calls and “Calls from iPhone” use a separate route and are not required here.

## 2. Configure your agent and OAuth

```bash
bun install --frozen-lockfile
bun run configure
bun run auth:status
```

If needed, use `bun run auth:login`, then `bun run doctor:voice`. See [OAuth setup](oauth.md). The diagnostic requests a short generated greeting but does not capture or play audio, place a call, or dispatch a Codex task.

To configure manually instead of using the prompt:

```bash
cp .env.example .env
chmod 600 .env
```

Edit `.env` locally. Set the caller and an absolute project folder. Do not paste your OAuth token into it. Existing `.env` files are never overwritten by the prompt.

## 3. Install the audio drivers

Install [Homebrew](https://brew.sh) if needed, then the official BlackHole casks:

```bash
brew install --cask blackhole-2ch blackhole-16ch
```

Follow the driver's prompts and restart the Mac if the installer requests it. In Audio MIDI Setup, verify **BlackHole 2ch** and **BlackHole 16ch** are present with a 48,000 Hz format. The bridge uses 24 kHz mono PCM16 for transport and converts the hardware audio.

BlackHole is a separate dependency; its license is described in [third-party notices](../THIRD_PARTY_NOTICES.md).

## 4. Build and install the receiver

Install Xcode command-line tools if you have not already:

```bash
xcode-select --install
```

Check `swift --version` is at least 6.1. Build/install:

```bash
bun run native:install
```

The first Swift build downloads dependencies and can take several minutes. The receiver installs at `~/.local/bin/facetime-bridge-ax` unless `FACETIME_BRIDGE_BIN` is set.

For repeatable updates, set `FACETIME_SIGNING_IDENTITY` in your local `.env` to an existing Apple Development identity from `security find-identity -v -p codesigning`. The installer uses the stable identifier `org.facetime-ai-agent.bridge`. It never obtains or shares a signing certificate.

On a first install without an identity, it uses ad-hoc signing. Rebuilding an ad-hoc binary can invalidate its macOS privacy grants. For that reason, replacing an existing receiver requires an explicit stable signing identity. The installer backs up an existing executable and does not restart any services.

In **System Settings → Privacy & Security → Accessibility**, add and enable the installed receiver. In the file picker, use Command-Shift-G to enter `~/.local/bin`. Allow microphone access when macOS prompts for the receiver. If permissions were granted to an old ad-hoc build, refresh the entry for the current executable.

## 5. Select FaceTime audio devices

In FaceTime's **Video** menu:

| Setting | Device |
|---|---|
| Microphone | **BlackHole 2ch** |
| Output | **BlackHole 16ch** |

The caller's voice leaves FaceTime through 16ch and is captured by the bridge. The agent speaks into 2ch, which FaceTime uses as its microphone. A camera is unnecessary for this audio-only flow.

## 6. Start manually and check

In one terminal, from the repository root:

```bash
bun run bridge
```

In a second terminal, while no call is active:

```bash
bun run doctor
```

The doctor checks native readiness, call-control permissions, eight seconds of virtual capture, silent playback/teardown, and realtime greeting output. It does not send captured audio to the provider. If it passes, start the adapter:

```bash
bun start
```

Call the Mac's receiving number/email using **FaceTime Audio** from the configured caller. Confirm that the agent answers, you hear it, it hears you, and a harmless requested Codex task reaches completion. Begin with something like “Check the time using your terminal and tell me the result.” Do not use a message send, purchase or destructive change as a diagnostic.

After hangup, check the adapter reports an idle state and audio totals. A running PID or a provider greeting alone is not a completed call test.

## 7. Start at login

Stop both manual terminal processes with Control-C before installing launch agents. Preview them first:

```bash
bun run services:preview
bun run services:install
```

The installer writes private plists under `~/Library/LaunchAgents`, with absolute paths derived from this checkout and the current Bun executable. They load the local `.env`; credentials are not embedded in the plists. Logs go to `~/Library/Logs/facetime-ai-agent`.

The installer refuses an existing matching plist or loaded service instead of overwriting another deployment. It is an initial installer, not an updater. If installation partially fails, inspect the preserved plists and launchctl state before retrying. Do not run a second daemon against the same socket/audio devices.

```bash
launchctl list | rg 'org.facetime-ai-agent'
bun run doctor
```

Repeat a live call after switching from terminal to launchd: background macOS permissions can differ. Keep a usable logged-in GUI session; this project does not bypass a locked/login console, Focus or Apple sign-in.

To stop the services installed from this checkout:

```bash
bun run services:stop
```

This preserves configuration and plists. It refuses to stop matching labels owned by a different checkout. To resume an inspected existing installation, bootstrap its two plists in the current user's `gui/$(id -u)` domain, receiver first, then adapter. Reinstalling over them is intentionally not automatic.
