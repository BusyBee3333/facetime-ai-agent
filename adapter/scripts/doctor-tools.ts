// Real Realtime -> function -> OpenAI Codex -> tools -> spoken-audio smoke test.
// No call, microphone capture, playback, external messages, or file writes.
export {};
process.env.START_GREETING = "1";
process.env.START_GREETING_TEXT = "Use run_codex_task to check the current UTC time with Codex. Once the tool returns, speak the result briefly. Do not do anything else.";
const { RealtimeSession } = await import("../src/realtime");
const { CodexAgent } = await import("../src/codex");
const { codexRpc } = await import("../src/codex-rpc");
let verifiedCommand = false;
let verifiedPlugin = false;
const checkPlugin = process.env.CODEX_DOCTOR_CHECK_PLUGIN === "1";
const unlisten = codexRpc.onMessage(m => {
  const item = m.params?.item;
  if (m.method !== "item/completed" || !item) return;
  if (item.type === "commandExecution" && item.exitCode === 0 && item.command?.includes("date")) verifiedCommand = true;
  if (item.type === "mcpToolCall" && item.server === "openaiDeveloperDocs" && item.status === "completed" && !item.error && !item.result?.isError) verifiedPlugin = true;
  if (["commandExecution", "mcpToolCall", "dynamicToolCall"].includes(item.type)) console.log(JSON.stringify({ evidence: item.type, tool: item.tool, status: item.status, exitCode: item.exitCode }));
});
const agent = new CodexAgent(undefined, { waitMs: 150_000, ephemeral: process.env.CODEX_DOCTOR_PERSIST !== "1", sandbox: "read-only" });
let toolCalls = 0;
let toolCompleted = false;
let outputAudioBytes = 0;
let error: Error | undefined;
const session = new RealtimeSession({
  onAudio: pcm => { if (toolCompleted) outputAudioBytes += pcm.length; },
  onClear: () => {},
  onFatal: value => { error = value; },
  agent: { run: async (_request, callId) => {
    toolCalls++;
    if (toolCalls !== 1) return { ok: false, text: "The single read-only test is complete; do not repeat it." };
    const result = await agent.run("Read-only FaceTime Codex integration test. Use your terminal tool to run /bin/date -u +%Y-%m-%dT%H:%M:%SZ. " + (checkPlugin ? "Also use the installed OpenAI Developer Docs plugin search_openai_docs with query 'Codex app server' and limit 1. Return the UTC timestamp and the official page URL. " : "Return the UTC timestamp. ") + "Do not write files, change settings, contact anyone, resume other work, or schedule tasks.", callId);
    let state: any;
    try { state = JSON.parse(result.text); } catch { error = new Error(result.text); return result; }
    toolCompleted = result.ok && state.status === "completed";
    console.log(JSON.stringify({ threadId: state.thread_id, status: state.status, result: state.result }));
    if (!toolCompleted) error = new Error("Codex tool test did not complete");
    return result;
  } },
});
try {
  await session.start();
  const deadline = Date.now() + 195_000;
  while (!error && outputAudioBytes === 0 && Date.now() < deadline) await Bun.sleep(100);
  if (error) throw error;
  if (!toolCompleted || outputAudioBytes === 0) throw new Error("Tool-to-speech test timed out");
  if (!verifiedCommand || (checkPlugin && !verifiedPlugin)) throw new Error("Codex did not provide the required successful tool execution events");
  console.log(JSON.stringify({ ok: true, toolCalls, toolCompleted, outputAudioBytes, verifiedCommand, pluginCheck: checkPlugin ? verifiedPlugin : "not_requested" }));
} finally { await session.stop(); agent.close(); unlisten(); }
process.exit(0);
