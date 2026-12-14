import { expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import { BAR, PPQ, STEP } from "../src/core/time";
import { project, spawn } from "../src/content/project";
import { compile } from "../src/content/schema";
import { Runner } from "../src/game/runner";
import { Fleet } from "../src/render/fleet";
import { available } from "../src/input/aim";

function run(hp = 1, count = 8) {
  const s = project("ice", 8);
  s.events.push({ ...spawn(0), count, hp, duration: BAR, attack: "bolt" });
  return new Runner(compile(s));
}
it("neutralizes a whole volley immediately then fractures at actual reversed notes with a rest", () => {
  const g = run(),
    order = g.actors.slice().reverse(),
    f = new Fleet();
  const notes = [1, 2, 3, 4, 6, 7, 8, 9].map((i) => i * STEP);
  g.respond = (k) => {
    if (k === "release") g.onsets = notes;
  };
  g.fire(order.map((a) => a.id));
  const score = g.score;
  expect([g.kills, g.frozen.size, g.fx.filter((b) => b.kind === "spark").length]).toEqual([8, 8, 0]);
  expect(order.some(available)).toBe(false);
  expect([...g.frozen.keys()]).toEqual(order);
  f.update(g, true, true);
  expect(f.shells.get("Pulse")?.count).toBe(8);
  expect(f.heart.count).toBe(0);
  g.aim.pos = { x: -1, y: 1 };
  g.advance(5 * STEP);
  expect([...g.frozen.values()].filter((p) => !p.shattered)).toHaveLength(4);
  f.update(g, true, true);
  const m = new Matrix4();
  f.shells.get("Pulse")!.getMatrixAt(f.shells.get("Pulse")!.count - 1, m);
  const target = order[7];
  const pt = new Vector3().setFromMatrixPosition(m);
  expect(pt.distanceTo(g.space.at(target, target.depth, new Vector3()))).toBeLessThan(0.00001);
  g.advance(4 * BAR);
  expect([g.frozen.size, g.threats.length, g.damages, g.score]).toEqual([0, 0, 0, score]);
});
it("freezes a survivor over its firing cue, allows relock and fractures only on its last step", () => {
  const g = run(3, 1),
    a = g.actors[0];
  g.advance(0.53 * BAR);
  const p = [a.x, a.y, a.depth];
  g.fire([a.id]);
  g.advance(0.56 * BAR);
  expect([a.x, a.y, a.depth]).toEqual(p);
  expect([g.threats.length, a.hp, available(a)]).toEqual([0, 2, true]);
  g.fire([a.id, a.id]);
  const at = g.frozen.get(a)!.until;
  g.advance(at - STEP / 2);
  expect([a.hp, g.kills, g.frozen.get(a)?.shattered]).toEqual([0, 1, false]);
  g.advance(at + 30);
  expect(g.frozen.get(a)?.shattered).toBe(true);
  g.advance(at + PPQ);
  expect([g.frozen.size, g.threats.length]).toEqual([0, 0]);
});
it("cannot escape, remove combo or shoot while waiting on a final beat", () => {
  const g = run(1, 1),
    a = g.actors[0];
  g.advance(0.51 * BAR);
  g.respond = (k) => {
    if (k === "release") g.onsets = [BAR + STEP];
  };
  g.fire([a.id]);
  g.advance(BAR);
  expect([g.frozen.size, g.combo, g.threats.length, a.shot]).toEqual([1, 1, 0, false]);
  g.advance(2 * BAR);
  expect([g.frozen.size, g.combo, g.kills]).toEqual([0, 1, 1]);
});
