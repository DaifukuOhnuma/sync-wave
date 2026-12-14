import { z } from "zod";
import { BAR, PPQ, sorted } from "../core/time";
const id = z
  .string()
  .regex(/^[a-zA-Z0-9][\w-]{0,63}$/)
  .refine((x) => !["constructor", "prototype", "toString"].includes(x));
const name = z.string().trim().min(1).max(90);
const n = (lo = 0, hi = 1) => z.number().min(lo).max(hi);
const int = (lo = 0, hi = BAR * 512) => n(lo, hi).int();
const gain = n(0, 2);
const bpm = n(50, 220);
const stamp = { id, tick: int() };
const xyz = { x: n(-500, 500), y: n(-500, 500), z: n(-10000, 10000) };
export const families = ["Pulse", "Shard", "Orbit", "Prism", "Echo", "Anomaly", "Guardian"] as const;
export const paths = [
  "Line",
  "Wave",
  "Helix",
  "Cross",
  "Ring",
  "Trail",
  "Fork",
  "Surge",
  "Mirror",
  "Answer",
  "Mixed",
  "Escort",
  "Return",
  "Crescent",
  "Relay",
] as const;
export const scenes = [
  "Signal",
  "Link",
  "Transmission",
  "Sync",
  "Null",
  "Guardian",
  "Resonance",
] as const;
export const buses = ["Music", "Interactive", "SFX", "UI", "Master"] as const;
const family = z.enum(families);
const attack = z.enum(["none", "bolt", "beam"]);
const asset = z.strictObject({
  id,
  path: z.string().regex(/^audio\/[a-zA-Z0-9_-]{1,90}\.(wav|ogg)$/),
  kind: z.enum(["stem", "loop", "note", "hit", "ui"]),
  bpm: bpm.nullable(),
  beats: n(0, 4096),
  meter: z.literal("4/4"),
  key: name.nullable(),
  root: int(0, 127).nullable(),
  gain,
  rate: z.union([z.literal(48000), z.literal(44100)]),
  frames: int(1, 48000 * 360),
  loopStart: int(0, 48000 * 360),
  loopEnd: int(1, 48000 * 360),
  tail: int(0, 480000),
  channels: int(1, 2),
  author: name,
  license: name,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  peaks: z.array(n()).max(2048),
});
const event = z.discriminatedUnion("kind", [
  z.strictObject({
    ...stamp,
    kind: z.literal("clip"),
    asset: id,
    track: id,
    length: int(1),
    offset: n(0, 360),
    gain,
    loop: z.boolean(),
    fadeIn: n(0, 60),
    fadeOut: n(0, 60),
  }),
  z.strictObject({ ...stamp, kind: z.literal("section"), name, gateHits: int(0, 8).default(0) }),
  z.strictObject({
    ...stamp,
    kind: z.literal("harmony"),
    name,
    bass: int(12, 72),
    notes: z.array(int(24, 96)).min(1).max(12),
    density: int(1, 8),
  }),
  z.strictObject({
    ...stamp,
    kind: z.literal("spawn"),
    family,
    path: z.enum(paths),
    count: int(1, 16),
    interval: int(0, BAR),
    duration: int(PPQ, BAR * 12),
    x: n(-1, 1),
    y: n(-1, 1),
    z: n(5, 200),
    spread: n(0, 1),
    attack,
    role: family,
    hp: int(1, 50),
    score: int(1, 10000),
    target: z.boolean(),
  }),
  z.strictObject({
    ...stamp,
    ...xyz,
    kind: z.literal("camera"),
    yaw: n(-90, 90),
    pitch: n(-70, 70),
    roll: n(-40, 40),
    fov: n(38, 90),
    curve: z.enum(["smooth", "linear"]),
  }),
  z.strictObject({
    ...stamp,
    kind: z.literal("visual"),
    scene: z.enum(scenes),
    color: z.string().regex(/^#[\da-fA-F]{6}$/),
    intensity: n(0, 2),
    particles: n(),
    pulse: n(),
    overlay: z.string().max(50),
  }),
  z.strictObject({
    ...stamp,
    kind: z.literal("boss"),
    name,
    phase: int(1, 3),
    parts: int(1, 12),
    hp: int(1, 100),
    period: int(PPQ, 8 * BAR),
    open: n(0.2, 1),
    attack,
    required: int(1, 12),
    deadline: int(1),
    music: int(0, 2),
  }),
  z.strictObject({
    ...stamp,
    kind: z.literal("gameplay"),
    action: z.enum(["heal", "charge", "checkpoint", "tutorial"]),
    amount: int(0, 100),
  }),
]);
const schema = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  name,
  author: name,
  seed: int(0, 4294967295),
  durationTicks: int(BAR),
  difficulty: n(0.25, 3),
  ppq: z.literal(PPQ),
  tempo: z.tuple([z.strictObject({ tick: z.literal(0), bpm, meter: z.literal("4/4") })]),
  assets: z.array(asset).max(480),
  tracks: z
    .array(
      z.strictObject({
        id,
        name,
        gain,
        send: n(),
        bus: z.literal("Music"),
        variation: z.enum(["base", "extra", "peak", "boss", "guide"]),
      }),
    )
    .max(32),
  transitions: z
    .array(
      z.strictObject({
        from: id,
        to: id,
        condition: z.enum(["time", "victory"]),
        quantization: z.literal("bar"),
        tail: n(0, 8),
        wait: int(0, 8),
      }),
    )
    .max(128),
  rules: z.strictObject({
    lives: int(1, 9),
    forms: z.tuple([n(1, 90), n(2, 100)]),
    invincible: n(0.1, 5),
    combo: n(0, 1),
    drive: n(1, 10),
  }),
  events: z.array(event).min(1).max(5000),
});
export type Stage = z.infer<typeof schema>;
export type Asset = Stage["assets"][number];
export type Cue = Stage["events"][number];
export type Kind = Cue["kind"];
export type Of<K extends Kind> = Extract<Cue, { kind: K }>;
export type Family = (typeof families)[number];
export const lane = <K extends Kind>(s: Stage, k: K) =>
  sorted(s.events.filter((e) => e.kind === k) as Of<K>[]);
