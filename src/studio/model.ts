import { BAR, PPQ, Transport, active } from "../core/time";
import { type Stage, type Of, type Cue, type Asset, type Kind, lane, compile } from "../content/schema";
import { project, spawn } from "../content/project";
import { guardian } from "../content/carrier";
import { fresh, copy, uid, type Session } from "./io";
export function makeClip(asset: Asset, track: string, tick: number, s: Stage): Of<"clip"> {
  const duration = new Transport(s.tempo[0].bpm).ticks(asset.frames / asset.rate);
  return {
    kind: "clip",
    asset: asset.id,
    track,
    id: uid("c"),
    tick,
    length: Math.max(1, Math.min(Math.round(duration), s.durationTicks - tick)),
    gain: 1,
    loop: false,
    offset: 0,
    fadeIn: 0.006,
    fadeOut: 0.006,
  };
}
export function addTrack(s: Stage, name: string) {
  const t = {
    id: uid("t"),
    name: name.slice(0, 88) || "Audio",
    gain: 1,
    send: 0,
    bus: "Music" as const,
    variation: "base" as const,
  };
  s.tracks.push(t);
  return t.id;
}
export function sample(original: Stage, empty = false) {
  const s = project(empty ? "Untitled" : "Relay • 45 s");
  s.id = uid("local");
  s.assets = original.assets.filter((a) => a.kind !== "stem");
  if (!empty) {
    const clip = makeClip(s.assets.find((a) => a.id === "Workshop")!, addTrack(s, "Relay"), 0, s);
    clip.loop = true;
    clip.length = s.durationTicks;
    const b = spawn(4 * BAR, "Shard");
    b.path = "Wave";
    const c = spawn(10 * BAR, "Orbit");
    c.path = "Ring";
    s.events.push(clip, spawn(0), b, c, spawn(16 * BAR, "Echo"), {
      ...lane(s, "visual")[0],
      id: "colors",
      tick: 8 * BAR,
      color: "#cd78ff",
      scene: "Transmission",
    });
  }
  return fresh(s);
}
export function createCue(s: Stage, k: Exclude<Kind, "clip">, tick: number): Cue {
  const id = uid(k);
  switch (k) {
    case "spawn":
      return { ...spawn(tick), id };
    case "boss":
      return { ...guardian(tick, 1, s.durationTicks), id };
    case "section":
      return { kind: k, id, tick, name: "New section", gateHits: 0 };
    case "gameplay":
      return { kind: k, id, tick, action: "heal", amount: 1 };
    case "camera":
      return { ...active(lane(s, k), tick), tick, id };
    case "visual":
      return { ...active(lane(s, k), tick), tick, id };
    case "harmony":
      return { ...active(lane(s, k), tick), tick, id };
  }
}
export class History {
  past: Session[] = [];
  future: Session[] = [];
  constructor(public state: Session) {}
  change(fn: (s: Session) => void) {
    const draft = copy(this.state);
    fn(draft);
    draft.stage = compile(draft.stage);
    this.past.push(this.state);
    if (this.past.length > 40) this.past.shift();
    this.state = draft;
    this.future = [];
  }
  undo(redo = false) {
    const next = (redo ? this.future : this.past).pop();
    if (!next) return;
    if (redo) this.past.push(this.state);
    else this.future.push(this.state);
    this.state = next;
  }
}
export function warnings(s: Stage) {
  const issues: string[] = [];
  const clock = new Transport(s.tempo[0].bpm);
  for (const e of lane(s, "clip")) {
    const a = s.assets.find((a) => a.id === e.asset)!;
    if (a.bpm && a.bpm !== clock.bpm) issues.push(a.id + " BPM 不一致");
    if (!e.loop && clock.seconds(e.length) + e.offset > a.frames / a.rate + 0.001)
      issues.push(a.id + " 長さ不足");
    if (a.bpm && Math.abs((a.beats * 60) / a.bpm - (a.loopEnd - a.loopStart) / a.rate) > 0.003)
      issues.push(a.id + " 拍数と範囲が不一致");
  }
  if (!s.events.some((e) => e.kind === "clip")) issues.push("音声クリップ未配置");
  return issues;
}
export const snaps = [BAR, PPQ, PPQ / 4];
