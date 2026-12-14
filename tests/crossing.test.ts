import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { carrier } from "../src/content/carrier";
import { BAR, PPQ } from "../src/core/time";
import { Runner } from "../src/game/runner";
import { crossing, still } from "../src/render/crossing";
import { passage } from "../src/render/resonance";
import { Lattice } from "../src/render/lattice";

const stage = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
const begin = (bar: number, preview = false) => new Runner(stage, () => {}, preview, bar * BAR);
function hit(g: Runner) {
  const key = g.actors.find((a) => a.gate)!;
  g.aim.act("begin", "mouse", "button", key);
  g.aim.act("end", "mouse", "button", key);
}

it("builds with each release but holds back the rush until the final bar can actually end", () => {
  const g = begin(12);
  expect(crossing(g)).toEqual(still);
  hit(g);
  g.advance(13 * BAR);
  const first = crossing(g);
  hit(g);
  g.advance(14 * BAR);
  expect(crossing(g).charge).toBeGreaterThan(first.charge);
  g.advance(17 * BAR + PPQ);
  expect(crossing(g)).toMatchObject({ rush: 0, flow: 0, wake: 0, rest: 0 });
  hit(g);
  expect(g.route.arrival(g.gate!)).toBe(18 * BAR);
  g.advance(18 * BAR - PPQ);
  expect(crossing(g).rush).toBeGreaterThan(0.5);
  g.advance(18 * BAR - PPQ / 2);
  expect(crossing(g).rest).toBe(1);
  g.advance(18 * BAR);
  expect(crossing(g).rest).toBe(0);
  expect(g.song.id).toBe("s1");
  expect(crossing(g)).toMatchObject({ charge: 1, rush: 1, pressure: 1, wake: 1, flow: 192 });
  g.advance(18 * BAR + PPQ);
  expect(crossing(g).rush).toBeLessThan(0.5);
  expect(crossing(g).flow).toBeGreaterThan(192);
  g.advance(19 * BAR);
  expect(crossing(g)).toEqual(still);
});

it("carries earlier gate repeats and a booked extra bar into the following downbeat", () => {
  const g = begin(15);
  g.immune = 1000;
  g.advance(17 * BAR + PPQ);
  hit(g);
  hit(g);
  hit(g);
  g.advance(42 * BAR - PPQ * 0.25);
  const second = g.gate!;
  expect(second.section.id).toBe("s2");
  expect(g.route.arrival(second)).toBe(42 * BAR);
  g.route.plan(42 * BAR + 1, g.playTick);
  expect(g.route.arrival(second)).toBe(43 * BAR);
  hit(g);
  hit(g);
  hit(g);
  expect(passage(g).exit).toBe(0);
  expect(crossing(g).rush).toBe(0);
  g.advance(42 * BAR + PPQ);
  expect(passage(g).exit).toBeCloseTo(0.25, 1);
  g.advance(43 * BAR);
  expect([g.song.id, crossing(g).rush]).toEqual(["s2", 1]);
});

it("previews a crossing in Studio and avoids a false arrival on seek or loss", () => {
  expect(crossing(begin(16))).toEqual(still);
  const studio = begin(15.75, true);
  expect(crossing(studio).rush).toBeGreaterThan(0.5);
  studio.advance(16 * BAR);
  expect(crossing(studio).rush).toBe(1);
  const closed = begin(15);
  closed.advance(21 * BAR);
  expect(closed.result).toBe("lost");
  expect(crossing(closed).rush).toBe(0);
  const finale = begin(159.75);
  expect(crossing(finale)).toEqual(still);
  finale.victory = true;
  expect(crossing(finale).rush).toBeGreaterThan(0.5);
});

it("keeps the mesh aligned across recycled rings, with bounded streaks and reduced motion", () => {
  const g = begin(12);
  const world = new Lattice();
  const opts = { level: 1, motion: true, trails: true, flash: true };
  hit(g);
  hit(g);
  hit(g);
  const update = () => world.update(g, opts, 0.2, [], 0.14);
  update();
  const attr = world.weave.geometry.attributes.position;
  const next = attr.getZ((world.weave.geometry.parameters.widthSegments + 1) * 4);
  g.advance(13 * BAR);
  update();
  expect(attr.getZ(0)).toBe(next);
  g.advance(16 * BAR - PPQ * 0.5);
  update();
  expect(world.streaks.visible).toBe(true);
  expect(world.streaks.geometry.instanceCount).toBe(1536);
  expect(world.uniforms.flow.value).toBeGreaterThan(0);
  opts.motion = false;
  update();
  expect(world.streaks.visible).toBe(false);
  expect([world.uniforms.flow.value, world.uniforms.rush.value, world.uniforms.tail.value]).toEqual([
    0, 0, 0,
  ]);
});
