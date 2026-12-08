import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { FaceTimeRealtimeController, type ControllerDependencies } from "../src/controller";
import { audioPacketKind as kind, type AudioPacket, type ControlReply } from "facetime-bridge/src/bridge.ts";

const state = (value: string, authorized: boolean): ControlReply => ({
  ok: true, state: value, authorized, action: "", errorCode: "", message: "fixture",
});

test("authorized ring starts voice and a subsequent idle state tears down both transports", async () => {
  const stream = new EventEmitter() as EventEmitter & { write: (p: AudioPacket) => void; end: () => void };
  const packets: AudioPacket[] = [];
  let ended = false;
  stream.write = packet => {
    packets.push(packet);
    if (packet.kind === kind.start) queueMicrotask(() => stream.emit("data", { kind: kind.event, event: "ready" }));
  };
  stream.end = () => { ended = true; };
  let probes = 0;
  let starts = 0;
  let stops = 0;
  let inputs = 0;
  const commands: string[] = [];
  const bridge = {
    health: async () => ({ ready: true, inputDevice: "fixture", outputDevice: "fixture" }),
    control: async (command: string) => {
      commands.push(command);
      if (command === "answer") return state("connected", true);
      return ++probes === 1 ? state("ringing", true) : state("idle", false);
    },
    audio: () => stream,
    close: () => {},
  } as unknown as NonNullable<ControllerDependencies["bridge"]>;
  const controller = new FaceTimeRealtimeController({
    bridge,
    sessionFactory: callbacks => ({
      start: async () => {
        starts++;
        stream.emit("data", { kind: kind.capture, pcm16: Buffer.from([255, 10]) });
        callbacks.onAudio(Buffer.from([255, 10]));
      },
      appendInput: () => { inputs++; },
      stop: async () => { stops++; },
    }),
    sleep: async () => { if (probes >= 2) await controller.shutdown(); },
  });
  await controller.run();
  expect(commands).toEqual(["probe", "answer", "probe"]);
  expect(starts).toBe(1);
  expect(stops).toBe(1);
  expect(inputs).toBe(1);
  expect(packets.map(p => p.kind)).toEqual([kind.start, kind.playback, kind.stop]);
  expect(ended).toBe(true);
});

test("unauthorized rings never answer or start voice", async () => {
  const commands: string[] = [];
  const bridge = {
    health: async () => ({ ready: true, inputDevice: "fixture", outputDevice: "fixture" }),
    control: async (command: string) => { commands.push(command); return state("ringing", false); },
    audio: () => { throw new Error("unauthorized audio started"); },
    close: () => {},
  } as unknown as NonNullable<ControllerDependencies["bridge"]>;
  const controller = new FaceTimeRealtimeController({
    bridge,
    sessionFactory: () => { throw new Error("unauthorized voice started"); },
    sleep: async () => { await controller.shutdown(); },
  });
  await controller.run();
  expect(commands).toEqual(["probe"]);
});
