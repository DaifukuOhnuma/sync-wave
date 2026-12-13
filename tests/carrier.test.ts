import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
import { Runner } from "../src/game/runner";
import { carrier } from "../src/content/carrier";
import { lane, paths } from "../src/content/schema";
import { Pilot, modes } from "../src/qa/pilot";
import { BAR } from "../src/core/time";
const s = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
it("leaves room to play each formation and reserves every four-bar gate approach", () => {
  const waves = lane(s, "spawn");
  const gates = lane(s, "section").filter((e) => e.gateHits);
  expect(waves.filter((w) => w.tick < BAR * 36).map((w) => w.tick / BAR)).toEqual([
    0, 4, 8, 16, 20, 24, 28, 32,
  ]);
  expect(new Set(waves.map((w) => w.path))).toEqual(new Set(paths));
  for (const [i, w] of waves.entries()) {
    const end = w.tick + w.duration + w.interval * (w.count - 1);
    const next = waves[i + 1]?.tick ?? s.durationTicks;
    expect(next - w.tick).toBeGreaterThanOrEqual(
      BAR * (w.tick >= 72 * BAR && w.tick < 104 * BAR ? 3 : 4),
    );
    expect(end).toBeLessThanOrEqual(next);
    for (const gate of gates) expect(w.tick >= gate.tick || end <= gate.tick - 4 * BAR).toBe(true);
  }
});
it.each(modes)("plays carrier / %s", (mode) => {
  const g = new Runner(s),
    p = new Pilot(mode);
  const phases = new Set<number>();
  for (let t = 0; t <= s.durationTicks && !g.result; t += 64) {
    g.advance(t);
    p.play(g);
    if (g.phase) phases.add(g.phase.phase);
  }
  console.log(mode, g.result, Math.round(g.tick / BAR), g.kills, g.damages, g.maxLocks, g.score, [
    ...phases,
  ]);
  if (mode === "idle") expect(g.result).toBe("lost");
  else if (mode === "low") expect(g.tick).toBeGreaterThan(128 * BAR);
  else {
    expect(g.result).toBe("clear");
    expect(g.victory).toBe(true);
    expect([...phases]).toEqual([1, 2, 3]);
  }
});
it("times out behind a closed core and restarts with clean state", () => {
  const g = new Runner(s, () => {}, false, 148 * BAR);
  g.immune = 1000;
  g.advance(161 * BAR);
  expect(g.result).toBe("timeout");
  const h = new Runner(s);
  expect(h.spawned).toBe(8);
  expect(h.victory).toBe(false);
});
