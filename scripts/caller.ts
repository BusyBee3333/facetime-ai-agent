import { execFileSync } from "node:child_process";
import { userInfo } from "node:os";

export function validateCallers(primary: string, additional?: string): void {
  const exact = /^\+[1-9][0-9]{7,14}$/;
  if (!exact.test(primary)) throw new Error("Set one exact FACETIME_BRIDGE_AUTHORIZED_CALLER_E164 in .env or Keychain before starting.");
  if (additional !== undefined && (!exact.test(additional) || additional === primary)) {
    throw new Error("The optional additional caller must be a different exact E.164 number; omit it when unused.");
  }
}

export function callerEnvironment(environment: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  let primary = environment.FACETIME_BRIDGE_AUTHORIZED_CALLER_E164;
  if (!primary) {
    try {
      primary = execFileSync("/usr/bin/security", ["find-generic-password", "-a", userInfo().username,
        "-s", "org.facetime-ai-agent.bridge.authorized-caller", "-w"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    } catch { throw new Error("No authorized caller in .env or the current user's Keychain."); }
  }
  const additional = environment.FACETIME_BRIDGE_ADDITIONAL_CALLER_E164;
  validateCallers(primary, additional);
  return { ...environment, FACETIME_BRIDGE_AUTHORIZED_CALLER_E164: primary };
}
