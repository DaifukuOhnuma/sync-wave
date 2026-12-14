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
  // Keys live in the stage so Studio playback, aiming and scenery share the
  // same flight. The final column is the lead along the rail in world units.
  for (const [b, x, y, yaw, pitch, roll, fov, lead = 0] of [
    // Clear horizon, skim the sounding plane, then climb through the wheel.
    [0, 0, 0, 0, 0, 0, 56],
    [3, 0, 0.4, 0, 0, 0, 60],
    [4, -1, -1, 0, 0, 0, 62],
    [5, -2, -3, 0, 0, 1, 64],
    [6.5, -4, -4, -6, 6, 10, 72, -5],
    [7.75, 0, 5, -8, 8, 18, 76, 2],
    [9, 6, 11, -4, 0, 8, 66, 6],
    [11, 11, 4, 3, -10, -10, 72, 4],
    [12, 11, -3, 3, -3, -12, 66],
    [14, 9, -2, 1, 4, -4, 57, -9],
    [15.5, 8, 1, 0, 3, 0, 51, -7],
    [16, 8, 3, 1, 0, -4, 71],
    // Bank down between the towers, breach the skyline and dive below it.
    [18, 8, -4, 1, -7, -11, 68, 8],
    [20, 6, -12, 7, 2, -17, 71, 4],
    [23, -2, -3, 8, 12, -21, 73, -4],
    [25, -10, 13, 8, 14, -13, 72, -8],
    [27, -17, 31, 0, 3, 3, 67, -12],
    [28, -16, 34, -2, -11, 12, 65, -11],
    [30, -9, 17, -7, -17, 22, 79, 4],
    [32, -8, -3, 2, -8, 6, 74, 9],
    [34, -13, -15, 4, 2, -7, 66, 6],
    [36, -6, -6, -5, 6, 8, 69],
    [40, 0, 4, -4, 3, -5, 57],
    // Expose the suspended double-hit ring before entering the braids.
    [48, 17, 13, 4, -3, 8, 66],
    [52, 10, 9, 6, -4, -5, 61],
    [55, 0, -3, 11, -7, -21, 72, 4],
    [58, -15, -4, 4, 8, -25, 79, 9],
    [60, -19, 5, -4, 7, -4, 69, 6],
    [64, -10, 9, -6, 4, 15, 60],
    [67, 0, 14, -7, -2, 23, 69, -4],
    [70, 11, 8, -4, -3, 5, 62, -8],
    [71.5, 13, 6, -1, 0, 0, 51, -6],
    [72, 14, 6, -2, 2, 0, 76],
    // Alternating rolls land in the gaps between the three-bar phrases.
    [75, 9, 8, 7, -5, -15, 68, 4],
    [78, -1, -5, 7, -3, -19, 67],
    [81, -10, -8, 3, 8, -4, 63, -4],
    [84, -14, 6, -4, 6, 21, 74, 3],
    [87, -3, 10, -9, -1, 27, 77, 9],
    [89, 6, 5, -5, -5, 5, 64, 5],
    [92, 11, -6, 5, 0, -14, 69],
    [96, 2, 0, 6, 4, -19, 72, 8],
    [100, -6, 5, -3, 0, 10, 63, 1],
    [103.5, -1, -3, 0, 0, 0, 50, -7],
    // Low-gravity orbit, almost still at its apex.
    [104, 0, -4, 0, 3, 0, 68],
    [108, -5, 3, 9, 6, -6, 58, 8],
    [112, -7, 11, 16, 6, -12, 62, 1],
    [114, -4, 16, 8, 0, -4, 61, -7],
    [118, 4, 17, -2, -4, 9, 60, -16],
    [122, 6, 4, 3, -4, 9, 58, -9],
    [126, 1, 5, 0, 0, 0, 53, -10],
    [128, 0, 2, 0, 0, 0, 73],
    // Cross the array's axis three times. Pull back into the final ascent.
    [132, 8, 5, 6, 0, 10, 66, 7],
    [136, -3, -1, -4, 2, -9, 61],
    [138, -8, -4, -6, 0, -13, 72, -3],
    [142, -1, 6, 3, -4, 2, 64, 1],
    [146, 8, 1, 5, 0, 14, 68, 7],
    [148, 5, 3, 1, 1, 5, 59, 4],
    [152, -5, 4, -5, 1, -10, 64],
    [156, 0, 0, 0, 0, 0, 56, -9],
    [159.5, 0, 3, 0, 2, 0, 51, -6],
    [160, 0, 5, 0, 0, 0, 79],
    [166, 9, 20, -6, 6, 13, 67, 10],
    [171, 12, 38, 5, 10, -6, 58, 5],
    [175, 4, 48, 3, 7, 0, 52, -7],
  ]) {
    s.events.push({
      kind: "camera",
      id: "cam" + String(b).replace(".", "_"),
      tick: b * BAR,
      x,
      y,
      z: -b * 22 - lead,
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
    [4, "Pulse", "Return", 8, 0.26, 0.5, "none"],
    [8, "Shard", "Crescent", 6, 0.08, 2, "none"],

    [16, "Pulse", "Relay", 8, 0, 0, "none"],
    [20, "Pulse", "Mirror", 8, 0, 0, "bolt"],
    [24, "Orbit", "Helix", 5, -0.1, 2, "bolt"],
    [28, "Echo", "Crescent", 7, -0.06, 1, "bolt"],
    [32, "Anomaly", "Fork", 3, -0.1, 2, "beam"],

    // Let the camera turn for two bars before the first two-hit ring.
    [42, "Prism", "Ring", 6, 0, 0, "bolt"],
    [46, "Shard", "Trail", 8, 0.25, 2, "bolt"],
    [50, "Orbit", "Relay", 8, -0.1, 1, "none"],
    [55, "Pulse", "Surge", 8, 0.11, 1, "bolt"],
    [60, "Shard", "Answer", 6, 0.25, 2, "bolt"],
    [64, "Anomaly", "Helix", 3, -0.1, 2, "beam"],

    // Three-bar groups, with one extra bar to breathe before the second half.
    [72, "Orbit", "Mixed", 8, -0.1, 0, "none"],
    [75, "Pulse", "Return", 8, 0.11, 1, "bolt"],
    [78, "Prism", "Ring", 6, 0, 0, "bolt"],
    [81, "Echo", "Cross", 7, 0.11, 1, "bolt"],
    [84, "Shard", "Wave", 8, 0.25, 0, "bolt"],
    [88, "Pulse", "Relay", 8, 0, 1, "bolt"],
    [91, "Anomaly", "Fork", 3, -0.1, 2, "beam"],
    [94, "Orbit", "Helix", 6, 0, 1, "bolt"],
    [97, "Shard", "Trail", 8, 0.25, 1, "bolt"],

    [108, "Echo", "Crescent", 5, 0.11, 4, "none"],
    [114, "Shard", "Trail", 8, 0.25, 3, "none"],
    [120, "Pulse", "Return", 8, 0, 2, "none"],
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
      spread: path === "Crescent" || path === "Relay" ? 0.58 : 0.66,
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
