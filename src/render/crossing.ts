import { clamp, PPQ } from "../core/time";
import type { Runner } from "../game/runner";

const ease = (x: number) => {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
};

export const still = { charge: 0, rush: 0, pressure: 0, flow: 0, wake: 0, rest: 0 };

// Relative to the *audible* downbeat. Positive ages are already in the next
// scene. Use an integral of speed for distance so pausing, dropping a frame
// or repeating a bar never teleports the particle field.
export function crossing(g: Runner) {
  const gate = g.gate;
  let age = -Infinity,
    tension = 0,
    strike = 0;
  if (gate) {
    const approach = ease((g.railTick - gate.start) / (16 * PPQ));
    const since = ((g.time - gate.lastHit) * g.clock.bpm) / 60;
    const count = gate.hits;
    strike = count ? Math.exp(-4 * since) : 0;
    tension = 0.17 * approach + (0.34 * (count - strike)) / gate.section.gateHits;
    if (gate.ready) age = (g.playTick - g.route.arrival(gate)) / PPQ;
  } else {
    const song = g.song;
    const next = g.section[g.section.indexOf(song) + 1];
    const elapsed = (g.tick - song.tick) / PPQ;
    const victory = (id: string) =>
      (g.victory || g.preview) &&
      g.stage.transitions.some((s) => s.to === id && s.condition === "victory");
    if (
      elapsed < 4 &&
      (g.route.gates.some((q) => q.section === song && q.ready) ||
        (g.preview && song.gateHits > 0) ||
        victory(song.id))
    ) {
      age = elapsed;
    } else if (next && ((g.preview && next.gateHits > 0) || victory(next.id))) {
      age = (g.tick - next.tick) / PPQ;
      tension = ease(1 + age / 16) * 0.46;
    } else return still;
  }
  const wake = ease(1 - age / 4);
  const charge = (tension + (1 - tension) * ease(1 + age / 9)) * wake;
  const rush = age < 0 ? ease(1 + age / 2.4) : ease(1 - age / 1.85);
  const pressure = clamp(0.2 * strike + 0.26 * charge ** 2 + 0.74 * rush);
  const flow = age < 0 ? 192 * clamp(1 + age / 8) ** 4 : 192 + 128 * (1 - (1 - age / 4) ** 3);
  const rest = gate?.ready ? ease((age + 1) * 4) * ease(-age * 4) : 0;
  return { charge, rush, pressure, flow, wake: age < 0 ? 0 : wake, rest };
}
