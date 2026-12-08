# Security and privacy

This is a local FaceTime-to-Realtime client with optional-to-disable Codex work tools. It automatically answers only callers the native receiver can authorize. Use it on a Mac/account intended for this purpose, and keep its GUI and Apple sign-in under your control.

- OAuth credentials stay in your own Codex cache. The bridge reads the access token and sends it only to the official OpenAI Realtime endpoint. It does not copy credentials into this repository or refresh the shared login cache itself.
- Live audio goes to OpenAI. Requested work and tool results pass through Codex and the realtime voice session. Local recordings are off unless explicitly enabled in the native bridge.
- Keep `.env` and auth files private. Never commit logs, recordings, phone numbers, contact databases, tokens or signing certificates.
- The caller allowlist is an identity check, not blanket permission for every possible task. Codex uses a project sandbox and on-request approvals. Broader access is a deliberate local configuration choice.
- Spoken approval is limited to one described command. Broader/file permission changes and interactive plugin sign-ins require desktop review. Hanging up denies pending approvals; already-dispatched work may finish.
- Contacts resolution reads local Contacts data only to map the exact configured number to one unique display name. Missing/ambiguous mapping fails closed. Do not grant broad new system access merely to work around ambiguous identity.
- No unauthenticated public audio server is created. Native audio/control uses a private Unix socket, and only one audio session should be active.

If you find a security issue, avoid posting secret data in a public issue. Use GitHub's private vulnerability reporting if enabled, or open a minimal issue asking for a private reporting channel without exploit details or credentials.
