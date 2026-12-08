import { homedir } from "node:os";
import { join } from "node:path";

function booleanValue(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  return /^(1|true|yes|on)$/i.test(value);
}

function positiveInteger(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a positive integer`);
  return value;
}

function sandboxValue(): "read-only" | "workspace-write" | "danger-full-access" {
  const value = process.env.CODEX_SANDBOX || "workspace-write";
  if (!["read-only", "workspace-write", "danger-full-access"].includes(value)) throw new Error("Invalid CODEX_SANDBOX");
  return value as "read-only" | "workspace-write" | "danger-full-access";
}

export const config = {
  codexEnabled: booleanValue("CODEX_ENABLED", true),
  codexBinary: process.env.CODEX_BIN || "codex",
  codexWorkdir: process.env.CODEX_WORKDIR || process.cwd(),
  codexModel: process.env.CODEX_MODEL || undefined,
  codexSandbox: sandboxValue(),
  executablePath: [join(homedir(), ".local/bin"), join(homedir(), ".bun/bin"), "/opt/homebrew/bin", "/usr/local/bin", process.env.PATH, "/usr/bin", "/bin", "/usr/sbin", "/sbin"].filter(Boolean).join(":"),
  model: process.env.REALTIME_MODEL || "gpt-realtime-2.1",
  voice: process.env.REALTIME_VOICE || "marin",
  wsUrl: process.env.REALTIME_WS_URL || "wss://api.openai.com/v1/realtime",
  authMode: (process.env.AUTH_MODE || "codex-oauth").toLowerCase(),
  pollMs: positiveInteger("FACETIME_BRIDGE_POLL_MS", 300),
  sessionMaxSeconds: positiveInteger("SESSION_MAX_SECS", 55 * 60),
  startGreeting: booleanValue("START_GREETING", true),
  greeting:
    process.env.START_GREETING_TEXT ||
    "Greet the caller as FaceTimeAgent in one short, warm sentence and ask how you can help.",
  instructions:
    process.env.REALTIME_INSTRUCTIONS ||
    [
      "You are FaceTimeAgent, a helpful personal assistant speaking on a live FaceTime Audio call.",
      "Keep responses natural, warm, and concise, usually one or two sentences.",
      "Never read code, markdown, URLs, or long lists unless explicitly asked.",
      "The caller controls the call. When they say goodbye, respond briefly and wait for them to hang up.",
      "Do not claim to have used tools or taken actions without evidence from the available tools.",
    ].join(" "),
} as const;
