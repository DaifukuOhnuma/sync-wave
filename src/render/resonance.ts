import { Color, Vector4 } from "three";
import { BAR, PPQ, clamp } from "../core/time";
import type { Strike } from "../audio/lead";
import type { Runner } from "../game/runner";
import { pose } from "../game/space";

// Each pitch has a physical address on the carrier. Use the same swatches on the HUD.
export const spectrum = [
  "#5cf4f0",
  "#62faff",
  "#8adfff",
  "#a4afff",
  "#c9a6ff",
  "#ffa7e6",
  "#ffbf9c",
  "#ffe187",
];

export class Resonance {
  // Age in beats, articulation, and captured position. Negative age means silent.
  voices = spectrum.map(() => new Vector4(-1, 0, 0, 0));
  colors = spectrum.map((c) => new Color(c).convertLinearToSRGB());
  energy = 0;
  update(now: number, notes: Strike[], flashes: boolean) {
    this.energy = 0;
    for (const v of this.voices) v.set(-1, 0, 0, 0);
    for (const note of notes) {
      const age = (now - note.tick) / PPQ;
      const v = this.voices[note.degree];
      if (age < 0 || age >= 2 || (v.x >= 0 && v.x < age)) continue;
      v.set(age, note.gain * (flashes ? 1.75 : 0.45), note.x, note.y);
    }
    for (const v of this.voices) this.energy += v.y * (1 - v.x * 0.5) ** 3;
    this.energy = clamp(this.energy);
  }
}

// Chart position freezes on a closed latch. Play time, and therefore the
// destination's reveal, must still advance during the final repeated bar.
export function passage(g: Runner) {
  const gate = g.route.span(g.playTick).exit;
  const end = gate?.section.tick ?? Infinity;
  const until = gate ? (g.route.arrival(gate) - g.playTick) / BAR : Infinity;
  const progress = gate ? gate.hits / gate.section.gateHits : 0;
  const inhale = gate?.ready ? clamp((g.playTick - gate.opened) / PPQ) : 0;
  const reveal = gate?.ready ? inhale * clamp(1 - until / 2) : 0;
  return { end, progress, inhale, reveal, exit: gate?.ready ? clamp(1 - until) : 0 };
}

// Anchors are sampled once per rail. A piece of scenery keeps its world
// coordinates even when the player steers or the lens changes.
export class Anchors {
  private rail?: Runner["camera"];
  private samples = new Map<number, ReturnType<typeof pose>>();
  at(g: Runner, bar: number) {
    if (g.camera !== this.rail) {
      this.samples.clear();
      this.rail = g.camera;
    }
    const found = this.samples.get(bar);
    if (found) return found;
    const end = g.camera[g.camera.length - 1].tick;
    const p = pose(g.camera, Math.max(0, bar * BAR));
    // Continue the last tangent for the skyline beyond the authored track.
    if (bar * BAR > end) {
      const prev = pose(g.camera, Math.max(0, end - BAR));
      p.z += (p.z - prev.z) * (bar - end / BAR);
    }
    this.samples.set(bar, p);
    return p;
  }
}
