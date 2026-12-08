import { afterEach, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codexAuthPath, oauthStatus, readAuthToken } from "../src/auth";

const original = { path: process.env.CODEX_AUTH_PATH, home: process.env.CODEX_HOME, min: process.env.CODEX_OAUTH_MIN_VALIDITY_SECS };
let dir: string | undefined;
afterEach(() => {
  for (const [name, value] of Object.entries({ CODEX_AUTH_PATH: original.path, CODEX_HOME: original.home, CODEX_OAUTH_MIN_VALIDITY_SECS: original.min })) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
  if (dir) rmSync(dir, { recursive: true, force: true }); dir = undefined;
});
function cache(seconds: number, mode = "chatgpt"): string {
  dir ??= mkdtempSync(join(tmpdir(), "FaceTimeAgent-oauth-test-"));
  const token = `fixture.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds })).toString("base64url")}.not-a-real-signature`;
  process.env.CODEX_AUTH_PATH = join(dir, "auth.json");
  process.env.CODEX_OAUTH_MIN_VALIDITY_SECS = "3600";
  writeFileSync(process.env.CODEX_AUTH_PATH, JSON.stringify({ auth_mode: mode, tokens: { access_token: token } }), { mode: 0o600 });
  return token;
}

test("OAuth reads the existing cache afresh and status never returns the token", () => {
  const first = cache(7200);
  expect(readAuthToken("codex-oauth")).toBe(first);
  expect(JSON.stringify(oauthStatus())).not.toContain(first);
  const refreshed = cache(14400);
  expect(readAuthToken("chatgpt")).toBe(refreshed);
});
test("OAuth refuses expired credentials, broad file permissions, and API-key login caches", () => {
  cache(10); expect(() => readAuthToken("codex-oauth")).toThrow("expires too soon");
  cache(7200); chmodSync(process.env.CODEX_AUTH_PATH!, 0o644);
  expect(() => readAuthToken("codex-oauth")).toThrow("permissions are too broad");
  chmodSync(process.env.CODEX_AUTH_PATH!, 0o600); cache(7200, "apikey");
  expect(() => readAuthToken("codex-oauth")).toThrow("ChatGPT OAuth");
});
test("OAuth honors CODEX_HOME without falling back to an unrelated user's cache", () => {
  cache(7200); process.env.CODEX_HOME = dir; delete process.env.CODEX_AUTH_PATH;
  expect(codexAuthPath()).toBe(join(dir!, "auth.json"));
  expect(oauthStatus().mode).toBe("codex-oauth");
});
