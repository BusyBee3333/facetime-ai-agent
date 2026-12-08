import { join } from "node:path";

function xml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export const labels = ["org.facetime-ai-agent.bridge", "org.facetime-ai-agent.voice"] as const;

export function launchAgents(root: string, bun: string, logs: string): Record<string, string> {
  return Object.fromEntries(labels.map((label, i) => {
    const args = [bun, `--env-file=${join(root, ".env")}`, "run", join(root, i === 0 ? "scripts/start-bridge.ts" : "adapter/src/main.ts")];
    return [label, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array>${args.map(x => `<string>${xml(x)}</string>`).join("")}</array>
<key>WorkingDirectory</key><string>${xml(root)}</string>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>10</integer>
<key>StandardOutPath</key><string>${xml(join(logs, `${label}.out.log`))}</string>
<key>StandardErrorPath</key><string>${xml(join(logs, `${label}.err.log`))}</string>
</dict></plist>
`];
  }));
}
