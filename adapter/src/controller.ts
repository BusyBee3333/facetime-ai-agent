import {
  FaceTimeBridge,
  audioFormat,
  audioPacketKind,
  type AudioPacket,
  type ControlReply,
} from "facetime-bridge/src/bridge.ts";
import { config } from "./config";
import { RealtimeSession } from "./realtime";
import { CodexAgent } from "./codex";

type BridgeLike = Pick<FaceTimeBridge, "health" | "control" | "audio" | "close">;
type SessionLike = Pick<RealtimeSession, "start" | "appendInput" | "stop">;

export type ControllerDependencies = {
  bridge?: BridgeLike;
  sessionFactory?: (callbacks: {
    onAudio: (pcm16: Buffer) => void;
    onClear: () => void;
    onFatal: (error: Error) => void;
  }) => SessionLike;
  sleep?: (milliseconds: number) => Promise<void>;
};

export class FaceTimeRealtimeController {
  private readonly bridge: BridgeLike;
  private readonly sessionFactory: NonNullable<ControllerDependencies["sessionFactory"]>;
  private readonly sleep: NonNullable<ControllerDependencies["sleep"]>;
  private stopped = false;
  private audio: ReturnType<FaceTimeBridge["audio"]> | null = null;
  private session: SessionLike | null = null;
  private callId = "";
  private sequence = 0;
  private callFailure: Error | null = null;
  private lastState = "";
  private capturedBytes = 0;
  private nonSilentCapturePackets = 0;
  private playbackBytes = 0;

  constructor(dependencies: ControllerDependencies = {}) {
    this.bridge = dependencies.bridge ?? new FaceTimeBridge();
    this.sessionFactory = dependencies.sessionFactory ?? ((callbacks) => new RealtimeSession({ ...callbacks, ...(config.codexEnabled ? { agent: new CodexAgent() } : {}) }));
    this.sleep = dependencies.sleep ?? Bun.sleep;
  }

  async run(): Promise<void> {
    const health = await this.bridge.health();
    if (!health.ready) throw new Error("facetime-bridge daemon is not ready");
    console.error(new Date().toISOString(), "[controller] ready", health.inputDevice, health.outputDevice);

    while (!this.stopped) {
      const state = await this.bridge.control("probe");
      const stateKey = `${state.state}:${state.authorized}:${state.errorCode}`;
      if (stateKey !== this.lastState) {
        console.error(new Date().toISOString(), "[controller] state", stateKey);
        this.lastState = stateKey;
      }
      await this.handleState(state);
      if (this.callFailure) {
        const failure = this.callFailure;
        this.callFailure = null;
        await this.stopCall();
        console.error(new Date().toISOString(), "[controller] call transport stopped:", failure.message);
      }
      await this.sleep(config.pollMs);
    }
  }

  async shutdown(): Promise<void> {
    this.stopped = true;
    await this.stopCall();
    this.bridge.close();
  }

  private async handleState(state: ControlReply): Promise<void> {
    if (state.errorCode) throw new Error(`${state.errorCode}: ${state.message}`);
    if (state.state === "ringing" && state.authorized && !this.session) {
      const answer = await this.bridge.control("answer");
      console.error(new Date().toISOString(), "[controller] answer", answer.ok, answer.state, answer.errorCode);
      if (!answer.ok) return;
      if (answer.state === "connected") await this.startCall();
      return;
    }
    if (state.state === "connected" && state.authorized && !this.session) {
      await this.startCall();
      return;
    }
    if (this.session && new Set(["ended", "idle"]).has(state.state)) {
      await this.stopCall();
    }
  }

  private async startCall(): Promise<void> {
    if (this.session || this.audio) return;
    this.callId = crypto.randomUUID();
    this.sequence = 0;
    this.capturedBytes = 0;
    this.nonSilentCapturePackets = 0;
    this.playbackBytes = 0;
    const audio = this.bridge.audio();
    this.audio = audio;

    const ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("facetime-bridge audio start timed out")), 10_000);
      audio.on("data", (packet: AudioPacket) => {
        if (packet.kind === audioPacketKind.event && packet.event === "ready") {
          clearTimeout(timer);
          resolve();
        }
      });
      audio.once("error", (error: Error) => {
        clearTimeout(timer);
        reject(error);
      });
    });

    this.write(audioPacketKind.start, Buffer.alloc(0));
    await ready;
    const session = this.sessionFactory({
      onAudio: (pcm16) => {
        if (this.playbackBytes === 0) console.error(new Date().toISOString(), "[controller] first GPT audio received");
        this.playbackBytes += pcm16.length;
        this.write(audioPacketKind.playback, pcm16);
      },
      onClear: () => this.write(audioPacketKind.clear, Buffer.alloc(0)),
      onFatal: (error) => { this.callFailure = error; },
    });
    this.session = session;
    audio.on("data", (packet: AudioPacket) => {
      if (packet.kind === audioPacketKind.capture) {
        this.capturedBytes += packet.pcm16.length;
        let audible = false;
        for (let i = 0; i + 1 < packet.pcm16.length; i += 2) {
          if (Math.abs(packet.pcm16.readInt16LE(i)) > 100) { audible = true; break; }
        }
        if (audible && this.nonSilentCapturePackets++ === 0) {
          console.error(new Date().toISOString(), "[controller] first non-silent caller audio received");
        }
        session.appendInput(packet.pcm16);
      }
    });
    audio.on("error", (error: Error) => { this.callFailure = error; });
    await session.start();
    console.error(new Date().toISOString(), "[controller] GPT Realtime connected for FaceTime call");
  }

  private write(kind: number, pcm16: Buffer): void {
    if (!this.audio || !this.callId) return;
    this.sequence += 1;
    this.audio.write({
      callId: this.callId,
      kind,
      pcm16,
      sampleRate: audioFormat.sampleRate,
      channels: audioFormat.channels,
      sequence: this.sequence,
      event: "",
    });
  }

  private async stopCall(): Promise<void> {
    const session = this.session;
    const audio = this.audio;
    this.session = null;
    this.audio = null;
    if (session) await session.stop();
    if (audio) {
      console.error(new Date().toISOString(), "[controller] audio totals", JSON.stringify({
        capturedBytes: this.capturedBytes, nonSilentCapturePackets: this.nonSilentCapturePackets,
        playbackBytes: this.playbackBytes,
      }));
      try {
        this.sequence += 1;
        audio.write({
          callId: this.callId,
          kind: audioPacketKind.stop,
          pcm16: Buffer.alloc(0),
          sampleRate: audioFormat.sampleRate,
          channels: audioFormat.channels,
          sequence: this.sequence,
          event: "",
        });
        audio.end();
      } catch {}
    }
    this.callId = "";
    this.sequence = 0;
  }
}
