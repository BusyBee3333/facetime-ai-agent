import { config } from "./config";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";

export interface CodexRpc {
  request(method: string, params: any): Promise<any>;
  respond(id: string | number, result: unknown): void;
  onMessage(listener: (message: any) => boolean | void): () => void;
}

/** Documented stdio app-server protocol. No TCP listener, shell, CLI fallback,
 * copied credentials, or changes to the desktop app's running server. */
export class CodexStdioRpc implements CodexRpc {
  private child?: ChildProcessWithoutNullStreams;
  private ready?: Promise<void>;
  private nextId = 0;
  private listeners = new Set<(message: any) => boolean | void>();
  private pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();

  onMessage(fn: (message: any) => boolean | void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  respond(id: string | number, result: unknown) { this.send({ id, result }); }
  async request(method: string, params: any) {
    await this.connect();
    return this.rawRequest(method, params);
  }
  private connect(): Promise<void> {
    if (this.ready) return this.ready;
    const env = { ...process.env };
    for (const key of ["CODEX_THREAD_ID", "CODEX_TURN_ID", "CODEX_SESSION_ID", "CODEX_APP_TOOLS_PIPE_PATH", "CODEX_INTERNAL_ORIGINATOR_OVERRIDE", "CODEX_PERMISSION_PROFILE"]) delete env[key];
    // launchd does not have an interactive shell's executable search path.
    env.PATH = config.executablePath;
    const child = spawn(config.codexBinary, ["app-server"], { stdio: ["pipe", "pipe", "pipe"], env });
    this.child = child;
    child.stderr.resume(); // Private prompts/tool results and credentials never enter our logs.
    child.stdin.on("error", () => {});
    createInterface({ input: child.stdout }).on("line", line => {
      let message: any;
      try { message = JSON.parse(line); } catch { return; }
      if (!message.method && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id)!;
        this.pending.delete(message.id); clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(`Codex RPC ${message.error.code}: ${String(message.error.message).slice(0, 300)}`));
        else pending.resolve(message.result);
        return;
      }
      let handled = false;
      for (const fn of this.listeners) if (fn(message)) handled = true;
      if (message.id !== undefined && message.method && !handled) {
        this.send({ id: message.id, error: { code: -32601, message: "This FaceTime client cannot fulfill this interactive request. Continue in Codex." } });
      }
    });
    const failed = () => {
      if (this.child !== child) return;
      this.child = undefined; this.ready = undefined;
      for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new Error("Codex connection ended; do not retry uncertain actions.")); }
      this.pending.clear();
      for (const fn of this.listeners) fn({ method: "bridge/disconnected" });
    };
    child.once("error", failed); child.once("close", failed);
    this.ready = this.rawRequest("initialize", {
      clientInfo: { name: "facetime_ai_agent_codex", title: "FaceTime Codex", version: "2.0.0" },
      capabilities: { experimentalApi: true },
    }).then(() => { this.send({ method: "initialized" }); });
    return this.ready;
  }
  private send(message: unknown) { this.child?.stdin.write(JSON.stringify(message) + "\n"); }
  private rawRequest(method: string, params: any): Promise<any> {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Codex ${method} timed out. An action may have started; inspect status before retrying.`));
      }, 45_000);
      this.pending.set(id, { resolve, reject, timer });
      this.send({ id, method, params });
    });
  }
}

export const codexRpc = new CodexStdioRpc();
