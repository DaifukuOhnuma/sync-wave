import { BAR, position, Transport } from "../core/time";
import {
  lane,
  scenes,
  families,
  paths,
  buses,
  type Asset,
  type Cue,
  type Kind,
  type Stage,
} from "../content/schema";
import { esc } from "../ui/prefs";
import { mark } from "../ui/title";
import type { Session } from "./io";
export const btn = (act: string, label: string, cls = "") =>
  `<button type="button" data-act="${esc(act)}" class="${cls}">${label}</button>`;
export const kinds: Kind[] = ["section", "harmony", "spawn", "camera", "visual", "boss", "gameplay"];
const captions: Record<Kind, string> = {
  clip: "Stem",
  section: "Sections",
  harmony: "Harmony",
  spawn: "Enemies",
  camera: "Camera",
  visual: "Visual FX",
  boss: "Boss",
  gameplay: "Gameplay",
};
export const labelWidth = 128;
export function shell() {
  return `<div class="topstrip">${btn("home", mark + " Sync-wave <em>Studio</em>", "wordmark")}<span id="dirty"></span>
 ${btn("new", "New")}${btn("area", "Copy AREA 01")}${btn("sample", "Relay 45s")}<i></i>${btn("undo", "↶ Undo")}${btn("redo", "↷ Redo")}${btn("save", "Save")}${btn("load", "Load")}${btn("import", "Import")}${btn("export", "Export ↗", "accent")}<input hidden id="package" type="file" accept=".syncstage,.zip"></div>
 <div class="transport">${btn("play", "▶ Play", "accent")}${btn("pause", "Ⅱ Pause")}${btn("stop", "■ Stop")}
 <output id="bbt">1:1:0</output>
 <label>Bar <input id="seek" type="number" min="1" value="1"></label><label>BPM <input id="bpm" type="number" min="50" max="220" step=".1"></label>
 <label><input id="looping" type="checkbox">Loop</label><input aria-label="Loop in" id="from" type="number" min="1" value="1"> — <input aria-label="Loop out" id="until" type="number" min="2" value="9">
 <i></i>${btn("mix", "Mixer")}${btn("test", "▶ Playtest", "accent")}</div>
 <div class="workspace">
 <div id="library" class="panel"></div>
 <div class="viewport"><div id="monitor"></div><div id="meters" hidden></div></div>
 <div id="inspector" class="panel"></div>
 </div>
 <div class="editbar"><b>Timeline</b><span id="summary"></span><i></i>${btn("duplicate", "Duplicate")}${btn("remove", "Delete")}<label>Snap <select id="snap"><option>Bar</option><option>Beat</option><option>1/16</option></select></label><label>Zoom <input type="range" id="zoom" min="24" max="320" value="76"></label></div>
 <div id="timeline"></div>
 <div id="status"></div>`;
}
export function wave(a: Asset, cls = "") {
  const coords = a.peaks.map((p, i) => [(100 * i) / a.peaks.length, 48 * Math.sqrt(p)] as const);
  const upper = coords.map(([x, y]) => x + "," + (50 - y));
  const lower = coords.reverse().map(([x, y]) => x + "," + (50 + y));
  return `<svg class="wave ${cls}" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon fill="currentColor" points="${upper.join(" ")} ${lower.join(" ")}"/></svg>`;
}
export function library(s: Stage, sel: string) {
  const cat = (k: string, list: readonly string[]) =>
    `<details><summary>${k}</summary>${list.map((x) => btn("add:" + k + ":" + x, "+ " + x, "drag")).join("")}</details>`;
  return `<h3>Library　<span>${s.assets.length}</span></h3>
 ${btn("wav", "＋ Import WAV", "wide accent")}<input type="file" id="wav" multiple accept=".wav,audio/wav" hidden>
 <details open><summary>Stage cues</summary><div class="tags">${kinds.map((k) => btn("add:" + k, "+ " + captions[k], "drag")).join("")}</div></details>
 ${cat("Enemy", families.slice(0, 6))}${cat("Formation", paths)}${cat("Scene", scenes)}${cat("Rail", ["Bank", "Climb", "Glide"])}
 <h3>Sound bank</h3>
 ${[...s.assets]
   .sort((a, b) => Number(a.kind === "stem") - Number(b.kind === "stem"))
   .map(
     (a) =>
       `<div class="asset ${sel === a.id ? "selected" : ""}">${btn("listen:" + a.id, "▷")}${btn("asset:" + a.id, esc(s.tracks.find((t) => t.id === lane(s, "clip").find((x) => x.asset === a.id)?.track && a.id.startsWith("wav"))?.name ?? a.id), "drag")}${btn("place:" + a.id, "＋")}</div>`,
   )
   .join("")}`;
}
const opts = (values: readonly string[], val: unknown) =>
  values
    .map((x) => `<option value="${esc(x)}" ${x === val ? "selected" : ""}>${esc(x)}</option>`)
    .join("");
