#!/usr/bin/env bun
import { FaceTimeRealtimeController } from "./controller";

const controller = new FaceTimeRealtimeController();
let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.error(new Date().toISOString(), "[main] shutdown", signal);
  await controller.shutdown();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

controller.run().catch(async (error) => {
  console.error(new Date().toISOString(), "[main] fatal:", error instanceof Error ? error.message : error);
  await controller.shutdown();
  process.exit(1);
});
