import { lstatSync } from "node:fs";
import { createConnection } from "node:net";

// Native startup removes a stale socket. Never let it unlink a live receiver's socket.
export async function assertSocketAvailable(path: string): Promise<void> {
  try {
    const stat = lstatSync(path);
    if (!stat.isSocket() || stat.uid !== process.getuid!()) throw new Error("Bridge socket path is not a socket owned by this user; inspect it before startup.");
  } catch (error: any) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  await new Promise<void>((resolve, reject) => {
    const socket = createConnection(path);
    const finish = (error?: Error) => { socket.destroy(); error ? reject(error) : resolve(); };
    socket.setTimeout(1500, () => finish(new Error("Cannot establish whether the existing bridge socket is idle; inspect the owning receiver.")));
    socket.once("connect", () => finish(new Error("A receiver already owns this bridge socket. Stop that receiver before starting another; see docs/upgrading.md.")));
    socket.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ECONNREFUSED" || error.code === "ENOENT") finish();
      else finish(new Error(`Cannot inspect bridge socket: ${error.code ?? "unknown error"}`));
    });
  });
}
