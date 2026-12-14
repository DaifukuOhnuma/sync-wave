import { it, expect } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { readFileSync } from "node:fs";
import { carrier } from "../src/content/carrier";
import { Runner } from "../src/game/runner";
import { BAR } from "../src/core/time";
import { lane } from "../src/content/schema";
import { ASPECT, available } from "../src/input/aim";
const source = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));

it("matches WebGL projection, even on a banked rail with steering and a changing lens", () => {
  let samples = 0;
  for (const bar of [0, 4, 22, 45, 72, 108, 128, 138, 149]) {
    const g = new Runner(source, () => {}, false, BAR * bar);
    g.aim.pos = { x: -0.8, y: 0.6 };
    g.advance((bar + 0.8) * BAR);
    const c = new PerspectiveCamera(g.space.fov, ASPECT, 0.1, 380);
    c.position.copy(g.space.position);
    c.quaternion.copy(g.space.rotation);
    c.updateMatrixWorld(true);
    for (const a of g.actors) {
      if (a.gate || a.beam !== undefined || !available(a)) continue;
      const projected = a.world.clone().project(c);
      expect(a.x).toBeCloseTo(projected.x, 8);
      expect(a.y).toBeCloseTo(projected.y, 8);
      expect(g.space.at(a, a.depth, new Vector3()).distanceTo(a.world)).toBeLessThan(1e-7);
      samples++;
    }
  }
  expect(samples).toBeGreaterThan(30);
});

it("keeps fixed-size meshes and lets focal length alter both position and hit size", () => {
  const shot = (fov: number) => {
    const s = structuredClone(source);
    for (const c of lane(s, "camera")) c.fov = fov;
    const g = new Runner(s);
    return g.actors[2];
  };
  const wide = shot(75),
    normal = shot(50);
  expect(wide.world).toEqual(normal.world);
  expect(wide.size).toBe(normal.size);
  expect(wide.radius).toBeLessThan(normal.radius);
  expect(wide.x / normal.x).toBeCloseTo(wide.radius / normal.radius);
});

it("brings the same phrase forward from depth, then separates into upper and lower passes", () => {
  const g = new Runner(source);
  const a = g.actors[2],
    r = a.radius,
    size = a.size;
  expect(
    Math.max(...g.actors.map((a) => a.depth)) - Math.min(...g.actors.map((a) => a.depth)),
  ).toBeGreaterThan(18);
  g.advance(2.35 * BAR);
  expect(a.size).toBe(size);
  expect(a.radius).toBeGreaterThan(r * 2.4);
  expect(a.y).toBeLessThan(-0.18);
  expect(g.actors[3].y).toBeGreaterThan(0.18);
});
