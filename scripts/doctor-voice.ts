// Provider-only preflight: no FaceTime call, microphone, playback, or Codex task.
process.env.START_GREETING = "1";
const { config } = await import("../adapter/src/config");
const { RealtimeSession } = await import("../adapter/src/realtime");
let bytes = 0;
let failure: Error | undefined;
const session = new RealtimeSession({ onAudio: pcm => { bytes += pcm.length; }, onClear: () => {}, onFatal: error => { failure = error; } });
const timer = setTimeout(() => { console.error("Voice provider preflight timed out"); process.exit(1); }, 35_000);
try {
  await session.start();
  const end = Date.now() + 10_000;
  while (!bytes && !failure && Date.now() < end) await Bun.sleep(100);
  if (failure) throw failure;
  if (!bytes) throw new Error("Provider returned no greeting audio");
  console.log(JSON.stringify({ ok: true, authMode: config.authMode, model: config.model, outputAudioBytes: bytes, note: "Provider voice verified; incoming FaceTime reception still needs a live call." }, null, 2));
} finally { clearTimeout(timer); await session.stop(); }
export {};
