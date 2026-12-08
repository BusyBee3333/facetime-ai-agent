# Upgrade an existing installation

The current public identity is **FaceTime AI Agent**. Runtime names are:

| Item | Current value |
|---|---|
| Packages | `facetime-ai-agent`, `facetime-ai-agent-adapter` |
| Receiver launch agent / signing identifier | `org.facetime-ai-agent.bridge` |
| Voice launch agent | `org.facetime-ai-agent.voice` |
| Optional caller Keychain service | `org.facetime-ai-agent.bridge.authorized-caller` |
| Logs | `~/Library/Logs/facetime-ai-agent` |
| Default receiver | `~/.local/bin/facetime-bridge-ax` |
| Default socket | `~/.facetime-bridge/bridge.sock` |

Earlier installations can use different labels, signing IDs and log paths. New labels do not mean the old receiver has stopped. The launcher checks the socket and refuses to start over a running receiver. There is no automatic migration of another installation's caller, login cache or services.

1. Inspect the existing checkout's `.env`, launch-agent plists, loaded jobs and installed receiver signature locally. Do not paste them into issues. Identify which installation owns the socket and binary, and wait for active calls/tasks to finish.
2. Preserve the existing `.env`, binary and plists in a private backup. Stop the two jobs using their actual inspected labels in the current user's GUI domain. Move retired plists out of `~/Library/LaunchAgents` so they do not restart at login. Do not stop unrelated jobs or delete Keychain entries.
3. Use a new permanent checkout for this version. Explicitly configure the caller number and project with the current configuration helper. Existing OAuth can be reused in place if the user still intends to use that account. Keep personal values local.
4. If replacing the existing binary, supply its stable `FACETIME_SIGNING_IDENTITY` and expect to review privacy grants when the bundle identifier changes. Without a stable identity, choose a new `FACETIME_BRIDGE_BIN` path in `.env` for a fresh ad-hoc install, preserve the old binary, and grant permissions to the new path. Do not blindly remove the replacement guard.
5. Follow [setup](setup.md) through foreground diagnostics and a real call. Then install the new login services. A stale socket with no listener can be replaced by the receiver; a live listener or uninspectable socket must be resolved first.
6. Verify a call after switching to login services. Record the active checkout, binary, labels and log directory locally so future repairs target the right deployment.

To roll back, stop the new jobs, preserve their plists outside LaunchAgents, restore the previous binary/configuration/plists from the private backup, and bootstrap only those inspected previous jobs. Recheck privacy grants and a live call.
