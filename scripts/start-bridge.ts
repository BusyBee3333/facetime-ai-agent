import { homedir } from "node:os";
import { join } from "node:path";
import { callerEnvironment } from "./caller";
import { assertSocketAvailable } from "./socket-guard";

const binary = process.env.FACETIME_BRIDGE_BIN || join(homedir(), ".local/bin/facetime-bridge-ax");
await assertSocketAvailable(process.env.FACETIME_BRIDGE_SOCKET || join(homedir(), ".facetime-bridge/bridge.sock"));
const child = Bun.spawn([binary], { env: callerEnvironment(), stdin: "ignore", stdout: "inherit", stderr: "inherit" });
for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => child.kill(signal));
process.exit(await child.exited);
