# ChatGPT/Codex OAuth for realtime voice

OAuth is the primary path in this project. The adapter reads the current user's existing Codex ChatGPT access token from the local credential cache and uses it for the OpenAI Realtime WebSocket. The Codex task process separately uses the same user's normal Codex authentication and configuration.

## Existing login

```bash
bun run auth:status
bun run doctor:voice
```

`auth:status` checks the local cache, login mode, file permissions and token expiry. It reports only the cache path, mode and expiry, never the token. `doctor:voice` checks actual realtime access by requesting a short generated greeting, without a FaceTime call, microphone capture, audio playback, or task execution.

The cache path is resolved in this order:

1. Explicit `CODEX_AUTH_PATH`.
2. `$CODEX_HOME/auth.json` when `CODEX_HOME` is set.
3. `~/.codex/auth.json`.

The cache must contain a ChatGPT OAuth login (`auth_mode: "chatgpt"` and `tokens.access_token`) and must not grant group/other permissions. Codex owns this file; the bridge reads it in place and never creates a token copy. Access tokens are reread when a new voice session starts.

## Sign in through Codex

Install the [official Codex CLI](https://learn.chatgpt.com/docs/quickstart), then:

```bash
bun run auth:login
```

The helper invokes Codex's own browser-based ChatGPT login using:

```bash
codex -c 'cli_auth_credentials_store="file"' login
```

It does not implement an OAuth client, request a password itself, collect a refresh token, or upload your credential file. The user completes the normal sign-in in their browser. Do not use another person's credential file.

Codex can store credentials in a file or an OS credential store. This adapter currently supports **the file cache**, not direct Keychain extraction. The login helper explicitly selects file storage for that invocation; it does not rewrite your Codex configuration. If your usual Codex installation uses a different store, make a deliberate choice about the store you want to maintain, or keep the existing policy and do not use this helper. Organization-managed authentication rules still apply. See [official Codex authentication documentation](https://learn.chatgpt.com/docs/auth).

If you set `CODEX_AUTH_PATH`, the helper will not guess which Codex installation owns it. Sign in using that installation or remove the override. When using a separate `CODEX_HOME`, configure and authenticate that same home for both voice and tasks; it also controls the available Codex settings/tools.

## Refresh and errors

- **Missing cache:** complete the Codex login for the selected home/store.
- **Wrong login mode:** sign in with ChatGPT rather than an API-key-only Codex login.
- **Permissions too broad:** repair permissions on your own cache (normally mode `0600`); do not move it into this repository.
- **Expires too soon:** let Codex refresh the login or sign in through it again, then rerun the checks. The bridge deliberately does not independently refresh or overwrite a shared OAuth credential cache. It normally requires at least one hour of token validity before starting a voice session.
- **401/403/model access error despite valid cache:** local sign-in and provider entitlement are separate. Confirm the actual account/model response; do not repeatedly replay an unauthorized request, bypass access checks, or silently switch to API-key billing.

The OAuth credential is restricted to `wss://api.openai.com/v1/realtime` in this adapter. Alternative WebSocket URLs are not accepted in OAuth mode.

## What “ChatGPT voice through OAuth” means here

This is a custom FaceTime speech client for OpenAI Realtime, authenticated with the ChatGPT OAuth token held by Codex. Spoken work uses the real Codex app-server and its saved tasks. It does not attach to an existing ChatGPT Voice conversation or inherit that conversation's history. Desktop-only UI tools are not automatically present in app-server sessions.

The original deployment successfully used this route with `gpt-realtime-2.1` and no separate API key. OpenAI documents [Codex login/storage](https://learn.chatgpt.com/docs/auth) and [the realtime model](https://developers.openai.com/api/docs/models/gpt-realtime-2.1); those pages do not establish that every ChatGPT account has this particular OAuth-to-Realtime entitlement. Run the provider diagnostic for your own account. Do not promise universal subscription access, a specific billing treatment or unlimited usage.

An explicit `AUTH_MODE=platform-api-key` with `OPENAI_API_KEY` remains available for users who deliberately choose an API-backed alternative or for local fixture tests. It is not the default and there is no automatic fallback.
