import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { validateCallers } from "./caller";

const root = resolve(import.meta.dir, "..");
const file = join(root, ".env");
if (existsSync(file)) throw new Error(".env already exists; edit it locally. No settings were overwritten.");
console.log("Configure your FaceTime-to-Codex agent. Your Apple receiving address is selected separately in FaceTime Settings.");
const caller = prompt("Your caller phone number in exact E.164 format (for example +15550101001):");
if (!caller) throw new Error("Cancelled: no caller configured.");
validateCallers(caller);
const entered = prompt("Absolute project folder Codex should work in (blank = this repository):", root);
if (entered === null) throw new Error("Cancelled: no configuration written.");
const project = realpathSync(entered || root);
if (!statSync(project).isDirectory() || project === "/" || project === homedir()) throw new Error("Choose a specific project folder, not the root or entire home directory.");
if (/[\r\n"$`\\]/.test(project)) throw new Error("For the guided .env writer, choose a project path without quotes, newlines, dollar signs, backticks or backslashes; otherwise configure .env manually.");
const template = readFileSync(join(root, ".env.example"), "utf8")
  .replace("FACETIME_BRIDGE_AUTHORIZED_CALLER_E164=\n", `FACETIME_BRIDGE_AUTHORIZED_CALLER_E164=${caller}\n`)
  .replace("CODEX_WORKDIR=\n", `CODEX_WORKDIR="${project}"\n`);
writeFileSync(file, template, { mode: 0o600, flag: "wx" });
console.log("Created private .env with ChatGPT/Codex OAuth, Codex tasks enabled, and workspace-write sandbox. Next: bun run auth:status (or auth:login), then bun run doctor:voice.");
