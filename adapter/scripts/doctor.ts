import { FaceTimeBridge, audioPacketKind as kind } from "facetime-bridge/src/bridge.ts";
import { RealtimeSession } from "../src/realtime";
import { config } from "../src/config";

// No call is placed, no audio is played to a speaker, and no caller audio is
// sent to OpenAI. Probe the virtual devices and provider independently.
const bridge = new FaceTimeBridge();
const report: Record<string, unknown> = { model: config.model };
let stream: ReturnType<FaceTimeBridge["audio"]> | undefined;
let session: RealtimeSession | undefined;
const deadline = setTimeout(() => {
  console.error(JSON.stringify({ ...report, error: "preflight timed out" }));
  stream?.cancel();
  bridge.close();
  process.exit(1);
}, 35_000);

try {
  report.health = await bridge.health();
  const state = await bridge.control("probe");
  report.control = state;
  if (state.errorCode || !state.ok) throw new Error(state.errorCode || "control probe failed");
  if (state.state !== "idle") throw new Error("Finish the active call before running doctor");
  stream = bridge.audio();
  const callId = crypto.randomUUID();
  let captures = 0;
  let captureBytes = 0;
  const audioReady = new Promise<void>((resolve, reject) => {
    stream!.on("data", packet => {
      if (packet.kind === kind.capture) { captures++; captureBytes += packet.pcm16.length; }
      if (packet.event === "ready") resolve();
    });
    stream!.on("error", reject);
  });
  const packet = (packetKind: number, sequence: number) => ({
    callId, kind: packetKind, sequence, sampleRate: 24_000, channels: 1,
    pcm16: Buffer.alloc(0), event: "",
  });
  stream.write(packet(kind.start, 1));
  await audioReady;
  const captureBytesPerSecond: number[] = [];
  let previousBytes = 0;
  for (let second = 0; second < 8; second++) {
    await Bun.sleep(1000);
    captureBytesPerSecond.push(captureBytes - previousBytes);
    previousBytes = captureBytes;
    // Silence exercises playback's route guard without producing audible sound.
    stream.write({ ...packet(kind.playback, second + 2), pcm16: Buffer.alloc(960) });
  }
  const audioEnded = new Promise<void>((resolve, reject) => {
    stream!.once("end", resolve);
    stream!.once("error", reject);
  });
  stream.write(packet(kind.stop, 10));
  stream.end();
  await audioEnded;
  report.audio = { captures, captureBytes, captureBytesPerSecond, cleanTeardown: true };
  if (captureBytesPerSecond.some(bytes => bytes < 24_000)) throw new Error("virtual capture stalled during sustained route check");

  let outputAudioBytes = 0;
  let providerError: string | undefined;
  session = new RealtimeSession({
    onAudio: pcm => { outputAudioBytes += pcm.length; },
    onClear: () => {},
    onFatal: error => { providerError = error.message; },
  });
  await session.start();
  for (let i = 0; i < 50 && outputAudioBytes === 0 && !providerError; i++) await Bun.sleep(100);
  await session.stop();
  report.realtime = { sessionReady: true, outputAudioBytes };
  if (providerError) throw new Error(providerError);
  if (config.startGreeting && outputAudioBytes === 0) throw new Error("provider returned no greeting audio");
  report.ok = true;
} catch (error) {
  report.ok = false;
  report.error = error instanceof Error ? error.message : String(error);
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  stream?.cancel();
  await session?.stop();
  bridge.close();
  console.log(JSON.stringify(report, null, 2));
}
