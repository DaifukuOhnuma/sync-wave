import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
import { Runner } from "../src/game/runner";
import { carrier } from "../src/content/carrier";
import { lane } from "../src/content/schema";
import { BAR } from "../src/core/time";
import { available } from "../src/input/aim";
import { keyFor } from "../src/audio/lead";
import { pose } from "../src/game/space";
const stage = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
it("gives every incoming member a readable targeting window during the new rail moves", () => {
  for (const reduced of [false, true]) {
    const missed: string[] = [];
    for (const wave of lane(stage, "spawn")) {
      const g = new Runner(stage, () => {}, true, wave.tick);
      g.space.motion = !reduced;
      const seen = new Array(wave.count).fill(0);
      for (
        let tick = wave.tick;
        tick < wave.tick + wave.duration + wave.interval * (wave.count - 1);
        tick += BAR / 32
      ) {
        g.advance(tick);
        for (const a of g.actors)
          if (
            a.wave === wave &&
            !a.bolt &&
            a.beam === undefined &&
            available(a) &&
            Math.abs(a.y) < 0.92 &&
            Math.abs(a.x) < 0.96
          )
            seen[a.i]++;
      }
      if (Math.min(...seen) < 16) missed.push([wave.tick / BAR, wave.path, seen.join("-")].join(" "));
    }
    expect(missed).toEqual([]);
  }
});
it("keeps the right-to-left return playable in one stroke, with falling pitches", () => {
  const g = new Runner(stage, () => {}, false, 4 * BAR);
  expect(g.actors).toHaveLength(1);
  expect(g.actors[0].x).toBeGreaterThan(0.4);
  g.advance(4.43 * BAR);
  const y = g.actors[3].y;
  g.aim.act("begin", "mouse", "m", { x: 0.91, y });
  g.aim.act("aim", "mouse", "m", { x: -0.91, y });
  expect(g.aim.locks.map((id) => keyFor(g.actors.find((a) => a.id === id)!, 0).degree)).toEqual([
    7, 6, 5, 4, 3, 2, 1, 0,
  ]);
});
it("flies continuously forward through the last key and banks less with reduced motion", () => {
  const keys = lane(stage, "camera");
  let z = 1;
  for (let i = 0; i < 175 * 32; i++) {
    const p = pose(keys, (BAR * i) / 32);
    expect(p.z).toBeLessThan(z);
    z = p.z;
  }
  const g = new Runner(stage, () => {}, false, 87 * BAR);
  const full = g.space.rotation.angleTo(g.space.rotation.clone().identity());
  g.space.motion = false;
  g.space.update(g.tick, g.ship);
  expect(g.space.rotation.angleTo(g.space.rotation.clone().identity())).toBeLessThan(full / 2);
});
