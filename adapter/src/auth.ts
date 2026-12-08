import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

type CodexAuth = {
  auth_mode?: string;
  tokens?: { access_token?: string };
};

function decodeExpiry(token: string): number {
  const payload = token.split(".")[1];
  if (!payload) throw new Error("Codex OAuth access token is not a JWT");
  let parsed: { exp?: number };
  try { parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); }
  catch { throw new Error("Codex OAuth access token has an invalid payload"); }
  if (!Number.isFinite(parsed.exp)) throw new Error("Codex OAuth access token has no valid expiry");
  return Number(parsed.exp) * 1000;
}

export function readAuthToken(mode: string): string {
  if (mode === "platform-api-key") {
    const key = process.env.OPENAI_API_KEY?.trim();
    if (!key) throw new Error("AUTH_MODE=platform-api-key requires OPENAI_API_KEY");
    return key;
  }
  if (!new Set(["codex-oauth", "codex", "chatgpt"]).has(mode)) {
    throw new Error(`unsupported AUTH_MODE: ${mode}`);
  }

  const authPath = codexAuthPath();
  let stat: ReturnType<typeof statSync>;
  try { stat = statSync(authPath); }
  catch { throw new Error("No readable Codex OAuth file cache. Run bun run auth:login; see docs/oauth.md for OS-keychain storage."); }
  if ((stat.mode & 0o077) !== 0) throw new Error(`Codex OAuth cache permissions are too broad: ${authPath}`);
  let auth: CodexAuth;
  try { auth = JSON.parse(readFileSync(authPath, "utf8")); }
  catch { throw new Error("Codex OAuth cache is not valid JSON; sign in through Codex again."); }
  if (auth.auth_mode !== "chatgpt") throw new Error("Codex is not signed in with ChatGPT OAuth");
  const token = auth.tokens?.access_token;
  if (!token) throw new Error("Codex OAuth cache has no access token");
  const minimumValidityMs = Number(process.env.CODEX_OAUTH_MIN_VALIDITY_SECS || 3600) * 1000;
  if (!Number.isFinite(minimumValidityMs) || minimumValidityMs < 0) throw new Error("Invalid CODEX_OAUTH_MIN_VALIDITY_SECS");
  if (decodeExpiry(token) - Date.now() < minimumValidityMs) {
    throw new Error("Codex OAuth access token expires too soon; use Codex to refresh the login, then rerun bun run auth:status");
  }
  return token;
}

export function codexAuthPath(): string {
  return process.env.CODEX_AUTH_PATH || join(process.env.CODEX_HOME || join(homedir(), ".codex"), "auth.json");
}

export function oauthStatus(): { mode: string; cachePath: string; expiresAt: string } {
  const token = readAuthToken("codex-oauth");
  return { mode: "codex-oauth", cachePath: codexAuthPath(), expiresAt: new Date(decodeExpiry(token)).toISOString() };
}
