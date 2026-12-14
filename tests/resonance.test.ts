import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { carrier } from "../src/content/carrier";
import { lane } from "../src/content/schema";
import { BAR, PPQ } from "../src/core/time";
import { Runner } from "../src/game/runner";
import { keyFor, stroke } from "../src/audio/lead";
import { Resonance, passage, Anchors } from "../src/render/resonance";
import { Lattice } from "../src/render/lattice";

const stage = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
const start = (bar = 0) => new Runner(stage, () => {}, false, bar * BAR);
const quality = { level: 2, motion: true, trails: true, flash: true };

it("sends light only from notes already heard, retaining capture order, place and pitch", () => {
  const g = start(),
    lights = new Resonance();
  const notes = stroke(
    1,
    g.actors
      .slice()
      .reverse()
      .map((a) => keyFor(a, 0)),
    g.chords,
    0,
    false,
  );
  lights.update(notes[0].tick - 1, notes, true);
  expect(lights.energy).toBe(0);
  lights.update(notes[1].tick, notes, true);
  expect(lights.voices.filter((v) => v.x >= 0)).toHaveLength(2);
  expect(lights.voices[7].x).toBe(0.25);
  expect(lights.voices[6].x).toBe(0);
  expect(lights.voices[7].z).toBe(notes[0].x);
  const strength = lights.energy;
  lights.update(notes[1].tick, notes, false);
  expect(lights.energy).toBeLessThan(strength);
  lights.update(notes.at(-1)!.tick + 2 * PPQ, notes, true);
  expect(lights.energy).toBe(0);
  lights.update(0, [], true);
  expect(lights.voices.every((v) => v.x < 0)).toBe(true);
});

it("keeps the destination dark when held and animates the actual final pass", () => {
  const g = start(15);
  const hit = () => {
    const key = g.actors.find((a) => a.gate)!;
    g.aim.act("begin", "mouse", "m", key);
    g.aim.act("end", "mouse", "m", key);
  };
  hit();
  hit();
  g.advance(16.25 * BAR);
  expect(g.holding).toBe(true);
  const rail = g.railTick;
  expect(passage(g)).toMatchObject({ reveal: 0, exit: 0, progress: 2 / 3 });
  hit();
  expect(passage(g).exit).toBeCloseTo(0.25, 1);
  g.advance(16.75 * BAR);
  expect(g.railTick).toBe(rail);
  expect(passage(g).exit).toBeCloseTo(0.75, 1);
  expect(passage(g).reveal).toBeGreaterThan(0.8);
  g.advance(17 * BAR);
  expect(g.sky.scene).toBe("Link");
  expect(passage(g).exit).toBe(0);
});

it("keeps repeated scenery fixed when steering and invalidates the cache for an edited rail", () => {
  const anchors = new Anchors(),
    g = start();
  const first = anchors.at(g, 5);
  g.space.update(2 * BAR, { x: 1, y: -0.5 });
  expect(anchors.at(g, 5)).toBe(first);
  const edit = structuredClone(stage);
  const key = lane(edit, "camera").find((e) => e.tick === 5 * BAR)!;
  key.x += 7;
  expect(anchors.at(new Runner(edit), 5).x).toBeCloseTo(first.x + 7);
});

it("bounds the scenery pool across all presets and keeps Low and reduced effects functional", () => {
  const world = new Lattice();
  let peak = 0;
  for (let bar = 0; bar < 176; bar += 2) {
    const g = start(bar);
    world.update(g, quality, 0.3, [], 0.4);
    peak = Math.max(peak, world.panels.count);
    expect(world.panels.count).toBeGreaterThan(0);
    expect(
      world.panels.instanceMatrix.array.slice(0, 16 * world.panels.count).every(Number.isFinite),
    ).toBe(true);
  }
  expect(peak).toBeLessThan(world.panels.instanceMatrix.count);
  const g = start(76);
  world.update(g, quality, 0, [], 0);
  const full = world.panels.count;
  world.update(g, { level: 0, motion: false, trails: false, flash: false }, 0, [], 0);
  expect(world.panels.count).toBeLessThan(full);
  expect(world.uniforms.motion.value).toBe(0);
  expect(world.uniforms.tail.value).toBe(0);
  expect(world.dust.geometry.drawRange.count).toBeLessThan(3000);
});
