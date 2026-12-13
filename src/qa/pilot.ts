import type { Runner } from "../game/runner";
import { available } from "../input/aim";
export const modes = ["idle", "low", "normal", "high"] as const;
export type Mode = (typeof modes)[number];
export class Pilot {
  next = 0;
  constructor(public mode: Mode) {}
  play(g: Runner) {
    const rank = modes.indexOf(this.mode);
    if (!rank || g.time < this.next || g.result) return;
    this.next = g.time + [0, 1.26, 0.78, 0.34][rank];
    const beam = g.threats.find((a) => a.beam !== undefined);
    const a = g.aim;
    const targets = g.actors
      .filter(available)
      .sort(
        (a, b) =>
          Number(!!b.bolt) - Number(!!a.bolt) || Number(!!b.gate) - Number(!!a.gate) || a.x - b.x,
      )
      .slice(0, [0, 2, 5, 8][rank]);
    if (targets.length) {
      a.act("begin", "mouse", "pilot", targets[0]);
      for (const t of targets) a.act("aim", "mouse", "pilot", t);
      a.act("end", "mouse", "pilot");
    }
    if (beam) a.act("aim", "mouse", "pilot", { x: beam.beam! > 0 ? -0.7 : 0.7, y: 0 });
    if (g.charge === 100 && (rank > 1 || g.phase)) g.drive();
  }
}
