import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, copyFileSync, readFileSync, statSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { callerEnvironment, validateCallers } from "../caller";
import { launchAgents, labels } from "../launch-agents";

test("guided configuration creates private OAuth/Codex settings and refuses overwrites", () => {
  const root = mkdtempSync(join(tmpdir(), "FaceTimeAgent-config-"));
  try {
    mkdirSync(join(root, "scripts"));
    for (const name of ["configure.ts", "caller.ts"]) copyFileSync(join(import.meta.dir, "..", name), join(root, "scripts", name));
    copyFileSync(join(import.meta.dir, "../../.env.example"), join(root, ".env.example"));
    const run = () => Bun.spawnSync([process.execPath, "run", join(root, "scripts/configure.ts")], {
      cwd: root, stdin: Buffer.from(`+15550101001\n${root}\n`), stdout: "pipe", stderr: "pipe",
    });
    const result = run(); expect(result.exitCode, result.stderr.toString()).toBe(0);
    const file = join(root, ".env"); const contents = readFileSync(file, "utf8");
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(contents).toContain("AUTH_MODE=codex-oauth"); expect(contents).toContain("CODEX_ENABLED=1");
    expect(contents).toContain(`CODEX_WORKDIR="${realpathSync(root)}"`);
    expect(run().exitCode).not.toBe(0); expect(readFileSync(file, "utf8")).toBe(contents);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("only exact distinct caller identities reach the native environment", () => {
  const primary = "+15550101001";
  expect(callerEnvironment({ FACETIME_BRIDGE_AUTHORIZED_CALLER_E164: primary }).FACETIME_BRIDGE_AUTHORIZED_CALLER_E164).toBe(primary);
  expect(() => validateCallers(primary, "+15550101002")).not.toThrow();
  for (const invalid of ["", "5550101001", primary + " ", "caller@example.invalid"]) expect(() => validateCallers(invalid)).toThrow();
  for (const additional of [primary, "", "5550101002"]) expect(() => validateCallers(primary, additional)).toThrow();
});

test("generated launch agents round-trip paths with spaces and XML characters without credentials", () => {
  const dir = mkdtempSync(join(tmpdir(), "FaceTimeAgent-plists-"));
  try {
    const root = "/tmp/A & B <project>";
    const agents = launchAgents(root, "/tmp/Bun Tools/bun", "/tmp/Logs & Stuff");
    for (const label of labels) {
      const path = join(dir, `${label}.plist`); writeFileSync(path, agents[label]);
      const result = Bun.spawnSync(["/usr/bin/plutil", "-extract", "WorkingDirectory", "raw", path], { stdout: "pipe", stderr: "pipe" });
      expect(result.exitCode, result.stderr.toString()).toBe(0);
      expect(result.stdout.toString().trim()).toBe(root);
      const args = Bun.spawnSync(["/usr/bin/plutil", "-extract", "ProgramArguments", "json", "-o", "-", path], { stdout: "pipe", stderr: "pipe" });
      expect(JSON.parse(args.stdout.toString())).toContain(`--env-file=${root}/.env`);
      expect(agents[label]).not.toContain("OPENAI_API_KEY");
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
