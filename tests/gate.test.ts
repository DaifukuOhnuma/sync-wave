import { it, expect } from "vitest";
import { carrier } from "../src/content/carrier";
import { BAR, PPQ } from "../src/core/time";
import { Runner } from "../src/game/runner";
import { compile, lane } from "../src/content/schema";
import { keyFor } from "../src/audio/lead";
import { readFileSync } from "node:fs";

const stage = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
const begin = (at = 12) => new Runner(stage, () => {}, false, at * BAR);
function hit(g: Runner) {
  const a = g.actors.find((a) => a.gate)!;
  g.aim.act("begin", "touch", "t", a);
  g.aim.act("end", "touch", "t", a);
}
it("requires separate manual hits and never charges from overdrive or a cancelled input", () => {
  const g = begin();
  const gate = g.gate!;
  const key = g.actors.find((a) => a.gate)!;
  g.charge = 100;
  g.drive();
  g.aim.act("begin", "touch", "t", key);
  g.advance(13 * BAR);
  expect(g.aim.count(key.id)).toBe(1);
  g.aim.cancel();
  expect(gate.hits).toBe(0);
  const degrees = [];
  for (let i = 0; i < 3; i++) {
    degrees.push(keyFor(key, g.tick).degree);
    hit(g);
    expect(gate.hits).toBe(i + 1);
  }
  expect(degrees).toEqual([0, 2, 4]);
  expect(gate.ready).toBe(true);
  expect(g.song.id).toBe("s0");
  g.advance(16 * BAR);
  expect(g.song.id).toBe("s1");
  expect(g.sky.id).toBe("v1");
  expect(g.gate).toBeUndefined();
  expect(g.route.end).toBe(176 * BAR);
});
it("repeats only the backing, preserves progress and resumes combat on a downbeat", () => {
  const g = begin(15);
  hit(g);
  hit(g);
  const n = g.spawned;
  g.advance(17 * BAR + PPQ);
  expect([g.holding, g.song.id, g.sky.id, g.gate?.hits, g.spawned, g.actors.length]).toEqual([
    true,
    "s0",
    "v0",
    2,
    n,
    1,
  ]);
  expect(g.playTick - g.tick).toBeCloseTo(2 * BAR);
  hit(g);
  g.advance(18 * BAR);
  expect(g.song.id).toBe("s1");
  expect(g.tick).toBe(16 * BAR);
  expect(g.holding).toBe(false);
  expect(g.route.end).toBe(178 * BAR);
  expect(g.actors).toHaveLength(8);
  g.immune = 1000;
  g.advance(38 * BAR + PPQ);
  expect(g.gate?.section.id).toBe("s2");
});
it("does not replay missed gates on seek or stop the guide, and never advances on timeout", () => {
  const g = begin();
  g.advance(22 * BAR);
  expect([g.result, g.gate?.repeats, g.song.id]).toEqual(["lost", 4, "s0"]);
  const p = new Runner(stage, () => {}, true, 12 * BAR);
  p.advance(16.5 * BAR);
  expect([p.gate, p.song.id]).toEqual([undefined, "s1"]);
  expect(begin(16).gate).toBeUndefined();
  expect(begin(126).gate?.section.gateHits).toBe(5);
});
it.each(["mouse", "touch", "pad"] as const)(
  "reserves exactly the remaining hits on a moving Prism with %s",
  (device) => {
    const start = 42.25 * BAR;
    for (const remaining of [2, 1]) {
      const g = begin(42.25);
      const enemy = g.actors.find((a) => a.family === "Prism" && a.hp === 2 && a.valid)!;
      const point = () => ({ x: enemy.x, y: enemy.y });
      if (remaining === 1) {
        g.aim.act("begin", device, "test", point());
        g.aim.act("end", device, "test", point());
      }
      g.aim.act("begin", device, "test", point());
      for (let i = 0; i <= 8; i++) {
        g.advance(start + (i * PPQ) / 4);
        g.aim.act("aim", device, "test", point());
        expect(g.aim.count(enemy.id)).toBe(i === 0 ? 1 : remaining);
      }
      expect([g.volleys, enemy.hp]).toEqual([2 - remaining, remaining]);
      g.aim.act("end", device, "test", point());
      expect([g.volleys, enemy.hp, g.kills]).toEqual([3 - remaining, 0, 1]);
    }
  },
);
it("validates gate spacing, hit limits and safe v1 defaults", () => {
  const copy = structuredClone(stage);
  const list = lane(copy, "section");
  list[1].gateHits = 9;
  expect(() => compile(copy)).toThrow();
  list[1].gateHits = 3;
  list[1].tick = 3 * BAR;
  expect(() => compile(copy)).toThrow(/ゲート/);
  list[1].tick = 16 * BAR;
  for (const s of list) Reflect.deleteProperty(s, "gateHits");
  expect(lane(compile(copy), "section").every((s) => s.gateHits === 0)).toBe(true);
});
