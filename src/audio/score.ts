import { lane, type Asset, type Stage, type Family, type Of } from "../content/schema";
import { BAR, STEP, active, grid, clamp } from "../core/time";
import type { Runner, Response } from "../game/runner";
import { Bank, type Files } from "./bank";
import { Mixer, defaults, type Mix } from "./mixer";
export const instruments: Record<Family, string> = {
  Pulse: "rim",
  Shard: "metal",
  Orbit: "round",
  Prism: "glass",
  Echo: "voice",
  Anomaly: "snap",
  Guardian: "pluck",
};
export function pitch(c: Of<"harmony">, index: number, root: number) {
  let n = c.notes[index % c.notes.length];
  if (root < 50) n = c.bass;
  while (n - root > 6) n -= 12;
  while (n - root < -6) n += 12;
  return n;
}
export function notes(t: number, roles: Family[], chords: Of<"harmony">[], variation: number) {
  const patterns = [
    [0, 2, 1, 3, 4, 1, 2, 0],
    [2, 3, 1, 0, 2, 4, 1, 2],
    [4, 2, 0, 1, 3, 4, 2, 1],
  ];
  const at = grid(t);
  return roles.slice(0, active(chords, at).density).map((role, i) => {
    const tick = at + STEP * i;
    return { tick, role, chord: active(chords, tick), index: patterns[variation % 3][i] };
  });
}
type Voice = { src: AudioBufferSourceNode; vol: GainNode; priority: number; end: number };
export class Score {
  bank: Bank;
  mixer: Mixer;
  clips;
  assets: Map<string, Asset>;
  scheduled = new Set<string>();
  voices = new Set<Voice>();
  nodes = new Set<AudioBufferSourceNode>();
  adaptive = new Map<string, GainNode>();
  last = new Map<string, number>();
  slots = new Set<number>();
  timer = 0;
  stopped = false;
  bar = -1;
  fill = false;
  peakBytes = 0;
  late = 0;
  phase = 0;
  flashes: number[] = [];
  constructor(
    public c: AudioContext,
    public g: Runner,
    files: Files = new Map(),
    mix: Mix = defaults(),
    public error: (e: unknown) => void = console.error,
  ) {
    this.bank = new Bank(c, files);
    this.mixer = new Mixer(c, g.stage, mix);
    this.assets = new Map(g.stage.assets.map((a) => [a.id, a]));
    this.clips = lane(g.stage, "clip");
    for (const track of g.stage.tracks) {
      const v = c.createGain();
      v.connect(this.mixer.bus(track.id));
      this.adaptive.set(track.id, v);
    }
  }
  get clock() {
    return this.g.clock;
  }
  needed(t: number) {
    const ids = new Set(
      this.g.stage.assets.filter((a) => ["note", "hit", "ui"].includes(a.kind)).map((a) => a.id),
    );
    for (const e of this.clips)
      if (e.tick + e.length + this.clock.ticks(0.12) > t && e.tick <= t + this.clock.ticks(6))
        ids.add(e.asset);
    return ids;
  }
  async start(
    tick: number,
    progress = (v: number) => {
      void v;
    },
  ) {
    const ids = this.needed(tick);
    let done = 0;
    await Promise.all(
      Array.from(ids, async (id) => {
        await this.bank.load(this.assets.get(id)!);
        progress(++done / ids.size);
      }),
    );
    if (this.stopped) return;
    if (this.c.state !== "running") throw Error("音声を有効にしてください");
    this.clock.start(this.c.currentTime + 0.09, tick);
    this.bar = Math.floor(tick / BAR);
    this.arrange(this.c.currentTime, true);
    this.pump(tick);
    if (this.stopped) return;
    this.timer = window.setInterval(() => this.pump(), 25);
  }
  visual(offset = 0) {
    const stamp = this.c.getOutputTimestamp?.();
    const time = stamp?.performanceTime
      ? Math.min(
          this.c.currentTime,
          stamp.contextTime! + (performance.now() - stamp.performanceTime) / 1000,
        )
      : this.c.currentTime - (this.c.baseLatency || 0);
    return this.clock.now(time + offset / 1000);
  }
  arrange(when: number, first = false) {
    const g = this.g;
    for (const t of g.stage.tracks) {
      const v = this.adaptive.get(t.id)!.gain;
      const level =
        t.variation === "base"
          ? 1
          : t.variation === "extra"
            ? [0.12, 0.49, 0.9][g.form]
            : t.variation === "peak"
              ? Number(g.driving || this.fill)
              : g.victory
                ? 1
                : g.phase
                  ? [0.52, 0.78, 1][g.phase.music]
                  : 0.69;
      const value = g.driving && t.variation === "extra" ? 1 : level;
      if (first) v.value = value;
      else v.setTargetAtTime(value, when, 0.044);
    }
    if (!first && (this.fill || g.driving || this.phase !== (g.phase?.phase ?? 0))) {
      // One-bar alternate percussion turnarounds, compatible with the running stems.
      const pattern = g.driving
        ? [0, 1, 3, 6]
        : g.victory
          ? [0, 3, 6, 8]
          : g.phase
            ? [0, 1, 2, 5]
            : [0, 1, 2, 3];

      for (let i = 0; i < 4; i++)
        this.sample(
          g.driving ? "snap" : "roll",
          when + this.clock.seconds(pattern[i] * STEP),
          0.17 - i * 0.019,
          1 + i * 0.12,
          "Interactive",
          3,
        );
    }
    this.phase = g.phase?.phase ?? 0;
    this.fill = false;
  }
  pump(from?: number) {
    if (this.stopped) return;
    const now = this.c.currentTime,
      tick = from ?? this.clock.now(now);
    const needed = this.needed(tick);
    for (const id of this.bank.buffers.keys()) if (!needed.has(id)) this.bank.buffers.delete(id);
    this.peakBytes = Math.max(this.peakBytes, this.bank.bytes);
    for (const id of needed)
      if (!this.bank.buffers.has(id) && !this.bank.pending.has(id))
        this.bank.load(this.assets.get(id)!).catch((e) => this.fail(e));
    // Immutable stem boundaries can be booked well before the live remix decision.
    // A slow render frame must not leave a hole in the next group of eight stems.
    const stemsThrough = this.clock.now(now + 2.0);
    const horizon = this.clock.now(now + 0.15);
    for (const e of this.clips) {
      if (this.scheduled.has(e.id) || e.tick > stemsThrough || e.tick + e.length <= tick) continue;
      const b = this.bank.buffers.get(e.asset);
      if (!b) {
        if (this.clock.at(e.tick) - now < 0.055) return this.fail(Error(e.asset + " 読み込み期限超過"));
        continue;
      }
      this.scheduled.add(e.id);
      const a = this.assets.get(e.asset)!;
      const begin = this.clock.at(e.tick);
      const start = Math.max(this.clock.at(Math.max(e.tick, tick)), now + 0.002);
      if (from === undefined && start > begin + 0.01) this.late++;
      const elapsed = start - begin;
      let offset = e.offset + elapsed;
      const end = this.clock.at(e.tick + e.length);
      const tail = e.loop ? 0 : a.tail / a.rate;
      const src = this.c.createBufferSource(),
        vol = this.c.createGain();
      src.buffer = b;
      src.loop = e.loop;
      if (e.loop) {
        src.loopStart = a.loopStart / a.rate;
        src.loopEnd = a.loopEnd / a.rate;
        if (offset >= src.loopEnd)
          offset = src.loopStart + ((offset - src.loopStart) % (src.loopEnd - src.loopStart));
      }
      const stop = Math.min(end + tail, e.loop ? Infinity : start + b.duration - offset);
      if (stop <= start || offset >= b.duration) continue;
      const len = stop - start,
        v = vol.gain,
        x = e.gain * a.gain;
      v.setValueAtTime(0, start);
      v.linearRampToValueAtTime(x, start + Math.min(len * 0.48, Math.max(0.003, e.fadeIn - elapsed)));
      v.setValueAtTime(x, stop - Math.min(len * 0.48, Math.max(0.003, e.fadeOut)));
      v.linearRampToValueAtTime(0, stop);
      src.connect(vol).connect(this.adaptive.get(e.track)!);
      this.schedule(src, start, offset, stop, vol);
    }
    const bar = Math.floor(horizon / BAR);
    if (bar > this.bar) {
      this.bar = bar;
      this.arrange(Math.max(now, this.clock.at(bar * BAR)));
    }
    for (const t of this.slots) if (t < tick - STEP) this.slots.delete(t);
    this.flashes = this.flashes.filter((t) => t > tick - 960);
  }
  fail(e: unknown) {
    if (!this.stopped) {
      this.stop();
      this.error(e);
    }
  }
  schedule(
    src: AudioBufferSourceNode,
    start: number,
    offset: number,
    end: number,
    vol: GainNode,
    voice?: Voice,
  ) {
    this.nodes.add(src);
    src.onended = () => {
      this.nodes.delete(src);
      src.disconnect();
      vol.disconnect();
      if (voice) this.voices.delete(voice);
    };
    src.start(start, offset);
    src.stop(end);
  }
  sample(id: string, when: number, volume: number, rate = 1, bus = "SFX", priority = 1) {
    const b = this.bank.buffers.get(id);
    if (!b || this.stopped) return;
    const last = this.last.get(id + bus) ?? -1;
    if (id === "tap" && bus === "UI") when = Math.min(when + 0.028, Math.max(last + 0.004, when));
    else if (Math.abs(when - last) < 0.022) return;
    const now = this.c.currentTime;
    if (this.voices.size >= 24) {
      const prev = [...this.voices].sort((a, b) => a.priority - b.priority || a.end - b.end)[0];
      if (prev.priority > priority) return;
      prev.vol.gain.cancelScheduledValues(now);
      prev.vol.gain.setTargetAtTime(0, now, 0.004);
      prev.src.stop(now + 0.018);
      this.voices.delete(prev);
    }
    this.last.set(id + bus, when);
    const src = this.c.createBufferSource(),
      vol = this.c.createGain();
    src.buffer = b;
    src.playbackRate.value = rate;
    const start = Math.max(when, now),
      end = start + b.duration / rate;
    vol.gain.setValueAtTime(volume * (this.assets.get(id)?.gain ?? 1), start);
    vol.gain.setTargetAtTime(0, end - 0.017, 0.004);
    src.connect(vol).connect(this.mixer.bus(bus));
    const voice = { src, vol, end, priority };
    this.voices.add(voice);
    this.schedule(src, start, 0, end, vol, voice);
  }
  respond: Response = (kind, actors, n) => {
    const now = this.c.currentTime,
      g = this.g;
    if (kind === "lock") {
      this.sample(
        n === 8 ? "glass" : "tap",
        now,
        n === 8 ? 0.21 : 0.082,
        n === 8 ? 2 ** ((pitch(active(g.chords, g.tick), 2, 72) - 72) / 12) : 0.82 + n * 0.053,
        "UI",
      );
      return;
    }
    if (kind === "destroy") {
      this.sample("snap", now, 0.083, 1 + actors[0].i * 0.038);
      return;
    }
    if (kind === "formation") {
      this.fill = true;
      return;
    }
    if (kind === "drive" || kind === "victory" || kind === "phase") {
      this.fill = true;
      this.sample("rise", now, 0.31, kind === "drive" ? 0.84 : 1, "SFX", 4);
      this.sample(
        "round",
        now,
        0.33,
        2 ** ((pitch(active(g.chords, g.tick), 0, 43) - 43) / 12),
        "SFX",
        3,
      );
    } else if (kind === "release") this.sample("burst", now, 0.21, 1 + n * 0.028);
    else if (kind === "hurt") this.sample("roll", now, 0.43, 0.71);
    else this.sample("grain", now, 0.14, 1, "UI");
    const roles: Family[] =
      kind === "release"
        ? actors.map((a) => (a.wave.path === "Mixed" ? a.family : a.wave.role))
        : kind === "victory" || kind === "drive"
          ? ["Guardian", "Prism", "Echo", "Prism", "Guardian", "Prism"]
          : kind === "form"
            ? ["Echo", "Prism"]
            : [];
    for (const note of notes(this.clock.now(now + 0.012), roles, g.chords, g.volleys)) {
      if (this.slots.has(note.tick) || note.tick >= g.stage.durationTicks) continue;
      this.slots.add(note.tick);
      const id = instruments[note.role],
        root = this.assets.get(id)?.root;
      const rate = root
        ? 2 ** ((pitch(note.chord, note.index, root) - root) / 12)
        : 1 + 0.045 * (note.index - 2);
      this.sample(
        id,
        this.clock.at(note.tick),
        clamp(0.25 - n * 0.01, 0.14, 0.24),
        rate,
        "Interactive",
        2,
      );
      this.flashes.push(note.tick);
    }
  };
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.timer);
    this.mixer.stop();
    for (const node of this.nodes) node.stop(this.c.currentTime + 0.13);
    this.bank.dispose();
    this.nodes.clear();
    this.voices.clear();
  }
}
export function withMusic(s: Stage, data: Pick<Stage, "tracks" | "assets" | "events">) {
  s.tracks = structuredClone(data.tracks);
  s.assets = structuredClone(data.assets);
  s.events = [...s.events.filter((e) => e.kind !== "harmony"), ...structuredClone(data.events)];
  return s;
}
