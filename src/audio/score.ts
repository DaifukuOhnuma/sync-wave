import { lane, type Asset, type Stage, type Family, type Of } from "../content/schema";
import { BAR, PPQ, STEP, active, grid, clamp } from "../core/time";
import { hullPitch, keyFor, stroke, zone, type Strike, type Key } from "./lead";
import type { Actor, Runner, Response } from "../game/runner";
import { Bank, type Files } from "./bank";
import { Mixer, defaults, type Mix } from "./mixer";
const lookahead = 0.18;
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
type Voice = {
  note?: Strike;
  pan?: StereoPannerNode;
  src: AudioBufferSourceNode;
  vol: GainNode;
  priority: number;
  end: number;
};
export class Score {
  bank: Bank;
  mixer: Mixer;
  clips;
  assets: Map<string, Asset>;
  scheduled = new Set<string>();
  voices = new Set<Voice>();
  nodes = new Set<AudioBufferSourceNode>();
  adaptive = new Map<string, GainNode>();
  private rhythm = new Map<string, GainNode>();
  last = new Map<string, number>();
  slots = new Set<number>();
  timer = 0;
  stopped = false;
  bar = -1;
  fill = false;
  peakBytes = 0;
  late = 0;
  private startTick = 0;
  phase = 0;
  flashes: number[] = [];
  strikes: Strike[] = [];
  captured = new WeakMap<Actor, Key[]>();
  private cymbal?: Voice;
  private hand = 0;
  live: boolean;
  zones: Asset[];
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
    this.zones = g.stage.assets.filter((a) => a.kind === "note" && a.root !== null);
    this.live = this.zones.some((a) => a.id.startsWith("Tine"));
    this.clips = lane(g.stage, "clip");
    for (const track of g.stage.tracks) {
      const v = c.createGain();
      const bus = this.mixer.bus(track.id);
      if (this.live && ["Bass", "Drums", "Percussion"].includes(track.id)) {
        const fader = c.createGain();
        this.rhythm.set(track.id, fader);
        v.connect(fader).connect(bus);
      } else v.connect(bus);
      this.adaptive.set(track.id, v);
    }
  }
  get clock() {
    return this.g.clock;
  }
  needed(playTick: number) {
    const route = this.g.route;
    const t = route.chart(playTick);
    // Retain the whole outgoing bar until its exit is decided, also for chopped WAVs.
    const edge = route.span(playTick).exit;
    // Decode the first chord of an imminent gate before starting a seek
    // into its approach. Fetching still does not schedule the next section.
    const entrance = edge && edge.section.tick - t <= this.clock.ticks(10) ? edge.section.tick : t;
    const preload = Math.max(t + this.clock.ticks(6), entrance);
    const keep = edge && !edge.ready ? Math.min(t, edge.section.tick - BAR) : t;
    const ids = new Set(
      this.g.stage.assets.filter((a) => ["note", "hit", "ui"].includes(a.kind)).map((a) => a.id),
    );
    for (const e of this.clips)
      if (e.tick + e.length + this.clock.ticks(0.12) > keep && e.tick <= preload) ids.add(e.asset);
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
    this.startTick = tick;
    this.clock.start(this.c.currentTime + 0.09, tick);
    this.bar = Math.floor(tick / BAR);
    this.arrange(this.clock.at(tick), true);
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
    const pass = g.route.span(g.clock.now(when));
    const gate = pass.exit;
    const building = gate && g.route.chart(g.clock.now(when) + 1) >= gate.start;
    for (const t of g.stage.tracks) {
      const v = this.adaptive.get(t.id)!.gain;
      const level =
        t.variation === "guide"
          ? Number(
              g.preview ||
                g.victory ||
                (g.bosses.length > 0 && g.bosses.every((b) => g.tick >= b.deadline)),
            )
          : t.variation === "base"
            ? 1
            : t.variation === "extra"
              ? [0.12, 0.49, 0.9][g.form]
              : t.variation === "peak"
                ? Number(g.driving || this.fill)
                : g.victory
                  ? 1
                  : g.phase
                    ? [0.52, 0.78, 1][g.phase.music]
                    : this.live && !g.preview
                      ? 0.39
                      : 0.69;
      let value = g.driving && t.variation === "extra" ? 1 : level;
      // Let the player rebuild the groove. Harmony, space and downbeats survive rests.
      if (building && !gate.ready) {
        const f = gate.hits / gate.section.gateHits;
        if (t.id === "Percussion") value *= f * f;
        if (t.id === "Bass") value *= 0.26 + 0.74 * f;
        if (t.id === "Drums") value *= 0.46 + 0.54 * f;
      }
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
          (this.live ? 0.092 : 0.17) - i * 0.017,
          1 + i * 0.12,
          "Interactive",
          3,
        );
    }
    this.phase = g.phase?.phase ?? 0;
    this.fill = false;
  }
  // A reversed cymbal fills the last bar. A shorter glass harmonic
  // anticipates the *incoming* chord without changing the backing early.
  private swell(tick: number, horizon: number) {
    const g = this.g,
      gate = g.route.span(tick).exit;
    if (!gate?.ready) return;
    const cut = g.route.arrival(gate);
    if (horizon < cut - BAR || tick >= cut) return;
    const end = this.clock.at(cut);
    // Carve the last beat only after the exit is committed. Keep individual
    // track automation independent so a late unlock cannot overwrite this dip.
    const breath = "break:" + cut;
    if (this.live && !this.scheduled.has(breath) && horizon >= cut - PPQ) {
      this.scheduled.add(breath);
      const begin = Math.max(this.clock.at(cut - PPQ), this.c.currentTime);
      for (const [id, depth] of [
        ["Drums", 0.34],
        ["Bass", 0.24],
        ["Percussion", 0.43],
      ] as const) {
        const v = this.rhythm.get(id)?.gain;
        if (!v || begin >= end - 0.045) continue;
        v.setTargetAtTime(depth, begin, 0.034);
        v.setTargetAtTime(1, end - 0.012, 0.004);
      }
    }
    for (const id of ["rise", "glass"]) {
      const key = "swell:" + cut + ":" + id;
      if (this.scheduled.has(key)) continue;
      const b = this.bank.buffers.get(id);
      if (!b || b.duration > 2) continue;
      const root = this.assets.get(id)?.root ?? 72;
      const rate =
        id === "rise"
          ? b.duration / this.clock.seconds(BAR)
          : 2 ** ((pitch(active(g.chords, gate.section.tick), 0, root) - root) / 12);
      const when = end - b.duration / rate;
      if (when > this.clock.at(horizon)) continue;
      this.scheduled.add(key);
      this.sample(
        id,
        Math.max(this.clock.at(tick), when),
        id === "rise" ? 0.38 : 0.115,
        rate,
        "Interactive",
        4,
        undefined,
        end,
      );
    }
  }
  pump(from?: number) {
    if (this.stopped) return;
    const now = this.c.currentTime,
      // A timer can fire inside the 90 ms preroll. Never bring a stem
      // ending at the seek point back into the mix during that window.
      tick = from ?? Math.max(this.startTick, this.clock.now(now));
    const horizon = this.clock.now(now + lookahead);
    this.g.route.plan(horizon, tick);
    // After the gate opens the downbeat is immutable. Book these two
    // accents farther ahead than mutable gameplay to survive a slow frame.
    this.swell(tick, this.clock.now(now + 0.65));
    const needed = this.needed(tick);
    for (const id of this.bank.buffers.keys()) if (!needed.has(id)) this.bank.buffers.delete(id);
    this.peakBytes = Math.max(this.peakBytes, this.bank.bytes);
    for (const id of needed)
      if (!this.bank.buffers.has(id) && !this.bank.pending.has(id))
        this.bank.load(this.assets.get(id)!).catch((e) => this.fail(e));
    // Immutable stem boundaries can be booked well before the live remix decision.
    // A slow render frame must not leave a hole in the next group of eight stems.
    const stemsThrough = this.clock.now(now + 2.0);
    for (const span of this.g.route.spans) {
      if (span.to + span.shift <= tick || span.from + span.shift > stemsThrough) continue;
      for (const e of this.clips) {
        const key = span.from + ":" + span.shift + ":" + e.id;
        if (this.scheduled.has(key)) continue;
        const sourceStart = Math.max(e.tick, span.from);
        const sourceEnd = Math.min(e.tick + e.length, span.to);
        const head = sourceStart + span.shift;
        const foot = sourceEnd + span.shift;
        if (sourceStart >= sourceEnd || head > stemsThrough || foot <= tick) continue;
        const b = this.bank.buffers.get(e.asset);
        if (!b) {
          if (this.clock.at(head) - now < 0.055) return this.fail(Error(e.asset + " 読み込み期限超過"));
          continue;
        }
        this.scheduled.add(key);
        const a = this.assets.get(e.asset)!;
        const begin = this.clock.at(head);
        const start = Math.max(this.clock.at(Math.max(head, tick)), now + 0.002);
        if (from === undefined && start > begin + 0.01) this.late++;
        const elapsed = start - begin;
        let offset = e.offset + elapsed + this.clock.seconds(sourceStart - e.tick);
        const end = this.clock.at(foot);
        const tail = e.loop || sourceEnd < e.tick + e.length ? 0 : a.tail / a.rate;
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
    }
    const bar = Math.floor(horizon / BAR);
    if (bar > this.bar) {
      this.bar = bar;
      this.arrange(Math.max(now, this.clock.at(bar * BAR)));
    }
    for (const t of this.slots) if (t < tick - STEP) this.slots.delete(t);
    this.flashes = this.flashes.filter((t) => t > tick - 960);
    this.strikes = this.strikes.filter((n) => n.tick > tick - 1920);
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
      voice?.pan?.disconnect();
      if (voice) this.voices.delete(voice);
    };
    src.start(start, offset);
    src.stop(end);
  }
  sample(
    id: string,
    when: number,
    volume: number,
    rate = 1,
    bus = "SFX",
    priority = 1,
    note?: Strike,
    reverseUntil?: number,
  ) {
    const reverse = reverseUntil !== undefined;
    const b = reverse ? this.bank.reverse(id) : this.bank.buffers.get(id);
    if (!b || this.stopped) return;
    const hat = bus === "UI" && id.startsWith("Hat");
    const key = hat ? "lockHat" : id + bus + (reverse ? ":reverse" : "");
    const last = this.last.get(key) ?? -1;
    if (hat || (id === "tap" && bus === "UI"))
      when = Math.min(when + 0.028, Math.max(last + 0.004, when));
    else if (!note && Math.abs(when - last) < 0.022) return;
    const now = this.c.currentTime;
    const start = Math.max(when, now),
      end =
        reverseUntil ??
        start + Math.min(b.duration / rate, note ? this.clock.seconds(note.length) : Infinity);
    // A late unlock (or resume) joins the tail, never shifting the accent
    // into the next bar. Discard intervals too short for both ramps.
    if (reverse && end - start < 0.03) return;
    if (this.voices.size >= 24) {
      const prev = [...this.voices].sort((a, b) => a.priority - b.priority || a.end - b.end)[0];
      if (prev.priority > priority) return;
      prev.vol.gain.cancelScheduledValues(now);
      prev.vol.gain.setTargetAtTime(0, now, 0.004);
      prev.src.stop(now + 0.018);
      this.voices.delete(prev);
    }
    this.last.set(key, when);
    const src = this.c.createBufferSource(),
      vol = this.c.createGain();
    src.buffer = b;
    src.playbackRate.value = rate;
    const gain = volume * (this.assets.get(id)?.gain ?? 1);
    if (reverse) {
      vol.gain.setValueAtTime(0, start);
      vol.gain.linearRampToValueAtTime(gain, start + 0.01);
    } else if (hat) {
      // The source itself is scheduled. Keep the level if a second swipe
      // chokes a stroke on the exact same audio frame as its onset.
      vol.gain.value = gain;
    } else vol.gain.setValueAtTime(gain, start);
    const tail = Math.min(end - start, note ? 0.085 : 0.017);
    vol.gain.setTargetAtTime(0, end - tail, tail / 5);
    const voice: Voice = { src, vol, end, priority, note };
    if (hat) {
      // One pair of plates. Catch the previous ring at the next contact,
      // including adjacent targets found in a single pointer event.
      const prev = this.cymbal;
      if (prev && this.voices.has(prev) && prev.end > start + 0.017) {
        prev.vol.gain.cancelScheduledValues(start);
        prev.vol.gain.setTargetAtTime(0, start, 0.003);
        prev.src.stop(start + 0.016);
      }
      this.cymbal = voice;
    }
    src.connect(vol);
    if (note) {
      voice.pan = this.c.createStereoPanner();
      voice.pan.pan.value = clamp(note.x * 0.67, -0.6, 0.6);
      vol.connect(voice.pan).connect(this.mixer.bus(bus));
    } else vol.connect(this.mixer.bus(bus));
    this.voices.add(voice);
    const offset = reverse ? Math.max(0, b.duration - (end - start) * rate) : 0;
    this.schedule(src, start, offset, end, vol, voice);
    return voice;
  }
  perform(actors: Actor[], now: number) {
    const g = this.g;
    const keys = actors.map((a, i) => {
      const index = actors.slice(0, i).filter((t) => t === a).length;
      return {
        ...(this.captured.get(a)?.[index] ?? keyFor(a, g.playTick)),
        x: a.x,
        y: a.y,
        depth: a.depth,
      };
    });
    for (const a of actors) this.captured.delete(a);
    const phrase = stroke(
      this.clock.now(now + 0.008),
      keys,
      g.chords,
      g.form,
      g.sky.scene === "Sync" || !!g.phase,
      (tick) => g.route.chart(tick),
    );
    const first = phrase[0].tick;
    g.onsets = phrase.map((note) => note.tick);
    // The next release takes the lead. Already sounding notes keep their decay.
    // Two taps inside one sixteenth may form a dyad, never an unbounded stack.
    const simultaneous = [...this.voices].filter((v) => v.note?.tick === first && v.note.head);
    for (const v of this.voices) {
      const n = v.note;
      if (!n || n.tick < first || (v === simultaneous.at(-1) && n.pitch !== phrase[0].pitch)) continue;
      v.src.stop(now);
      this.voices.delete(v);
      this.strikes = this.strikes.filter((q) => q !== n);
    }
    for (const note of phrase) {
      if (note.tick >= g.route.end) break;
      const src = zone(this.zones, note.bank, note.pitch) ?? zone(this.zones, "", note.pitch);
      if (!src || src.root === null) continue;
      const when = this.clock.at(note.tick);
      const played = this.sample(
        src.id,
        when,
        note.gain,
        2 ** ((note.pitch - src.root) / 12),
        "Interactive",
        note.head ? 7 : 6,
        note,
      );
      if (!played) continue;
      this.strikes.push(note);
      // The release rim is the first attack. Play the remaining steps on
      // tuned shells, sharing the lead's timestamp, pan and cancellation.
      if (!note.head) {
        const pitch = hullPitch(note);
        const body = zone(this.zones, "Hull", pitch);
        if (body?.root != null) {
          const accent = note === phrase.at(-1) ? 0.55 : note.tick % (2 * STEP) === 0 ? 0.48 : 0.36;
          this.sample(
            body.id,
            when,
            note.gain * accent,
            2 ** ((pitch - body.root) / 12),
            "Interactive",
            4,
            note,
          );
        }
      }
      // The countermelody is voiced by the player's accents, including a
      // lower octave on the final key. There is no independent sequencer.
      const ending = note === phrase.at(-1);
      if (
        (ending && phrase.length === 8) ||
        (g.form > 0 && ending && !note.head) ||
        (g.form === 2 && note.head && phrase.length >= 3)
      ) {
        const pitch = note.pitch >= 64 ? note.pitch - 12 : note.pitch + 12;
        const second = zone(this.zones, note.bank === "Bow" ? "Tine" : "Bow", pitch);
        if (second?.root != null)
          this.sample(
            second.id,
            when,
            note.gain * (g.form === 2 ? 0.46 : 0.34),
            2 ** ((pitch - second.root) / 12),
            "Interactive",
            5,
            note,
          );
      }
    }
  }
  respond: Response = (kind, actors, n) => {
    const now = this.c.currentTime,
      g = this.g;
    // A release can land between scheduler callbacks, especially just
    // after resume. Commit any mandatory repeat while the latch is still
    // closed, then book the audio immediately on the final strike.
    if (kind === "release" && actors.some((a) => a.gate))
      g.route.plan(this.clock.now(now + lookahead), g.playTick);
    if (kind === "open") {
      this.fill = true;
      this.pump();
      // The release has already sounded. Open the rhythm section on its next beat.
      const at = grid(this.clock.now(now + 0.01), STEP * 4);
      for (const id of ["Drums", "Bass", "Percussion"])
        this.adaptive.get(id)?.gain.setTargetAtTime(1, this.clock.at(at), 0.024);
      this.sample("rise", this.clock.at(at), 0.21, 1.08, "Interactive", 5);
      this.sample(
        "round",
        this.clock.at(at),
        0.24,
        2 ** ((pitch(active(g.chords, g.route.chart(at)), 0, 43) - 43) / 12),
        "Interactive",
        4,
      );
      return;
    }
    if (this.live) {
      if (kind === "lock") {
        const a = actors[0];
        const keys = (this.captured.get(a) ?? []).slice(0, Math.max(0, g.aim.count(a.id) - 1));
        const key = keyFor(a, g.aim.tick, keys);
        keys.push(key);
        this.captured.set(a, keys);
        const hat = n === 8 ? "HatOpen" : this.hand++ % 2 ? "HatFoot" : "HatTip";
        if (this.bank.buffers.has(hat)) {
          const busy = !g.gate && (g.sky.scene === "Sync" || g.phase);
          const fast = now - (this.last.get("lockHat") ?? -1) < 0.035;
          const accent = n === 8 ? 1.08 : n % 4 === 1 ? 1 : 0.89;
          const velocity = (busy ? 0.205 : 0.15) * accent * (fast && n !== 8 ? 0.72 : 1);
          this.sample(hat, now, velocity, 0.95 + 0.018 * key.degree, "UI", 5);
        } else {
          // Portable stages exported before the percussion bank keep their original sound.
          this.sample("tap", now, n === 8 ? 0.063 : 0.034, 0.75 + 0.078 * key.degree, "UI");
        }
        return;
      }
      if (kind === "release") {
        // The small mechanical attack responds at once, the pitched body plays on the grid.
        this.sample("rim", now, 0.061, 1.12 + 0.02 * n, "SFX");
        this.perform(actors, now);
        return;
      }
      if (kind === "destroy" || kind === "heal") return;
      if (kind === "form") {
        this.fill = true;
        return;
      }
    }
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
    if (this.live && kind !== "drive" && kind !== "victory") return;
    const roles: Family[] =
      kind === "release"
        ? actors.map((a) => (a.wave.path === "Mixed" ? a.family : a.wave.role))
        : kind === "victory" || kind === "drive"
          ? ["Guardian", "Prism", "Echo", "Prism", "Guardian", "Prism"]
          : kind === "form"
            ? ["Echo", "Prism"]
            : [];
    const sequence = notes(this.clock.now(now + 0.012), roles, g.chords, g.volleys);
    if (kind === "release") g.onsets = sequence.map((note) => note.tick);
    for (const note of sequence) {
      if (
        this.slots.has(note.tick) ||
        note.tick >= g.route.end ||
        this.strikes.some((n) => n.tick === note.tick)
      )
        continue;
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
    this.strikes = [];
  }
}
export function withMusic(s: Stage, data: Pick<Stage, "tracks" | "assets" | "events">) {
  s.tracks = structuredClone(data.tracks);
  s.assets = structuredClone(data.assets);
  s.events = [...s.events.filter((e) => e.kind !== "harmony"), ...structuredClone(data.events)];
  return s;
}
