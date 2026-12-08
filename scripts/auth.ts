import { config } from "../adapter/src/config";
import { oauthStatus } from "../adapter/src/auth";

const action = process.argv[2];
if (action === "status") {
  console.log(JSON.stringify({ ok: true, ...oauthStatus(), note: "Local credentials valid; run bun run doctor:voice to check provider access." }, null, 2));
} else if (action === "login") {
  if (process.env.CODEX_AUTH_PATH) throw new Error("CODEX_AUTH_PATH is an explicit cache override. Sign in with the Codex installation that owns it, or unset the override before using this helper.");
  console.log("Opening Codex's own ChatGPT login. This explicit helper selects Codex file credential storage; it does not copy or print tokens. See docs/oauth.md.");
  const child = Bun.spawn([config.codexBinary, "-c", 'cli_auth_credentials_store="file"', "login"], {
    env: { ...process.env, PATH: config.executablePath }, stdin: "inherit", stdout: "inherit", stderr: "inherit",
  });
  const code = await child.exited;
  if (code !== 0) process.exit(code);
  console.log(JSON.stringify({ ok: true, ...oauthStatus() }, null, 2));
} else { throw new Error("Use login or status."); }
