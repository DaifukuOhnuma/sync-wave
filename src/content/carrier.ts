import { BAR, PPQ } from "../core/time";
import { project, spawn } from "./project";
import { compile, scenes, type Stage, type Of, type Family } from "./schema";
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
  // One formation per phrase. The last four bars before each change belong
  // to the gate. Interval is between members, in sixteenths.
  type Wave = Of<"spawn">;
  const phrases: [number, Family, Wave["path"], number, number, number, Wave["attack"]][] = [
    // Bar, voice, flight, count, height, interval, attack
    [0, "Pulse", "Line", 8, 0, 0, "none"],
    [4, "Pulse", "Line", 8, 0.35, 0, "none"],
    [8, "Shard", "Wave", 6, -0.1, 1, "none"],

    [16, "Pulse", "Line", 8, 0, 0, "none"],
    [20, "Pulse", "Mirror", 8, 0, 0, "bolt"],
    [24, "Orbit", "Helix", 5, -0.1, 2, "bolt"],
    [28, "Echo", "Cross", 7, 0.11, 1, "bolt"],
    [32, "Anomaly", "Fork", 3, -0.1, 2, "beam"],

    // Let the camera turn for two bars before the first two-hit ring.
    [42, "Prism", "Ring", 6, 0, 0, "bolt"],
    [46, "Shard", "Trail", 8, 0.25, 2, "bolt"],
    [50, "Orbit", "Mixed", 8, -0.1, 1, "none"],
    [55, "Pulse", "Surge", 8, 0.11, 1, "bolt"],
    [60, "Shard", "Answer", 6, 0.25, 2, "bolt"],
    [64, "Anomaly", "Helix", 3, -0.1, 2, "beam"],

    // Three-bar groups, with one extra bar to breathe before the second half.
    [72, "Orbit", "Mixed", 8, -0.1, 0, "none"],
    [75, "Pulse", "Surge", 8, 0.11, 1, "bolt"],
    [78, "Prism", "Ring", 6, 0, 0, "bolt"],
    [81, "Echo", "Cross", 7, 0.11, 1, "bolt"],
    [84, "Shard", "Wave", 8, 0.25, 0, "bolt"],
    [88, "Pulse", "Mirror", 8, 0, 0, "bolt"],
    [91, "Anomaly", "Fork", 3, -0.1, 2, "beam"],
    [94, "Orbit", "Helix", 6, 0, 1, "bolt"],
    [97, "Shard", "Trail", 8, 0.25, 1, "bolt"],

    [108, "Echo", "Cross", 7, 0.11, 3, "none"],
    [114, "Shard", "Trail", 8, 0.25, 3, "none"],
    [120, "Pulse", "Mirror", 8, 0, 0, "none"],
    [132, "Echo", "Escort", 6, 0.11, 1, "none"],
    [143, "Echo", "Escort", 6, 0.11, 1, "none"],
    [153, "Echo", "Escort", 6, 0.11, 1, "none"],
  ];
  for (const [bar, family, path, count, y, interval, attack] of phrases) {
    const duration = family === "Prism" || (bar >= 72 && bar < 104) || bar >= 128 ? 2.5 : 3;
    s.events.push({
      ...spawn(bar * BAR, family),
      path,
      count,
      y,
      attack,
      duration: BAR * duration,
      interval: (interval * PPQ) / 4,
      score: family === "Anomaly" ? 450 : family === "Prism" ? 230 : 120,
      hp: family === "Prism" ? 2 : 1,
    });
  }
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
