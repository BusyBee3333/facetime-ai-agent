import { afterEach, expect, test } from "bun:test";
import { WebSocketServer } from "ws";

let server: WebSocketServer | null = null;

afterEach(async () => {
  for (const client of server?.clients ?? []) client.terminate();
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  server = null;
});

test("Realtime session uses GPT-Realtime-2.1 and moves 24 kHz PCM both ways", async () => {
  server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await new Promise<void>((resolve) => server!.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("missing test server address");
  process.env.AUTH_MODE = "platform-api-key";
  process.env.OPENAI_API_KEY = "test-only-key";
  process.env.REALTIME_WS_URL = `ws://127.0.0.1:${address.port}`;
  process.env.START_GREETING = "0";

  const received: Record<string, any>[] = [];
  let peer: import("ws").WebSocket | null = null;
  server.on("connection", (socket) => {
    peer = socket;
    socket.send(JSON.stringify({ type: "session.created" }));
    socket.on("message", (raw) => {
      const event = JSON.parse(raw.toString());
      received.push(event);
      if (event.type === "session.update") socket.send(JSON.stringify({ type: "session.updated" }));
    });
  });

  const { RealtimeSession } = await import(`../src/realtime?test=${Date.now()}`);
  const output: Buffer[] = [];
  let clears = 0;
  const tasks: string[] = [];
  const controls: unknown[] = [];
  let agentClosed = false;
  const session = new RealtimeSession({
    onAudio: (pcm: Buffer) => output.push(pcm),
    onClear: () => { clears += 1; },
    agent: {
      run: async (request: string) => { tasks.push(request); return { ok: true, text: "Tool result: 42" }; },
      control: async (value: unknown) => { controls.push(value); return { ok: true, text: "Saved Codex tasks" }; },
      close: () => { agentClosed = true; },
    },
  });
  await session.start();

  const update = received.find((event) => event.type === "session.update");
  if (!update) throw new Error("session.update was not received");
  expect(update.session.model).toBe("gpt-realtime-2.1");
  expect(update.session.audio.input.format.rate).toBe(24_000);
  expect(update.session.audio.output.format.rate).toBe(24_000);
  expect(update.session.tools[0].name).toBe("run_codex_task");
  expect(update.session.tools[1].name).toBe("codex_tasks");

  const toolResponse = { type: "response.done", response: { status: "completed", output: [
    { type: "function_call", name: "run_codex_task", call_id: "tool-1", arguments: JSON.stringify({ request: "Calculate 6 times 7" }) },
  ] } };
  peer!.send(JSON.stringify(toolResponse));
  peer!.send(JSON.stringify(toolResponse));
  await Bun.sleep(30);
  expect(tasks).toEqual(["Calculate 6 times 7"]);
  const toolOutputs = received.filter(event => event.item?.type === "function_call_output");
  expect(toolOutputs).toHaveLength(1);
  expect(toolOutputs[0].item.call_id).toBe("tool-1");
  expect(JSON.parse(toolOutputs[0].item.output).text).toBe("Tool result: 42");
  expect(received.some(event => event.type === "response.create")).toBe(true);

  peer!.send(JSON.stringify({ type: "response.done", response: { status: "completed", output: [
    { type: "function_call", name: "run_codex_task", call_id: "bad-1", arguments: '{"request":"x","shell":"do not execute"}' },
  ] } }));
  await Bun.sleep(20);
  expect(tasks).toHaveLength(1);
  expect(JSON.parse(received.find(event => event.item?.call_id === "bad-1")!.item.output).ok).toBe(false);
  peer!.send(JSON.stringify({ type: "response.done", response: { status: "cancelled", output: [
    { type: "function_call", name: "run_codex_task", call_id: "cancelled-1", arguments: '{"request":"do not run"}' },
  ] } }));
  await Bun.sleep(20);
  expect(tasks).toHaveLength(1);

  peer!.send(JSON.stringify({ type: "response.done", response: { status: "completed", output: [
    { type: "function_call", name: "codex_tasks", call_id: "list-1", arguments: '{"action":"list"}' },
  ] } }));
  await Bun.sleep(20);
  expect(controls).toEqual([{ action: "list" }]);

  session.appendInput(Buffer.from([1, 2, 3, 4]));
  await Bun.sleep(20);
  const append = received.find((event) => event.type === "input_audio_buffer.append");
  if (!append) throw new Error("input audio append was not received");
  expect(Buffer.from(append.audio, "base64"))
    .toEqual(Buffer.from([1, 2, 3, 4]));

  peer!.send(JSON.stringify({ type: "response.created" }));
  peer!.send(JSON.stringify({
    type: "response.output_audio.delta",
    item_id: "item-1",
    delta: Buffer.from([5, 6, 7, 8]).toString("base64"),
  }));
  await Bun.sleep(20);
  expect(output).toEqual([Buffer.from([5, 6, 7, 8])]);

  peer!.send(JSON.stringify({ type: "input_audio_buffer.speech_started" }));
  await Bun.sleep(20);
  expect(clears).toBe(1);
  expect(received.some((event) => event.type === "response.cancel")).toBe(true);
  await session.stop();
  expect(agentClosed).toBe(true);

  const noTools = new RealtimeSession({ onAudio: () => {}, onClear: () => {} });
  await noTools.start();
  expect(received.filter(event => event.type === "session.update").at(-1)!.session.tools).toEqual([]);
  await noTools.stop();
});
