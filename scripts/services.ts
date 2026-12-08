import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { labels, launchAgents } from "./launch-agents";
import { assertSocketAvailable } from "./socket-guard";

const command = process.argv[2];
if (!["preview", "install", "stop"].includes(command)) throw new Error("Use preview, install, or stop.");
const root = resolve(import.meta.dir, "..");
const logs = join(homedir(), "Library/Logs/facetime-ai-agent");
const agents = join(homedir(), "Library/LaunchAgents");
const domain = `gui/${process.getuid!()}`;
const plists = launchAgents(root, process.execPath, logs);
if (command === "preview") {
  for (const [label, contents] of Object.entries(plists)) console.log(`${label}\n${contents}`);
} else {
  if (process.platform !== "darwin") throw new Error("Launch agents require macOS.");
  if (command === "install") {
    const env = join(root, ".env");
    if (!existsSync(env) || (statSync(env).mode & 0o077) !== 0) throw new Error("Create .env and chmod 600 .env first.");
    const socket = process.env.FACETIME_BRIDGE_SOCKET || join(homedir(), ".facetime-bridge/bridge.sock");
    await assertSocketAvailable(socket);
    // Refuse collisions with an existing installation, including the original
    // private deployment. No implicit stop, overwrite or service takeover.
    for (const label of labels) {
      const loaded = Bun.spawnSync(["launchctl", "print", `${domain}/${label}`], { stdout: "ignore", stderr: "ignore" });
      if (existsSync(join(agents, `${label}.plist`)) || loaded.exitCode === 0) throw new Error(`Existing ${label}: inspect it; this installer will not overwrite or restart it.`);
    }
    mkdirSync(agents, { recursive: true }); mkdirSync(logs, { recursive: true, mode: 0o700 });
    const installed: string[] = [];
    try {
      for (const [label, contents] of Object.entries(plists)) {
        const path = join(agents, `${label}.plist`);
        writeFileSync(path, contents, { mode: 0o600, flag: "wx" });
        const result = Bun.spawnSync(["launchctl", "bootstrap", domain, path], { stdout: "inherit", stderr: "inherit" });
        if (result.exitCode !== 0) throw new Error(`Could not bootstrap ${label}. The plist is preserved for inspection.`);
        installed.push(label);
      }
    } catch (error) {
      for (const label of installed) Bun.spawnSync(["launchctl", "bootout", `${domain}/${label}`], { stdout: "ignore", stderr: "ignore" });
      throw error;
    }
    console.log(`Installed two launch agents. Inspect ${logs} and run the idle doctor, then verify a live call.`);
  } else {
    // Stop only agents that point at this checkout, not a different deployment.
    for (const label of [...labels].reverse()) {
      const path = join(agents, `${label}.plist`);
      if (!existsSync(path)) continue;
      const check = Bun.spawnSync(["/usr/bin/plutil", "-extract", "WorkingDirectory", "raw", path], { stdout: "pipe", stderr: "pipe" });
      if (check.exitCode !== 0 || check.stdout.toString().trim() !== root) throw new Error(`${label} belongs to another checkout; refusing to stop it.`);
      const result = Bun.spawnSync(["launchctl", "bootout", `${domain}/${label}`], { stdout: "inherit", stderr: "inherit" });
      if (result.exitCode !== 0) throw new Error(`Could not stop ${label}; inspect launchctl state.`);
    }
    console.log("Services stopped; plists and local configuration preserved.");
  }
}
