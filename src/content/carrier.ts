import { BAR, PPQ } from "../core/time";
import { project, spawn } from "./project";
import { compile, paths, scenes, type Stage, type Of, type Family } from "./schema";
import { withMusic } from "../audio/score";
const sections = [
  "Carrier Signal",
  "Establish Link",
  "Transmission",
  "Synchronize",
  "Null Point",
  "Guardian",
  "Resonance",
];
const bars = [0, 16, 40, 72, 104, 128, 160];
export function guardian(tick: number, phase: 1 | 2 | 3, deadline: number): Of<"boss"> {
  const i = phase - 1;
  return {
    kind: "boss",
    tick,
    id: "array" + phase,
    name: "PHASE ARRAY",
    phase,
    parts: [6, 4, 1][i],
    hp: [2, 4, 10][i],
    period: [8, 6, 5][i] * PPQ,
    open: [1, 0.72, 0.8][i],
    attack: i === 1 ? "beam" : "bolt",
    required: [6, 4, 1][i],
    deadline,
    music: i,
  };
}
export function carrier(session: Pick<Stage, "assets" | "tracks" | "events">) {
  const s = withMusic(project("CARRIER", 176), session);
  s.author = "Sync-wave";
  s.id = "carrier";
  s.events = s.events.filter((e) => e.kind === "harmony" || e.kind === "clip");
  for (const [i, b] of bars.entries()) {
    const tick = b * BAR;
    s.events.push(
      { kind: "section", id: "s" + i, tick, name: sections[i], gateHits: [0, 3, 3, 4, 4, 5, 0][i] },
      {
        kind: "visual",
        id: "v" + i,
        tick,
        scene: scenes[i],
        overlay: sections[i],
        color: ["#57e4ff", "#34fdcd", "#9486ff", "#ff8eb6", "#9ac4ff", "#ff8053", "#ffe5aa"][i],
        particles: [0.36, 0.52, 0.65, 1, 0.17, 0.82, 1][i],
        intensity: [0.76, 0.9, 1, 1.2, 0.63, 1.12, 1][i],
        pulse: [0.42, 0.74, 0.77, 0.92, 0.22, 0.84, 0.48][i],
      },
      {
        kind: "gameplay",
        id: "g" + i,
        tick,
        action: i === 0 ? "tutorial" : "checkpoint",
        amount: i === 0 ? 16 : 0,
      },
    );
    if (i)
      s.transitions.push({
        from: "s" + (i - 1),
        to: "s" + i,
        condition: i === 6 ? "victory" : "time",
        quantization: "bar",
        tail: 0.02,
        wait: 0,
      });
  }
  for (const [b, x, y, yaw, pitch, roll, fov] of [
    [0, 0, 0, 0, 0, 0, 56],
    [3, 0, 0.4, 0, 0, 0, 60],
    [5, -1, 4, -3, -4, 7, 69],
    [8, 3, 1, -5, 1, 5, 61],
    [11, 10, -1, 1, 2, -7, 63],
    [16, 8, 3, 1, 0, -4, 67],
    [20, 6, -4, 6, 4, -8, 66],
    [24, -5, 5, 7, -4, -12, 71],
    [28, -14, 19, 1, -7, 4, 68],
    [32, -16, 2, -2, -2, 7, 64],
    [36, -6, -6, -5, 6, 8, 69],
    [40, 0, 4, -4, 3, -5, 57],
    [48, 17, 13, 4, -3, 8, 66],
    [52, 10, 9, 6, -4, -5, 61],
    [58, -12, 1, 3, 1, -13, 68],
    [64, -10, 9, -6, 4, 1, 58],
    [68, 2, 13, -5, -4, 11, 69],
    [72, 14, 6, -2, 2, 0, 73],
    [78, 2, -5, 6, 2, -13, 66],
    [86, -9, 9, 4, 0, 14, 62],
    [96, 2, 0, -4, -1, -8, 68],
    [104, 0, -4, 0, 3, 0, 51],
    [116, 1, 13, -3, 3, 8, 54],
    [124, 0, 8, 1, -2, 0, 59],
    [128, 0, 2, 0, 0, 0, 72],
    [138, 5, 6, -2, 3, 4, 65],
    [148, -6, 3, 3, 0, -6, 60],
    [160, 0, 5, 0, 0, 0, 76],
    [175, 0, 18, 0, 6, 0, 54],
  ]) {
    s.events.push({
      kind: "camera",
      id: "cam" + b,
      tick: b * BAR,
      x,
      y,
      z: -b * 22,
      yaw,
      pitch,
      roll,
      fov,
      curve: "smooth",
    });
  }
  const sequence: Family[] = ["Pulse", "Shard", "Orbit", "Echo", "Prism", "Shard", "Anomaly", "Pulse"];
  const wave = (b: number, k: number, attack: Of<"spawn">["attack"]) => {
    const w = spawn(b * BAR, sequence[k % 8]);
    w.path = paths[k % 12];
    w.attack = attack;
    w.y = [0, 0.25, -0.1, 0.11][k % 4];
    w.count = [8, 6, 5, 7, 6, 8, 4][k % 7];
    w.duration = b < 16 ? BAR * 3 : b >= 72 ? BAR * 2 : BAR * 2.5;
    w.interval = [0, 0, 240, 120][k % 4];
    w.score = w.family === "Anomaly" ? 450 : w.family === "Prism" ? 230 : 120;
    if (w.family === "Prism" && b >= 40) w.hp = 2;
    if (w.family === "Anomaly") {
      w.count = 3;
      w.attack = "beam";
    }
    s.events.push(w);
  };
  for (const [i, b] of [0, 4, 8, 12, 16, 19, 22, 25, 28, 31, 34, 37].entries())
    wave(b, [0, 1, 2, 4, 0, 8, 3, 5, 7, 10, 6, 9][i], b < 19 ? "none" : "bolt");
  // Answering rows leave space to split the next phrase or reverse it.
  // These have no incoming attacks. The first answer repeats the eight-key layout.
  const reply = (bar: number, count: number, y: number, family: Family = "Pulse") => {
    const w = spawn(bar * BAR, family);
    w.attack = "none";
    w.count = count;
    w.y = y;
    w.score = 80;
    w.duration = bar < 16 ? 2.375 * BAR : 1.5 * BAR;
    s.events.push(w);
  };
  reply(2, 8, 0.35);
  reply(6, 5, -0.35, "Prism");
  reply(10, 6, 0.35, "Echo");
  reply(14, 8, -0.31);
  for (let b = 17.5; b < 39; b += 3)
    reply(b, 4, b % 6 > 3 ? -0.43 : 0.44, b % 6 > 3 ? "Pulse" : "Prism");
  for (const b of [43, 49, 59, 65, 73, 79, 81, 89, 95, 97, 105, 111, 117, 125, 133, 145, 151, 157]) {
    reply(b, b >= 104 && b < 128 ? 3 : 4, b % 4 === 1 ? -0.43 : 0.43, b % 4 === 1 ? "Prism" : "Pulse");
  }
  for (let b = 40; b < 104; b += 2) {
    if ([54, 70, 86, 102].includes(b)) continue;
    const i = (b - 40) / 2;
    wave(b, i + 3 + (i >= 16 ? 8 : 0), i % 3 ? "bolt" : "none");
    if (b >= 72 && b % 8 === 4) wave(b + 1, i + 5, "none");
  }
  for (const [b, i] of [
    [108, 3],
    [114, 5],
    [120, 8],
    [123, 10],
    [130, 11],
    [136, 11],
    [142, 11],
    [149, 11],
    [154, 11],
  ])
    wave(b, i, "none");
  for (const b of [32, 48, 64, 80, 96, 108, 126, 138, 149])
    s.events.push({
      kind: "gameplay",
      id: "heal" + b,
      tick: b * BAR,
      action: "heal",
      amount: b === 126 ? 3 : 1,
    });
  s.events.push({ kind: "gameplay", id: "od", tick: 72 * BAR, action: "charge", amount: 100 });
  for (const phase of [1, 2, 3] as const)
    s.events.push(guardian([128, 138, 148][phase - 1] * BAR, phase, 160 * BAR));
  return compile(s);
}
