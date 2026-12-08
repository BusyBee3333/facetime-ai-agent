import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, writeFileSync, rmSync, mkdirSync, copyFileSync, readFileSync, statSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { callerEnvironment, validateCallers } from "../caller";
import { launchAgents, labels } from "../launch-agents";
import { assertSocketAvailable } from "../socket-guard";
import { createServer } from "node:net";

test("an agent can configure without stdin; incomplete flags and invalid paths write nothing", () => {
  const root = mkdtempSync(join(tmpdir(), "facetime-config-"));
  try {
    mkdirSync(join(root, "scripts"));
    for (const name of ["configure.ts", "caller.ts"]) copyFileSync(join(import.meta.dir, "..", name), join(root, "scripts", name));
    copyFileSync(join(import.meta.dir, "../../.env.example"), join(root, ".env.example"));
    const run = (args: string[]) => Bun.spawnSync([process.execPath, "run", join(root, "scripts/configure.ts"), ...args], { cwd: root, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
    for (const args of [["--caller", "+15550101001"], ["--unknown", "x"], ["--caller", "bad", "--project", root], ["--caller", "+15550101001", "--project", "."]]) {
      expect(run(args).exitCode).not.toBe(0);
      expect(existsSync(join(root, ".env"))).toBe(false);
    }
    const project = join(root, "Work & Projects"); mkdirSync(project);
    const args = ["--caller", "+15550101001", "--project", project];
    const result = run(args); expect(result.exitCode, result.stderr.toString()).toBe(0);
    const file = join(root, ".env");
    expect(statSync(file).mode & 0o777).toBe(0o600);
    const contents = readFileSync(file, "utf8");
    expect(contents).toContain(`CODEX_WORKDIR="${realpathSync(project)}"`);
    expect(run(args).exitCode).not.toBe(0);
    expect(readFileSync(file, "utf8")).toBe(contents);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("receiver startup refuses a live socket and does not remove it", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ft-"));
  const path = join(dir, "s");
  const server = createServer(socket => socket.end());
  try {
    await assertSocketAvailable(path);
    await new Promise<void>(resolve => server.listen(path, resolve));
    await expect(assertSocketAvailable(path)).rejects.toThrow("already owns");
    expect(statSync(path).isSocket()).toBe(true);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});

test("receiver startup refuses regular files at the socket path", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ft-")); const path = join(dir, "s");
  try {
    writeFileSync(path, "preserve me");
    await expect(assertSocketAvailable(path)).rejects.toThrow("not a socket");
    expect(readFileSync(path, "utf8")).toBe("preserve me");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("receiver startup permits a stale socket after its owner exits", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ft-")); const path = join(dir, "s");
  const child = Bun.spawn([process.execPath, "-e", 'require("node:net").createServer().listen(process.argv[1], () => console.log("ready"))', path], { stdout: "pipe", stderr: "pipe" });
  try {
    const reader = child.stdout.getReader();
    const ready = await reader.read(); reader.releaseLock();
    expect(new TextDecoder().decode(ready.value)).toContain("ready");
    child.kill("SIGKILL"); await child.exited;
    expect(statSync(path).isSocket()).toBe(true);
    await assertSocketAvailable(path);
    expect(statSync(path).isSocket()).toBe(true);
  } finally { child.kill(); await child.exited; rmSync(dir, { recursive: true, force: true }); }
});

test("prerequisite check rejects a cloud Linux host before running Mac setup", () => {
  const dir = mkdtempSync(join(tmpdir(), "ft-host-"));
  try {
    writeFileSync(join(dir, "uname"), '#!/bin/sh\necho Linux\n', { mode: 0o755 });
    const result = Bun.spawnSync(["/bin/zsh", join(import.meta.dir, "../prerequisites.sh")], { env: { ...process.env, PATH: `${dir}:/usr/bin:/bin` }, stdout: "pipe", stderr: "pipe" });
    expect(result.exitCode).toBe(1);
    expect(result.stdout.toString()).toContain("not a Linux/Windows/cloud agent sandbox");
    expect(result.stdout.toString()).not.toContain("PASS:");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("guided configuration creates private OAuth/Codex settings and refuses overwrites", () => {
  const root = mkdtempSync(join(tmpdir(), "facetime-config-"));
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
  const dir = mkdtempSync(join(tmpdir(), "facetime-plists-"));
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