export function compile(raw: unknown): Stage {
  if (raw && typeof raw === "object" && "schemaVersion" in raw && raw.schemaVersion === 0) {
    const { schemaVersion, ...rest } = raw;
    raw = { ...rest, schemaVersion: Number(schemaVersion) + 1, ppq: PPQ };
  }
  const r = schema.safeParse(raw);
  if (!r.success)
    throw new Error(
      r.error.issues
        .slice(0, 3)
        .map((e) => e.path.join(".") + " " + e.message)
        .join("\n"),
    );
  const s = r.data;
  const unique = (a: { id: string }[], label: string) => {
    if (new Set(a.map((x) => x.id)).size !== a.length) throw Error(label + " ID重複");
  };
  unique(s.events, "events");
  unique(s.assets, "assets");
  unique(s.tracks, "tracks");
  if (s.durationTicks % BAR || s.rules.forms[0] >= s.rules.forms[1])
    throw Error("durationTicks / forms 範囲外");
  for (const t of s.tracks) if (buses.some((b) => b === t.id)) throw Error(t.id + " 予約済み");
  for (const a of s.assets)
    if (a.loopStart >= a.loopEnd || a.loopEnd > a.frames || a.frames > 360 * a.rate)
      throw Error(a.id + " 音源範囲外");
  if (new Set(s.assets.map((a) => a.path)).size !== s.assets.length) throw Error("assets.path 重複");
  for (const k of ["section", "harmony", "camera", "visual"] as const) {
    const group = lane(s, k);
    if (group[0]?.tick !== 0) throw Error(k + " は先頭イベントが必要です");
    if (group.some((e, i) => i > 0 && e.tick === group[i - 1].tick)) throw Error(k + " 時刻重複");
  }
  const sections = lane(s, "section");
  for (const [i, section] of sections.entries()) {
    if (!section.gateHits) continue;
    if (!i || section.tick % BAR || section.tick - sections[i - 1].tick < 4 * BAR)
      throw Error(section.id + " ゲートには小節頭と直前4小節が必要です");
    if (lane(s, "boss").some((b) => b.tick < section.tick && b.deadline > section.tick - 4 * BAR))
      throw Error(section.id + " ゲートはボス戦中に置けません");
  }
  for (const t of s.transitions)
    for (const k of [t.from, t.to])
      if (!lane(s, "section").some((e) => e.id === k)) throw Error(k + " 遷移先がありません");
  for (const [i, e] of s.events.entries()) {
    const fail = (m: string) => {
      throw Error("events." + i + " " + e.id + " " + m);
    };
    if (e.tick >= s.durationTicks) fail("範囲外");
    if (
      e.kind === "boss" &&
      (e.deadline > s.durationTicks || e.deadline <= e.tick || e.required > e.parts)
    )
      fail("phase 条件");
    if (e.kind === "clip") {
      const a = s.assets.find((a) => a.id === e.asset);
      if (!a || !s.tracks.some((t) => t.id === e.track)) fail("参照なし");
      if (e.tick + e.length > s.durationTicks || e.offset >= a!.frames / a!.rate) fail("clip 範囲外");
    }
  }
  const traffic: [number, number][] = [];
  const loads: [number, number][] = [];
  const lead = Math.ceil((6 * s.tempo[0].bpm * PPQ) / 60);
  const sources = new Map(s.assets.map((a) => [a.id, a]));
  for (const a of s.assets) {
    if (a.path.endsWith(".ogg") && (a.frames > 960000 || a.rate !== 48000))
      throw Error(a.id + " Ogg 範囲外");
    if (["note", "hit", "ui"].includes(a.kind) && a.frames > 10 * a.rate)
      throw Error(a.id + " one-shot 最大10秒");
  }
  for (const e of s.events) {
    if (e.kind === "spawn") {
      traffic.push([e.tick, e.count], [e.tick + e.duration + e.interval * (e.count - 1), -e.count]);
    } else if (e.kind === "clip") {
      const a = sources.get(e.asset)!;
      const size = 4 * a.frames * a.channels;
      loads.push([e.tick - lead, size], [e.tick + e.length + PPQ, -size]);
    }
  }
  for (const [points, limit] of [
    [traffic, 128],
    [loads, 256 * 1024 * 1024],
  ] as const) {
    let amount = 0;
    for (const [tick, d] of points.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      amount += d;
      if (amount > limit)
        throw Error("tick " + Math.max(0, tick) + " 同時配置上限を超えました。素材を分割してください");
    }
  }
  s.events = sorted(s.events);
  return s;
}