export function inspector(s: Stage, sel: string, assetMode: boolean) {
  const a = s.assets.find((x) => x.id === sel);
  const item = assetMode ? a : s.events.find((e) => e.id === sel);
  const track =
    !assetMode && item?.kind === "clip" ? s.tracks.find((t) => t.id === item.track) : undefined;
  const choices: Record<string, readonly string[]> = {
    family: families,
    role: families,
    path: paths,
    scene: scenes,
    curve: ["linear", "smooth"],
    attack: ["none", "bolt", "beam"],
    action: ["heal", "charge", "checkpoint", "tutorial"],
    asset: s.assets.map((a) => a.id),
    track: s.tracks.map((t) => t.id),
    variation: ["base", "extra", "peak", "boss", "guide"],
  };
  const fields = (obj: object, scope: string) =>
    Object.entries(obj)
      .filter(
        ([k]) =>
          !["kind", "sha256", "peaks", "channels", "rate", "frames", "meter", "bus", "tail"].includes(
            k,
          ) && !(scope === "asset" && k === "path"),
      )
      .map(([k, v]) => {
        const attr = `data-scope="${scope}" data-prop="${k}" aria-label="${scope} ${k}"`;
        const human: Record<string, string> = {
          tick: "Tick",
          length: "Length (ticks)",
          offset: "Offset (s)",
          fadeIn: "Fade in (s)",
          fadeOut: "Fade out (s)",
          loopStart: "Loop in (smp)",
          loopEnd: "Loop out (smp)",
          notes: "MIDI notes",
          deadline: "End tick",
          gateHits: "Gate hits (0–8)",
        };
        const type =
          k === "color"
            ? "color"
            : typeof v === "boolean"
              ? "checkbox"
              : typeof v === "number" || ["root", "bpm"].includes(k)
                ? "number"
                : "text";
        const input = choices[k]
          ? `<select ${attr}>${opts(choices[k], v)}</select>`
          : `<input ${attr} type="${type}" ${v === true ? "checked" : ""} step="any" value="${esc(v ?? "")}">`;
        return `<label><span>${human[k] ?? k}</span>${input}</label>`;
      })
      .join("");
  const heading = item
    ? `<h3>${item.kind}　<span>${"tick" in item ? position(item.tick) : item.id}</span></h3>`
    : "";
  return `<h3>Inspector</h3>
 ${fields({ name: s.name, bars: s.durationTicks / BAR, seed: s.seed, difficulty: s.difficulty }, "project")}
 <details><summary>Gameplay rules</summary>${fields(s.rules, "rules")}</details>${heading}
 ${assetMode && a ? wave(a, "large") + `<p>${a.rate} Hz · ${a.channels} ch · ${a.frames} smp</p>` + btn("listen:" + a.id, "▷ Listen") + btn("place:" + a.id, "＋ Place") + btn("replace:" + a.id, "Replace WAV") : ""}
 ${item ? fields(item, assetMode ? "asset" : "cue") : "<p>クリップかイベントを選択</p>"}
 ${track ? "<h3>Track</h3>" + fields(track, "track") + btn("asset:" + (item as Cue & { asset: string }).asset, "Edit audio asset") : ""}`;
}
function desc(e: Cue) {
  switch (e.kind) {
    case "section":
      return e.gateHits ? "◇ ×" + e.gateHits + "  " + e.name : e.name;
    case "spawn":
      return e.family + " ×" + e.count + " / " + e.path;
    case "visual":
      return e.scene;
    case "clip":
      return e.asset;
    case "camera":
      return "◆ " + e.fov + "°";
    case "gameplay":
      return e.action;
    default:
      return e.name;
  }
}
export function timeline(s: Stage, zoom: number, sel: string) {
  const clock = new Transport(s.tempo[0].bpm);
  function clipWave(a: Asset, e: Extract<Cue, { kind: "clip" }>) {
    const duration = clock.seconds(e.length);
    const length = Math.min(480, Math.max(32, Math.round((e.length / BAR) * zoom * 0.65)));
    const peaks = Array.from({ length }, (_, i) => {
      const t = (duration * i) / length;
      let sample = (t + e.offset) * a.rate;
      if (e.loop && sample >= a.loopEnd)
        sample = a.loopStart + ((sample - a.loopStart) % (a.loopEnd - a.loopStart));
      const gain = Math.min(1, e.fadeIn ? t / e.fadeIn : 1, e.fadeOut ? (duration - t) / e.fadeOut : 1);
      return (a.peaks[Math.floor((sample / a.frames) * a.peaks.length)] ?? 0) * gain;
    });
    return wave({ ...a, peaks });
  }
  const bars = s.durationTicks / BAR;
  const ruler = Array.from(
    { length: bars },
    (_, i) => `<span style="width:${zoom}px">${i + 1}</span>`,
  ).join("");
  const row = (label: string, body: string, cls: string, id = "") =>
    `<div class="lane ${cls}" data-lane="${id}"><b>${esc(label)}</b>${body}</div>`;
  const laneBody = (list: Cue[]) =>
    list
      .map((e, i) => {
        const t = (e.tick / BAR) * zoom;
        const next = list[i + 1]?.tick ?? s.durationTicks;
        const end =
          e.kind === "clip"
            ? e.length
            : e.kind === "spawn"
              ? e.duration
              : ["camera", "gameplay"].includes(e.kind)
                ? BAR * 0.8
                : next - e.tick;
        const asset = e.kind === "clip" ? s.assets.find((a) => a.id === e.asset) : undefined;
        return `<div class="cue ${e.id === sel ? "selected" : ""}" data-id="${e.id}" title="${esc(desc(e))} · ${position(e.tick)}" style="left:${t + labelWidth}px;width:${Math.max(9, (end / BAR) * zoom - 2)}px">${asset && e.kind === "clip" ? clipWave(asset, e) : ""}<span>${esc(desc(e))}</span>${e.kind === "clip" ? "<u></u>" : ""}</div>`;
      })
      .join("");
  const clips = lane(s, "clip");
  return `<div class="roll" style="--bar:${zoom}px;width:${bars * zoom + labelWidth}px">${row("BAR / BEAT", ruler, "ruler")}${s.tracks.map((t) => row(t.name, laneBody(clips.filter((c) => c.track === t.id)), "music", t.id)).join("")}${kinds.map((k) => row(captions[k], laneBody(lane(s, k)), k)).join("")}<div id="playhead"></div></div>`;
}
export function mixer({ stage, mix }: Session) {
  return [
    ...stage.tracks,
    ...buses.map((id) => ({ id, name: id, gain: 1, send: id === "Interactive" ? 0.27 : 0 })),
  ]
    .map((t) => {
      const id = t.id;
      if (!Object.hasOwn(mix, id)) mix[id] = { gain: t.gain, mute: false, solo: false, send: t.send };
      const v = mix[id];
      return `<div class="strip" data-strip="${esc(id)}"><strong>${esc(t.name)}</strong><meter min="0" max="1" high=".86" value="0"></meter>
 <label>Gain <input type="range" data-mix="gain" step=".01" min="0" max="1.6" value="${v.gain}"></label>
 ${id === "Master" ? "" : `<label>Send <input data-mix="send" type="range" step=".01" min="0" max="1" value="${v.send}"></label>`}
 <label><input type="checkbox" data-mix="mute" ${v.mute ? "checked" : ""}>M</label>${id === "Master" ? "" : `<label><input type="checkbox" data-mix="solo" ${v.solo ? "checked" : ""}>S</label>`}</div>`;
    })
    .join("");
}
