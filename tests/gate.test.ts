import { it, expect } from "vitest";
import { carrier } from "../src/content/carrier";
import { spawn } from "../src/content/project";
import { BAR, PPQ, STEP } from "../src/core/time";
import { Runner } from "../src/game/runner";
import { compile, lane } from "../src/content/schema";
import { type Key, keyFor } from "../src/audio/lead";
import { readFileSync } from "node:fs";

const stage = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
const begin = (at = 12) => new Runner(stage, () => {}, false, at * BAR);
function hit(g: Runner) {
  const a = g.actors.find((a) => a.gate)!;
  g.aim.act("begin", "touch", "t", a);
  g.aim.act("end", "touch", "t", a);
}
it("allows separate taps and never charges from overdrive or a cancelled full lock", () => {
  const g = begin();
  const gate = g.gate!;
  const key = g.actors.find((a) => a.gate)!;
  g.charge = 100;
  g.drive();
  g.aim.act("begin", "touch", "t", key);
  g.advance(13 * BAR);
  expect(g.aim.count(key.id)).toBe(3);
  g.aim.cancel();
  expect([g.gateLocks, gate.hits, g.volleys]).toEqual([0, 0, 0]);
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
it.each(["mouse", "touch", "pad"] as const)(
  "locks and opens each CARRIER gate in one volley on %s",
  (device) => {
    for (const section of lane(stage, "section").filter((s) => s.gateHits)) {
      const start = section.tick - 4 * BAR;
      const g = begin(start / BAR);
      const gate = g.gate!;
      const count = section.gateHits;
      const pos = { x: 0, y: 0.08 };
      let opens = 0;
      const keys: Key[] = [];
      g.respond = (event, actors) => {
        if (event === "open") opens++;
        if (event === "lock" && actors[0].gate) keys.push(keyFor(actors[0], g.aim.tick, keys));
      };
      g.aim.act("begin", device, "p", pos);
      for (let i = 1; i <= count; i++) {
        g.advance(start + i * STEP - 1);
        expect(g.gateLocks).toBe(i);
        g.advance(start + i * STEP);
        expect(g.gateLocks).toBe(Math.min(i + 1, count));
      }
      expect([gate.hits, gate.ready, g.volleys, opens]).toEqual([0, false, 0, 0]);
      expect(keys.map((k) => k.degree)).toEqual([0, 2, 4, 5, 7].slice(0, count));
      g.aim.act("end", device, "p");
      g.aim.act("end", device, "p");
      expect([gate.hits, gate.ready, g.volleys, opens, g.gateLocks]).toEqual([count, true, 1, 1, 0]);
      expect(g.song.id).not.toBe(section.id);
      g.immune = 1000;
      g.advance(section.tick);
      expect(g.song.id).toBe(section.id);
    }
  },
);
it("resumes the gate melody from the confirmed hits, even across a backing repeat", () => {
  const g = begin(15),
    pos = { x: 0, y: 0.08 };
  hit(g);
  const keys: Key[] = [];
  g.respond = (event, actors) => {
    if (event === "lock" && actors[0].gate) keys.push(keyFor(actors[0], g.aim.tick, keys));
  };
  g.advance(16 * BAR - STEP / 2);
  g.aim.act("begin", "touch", "t", pos);
  g.advance(16 * BAR + STEP);
  expect([g.holding, g.gate?.hits, g.gateLocks]).toEqual([true, 1, 2]);
  expect(keys.map((k) => k.degree)).toEqual([2, 4]);
  g.aim.act("end", "touch", "t");
  expect([g.gate?.hits, g.gate?.ready, g.volleys]).toEqual([3, true, 2]);
  g.advance(17 * BAR);
  expect(g.song.id).toBe("s1");
});
it("shares the eight slots with enemies and carries remaining hits to a second volley", () => {
  const copy = structuredClone(stage);
  lane(copy, "section")[1].gateHits = 8;
  // A Studio chart may put targets beside the gate even though CARRIER leaves it clear.
  copy.events.push({ ...spawn(12 * BAR), count: 1, x: -0.6, attack: "none" });
  const g = new Runner(compile(copy), () => {}, false, 12 * BAR);
  const other = g.actors.find((a) => !a.gate && a.born === 12 * BAR)!;
  const p = { x: 0, y: 0.08 };
  g.aim.act("begin", "mouse", "m", { x: other.x, y: other.y });
  g.aim.act("aim", "mouse", "m", p);
  g.advance(13 * BAR);
  expect(g.aim.locks).toHaveLength(8);
  expect(g.aim.count(other.id)).toBe(1);
  const n = g.gateLocks;
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(8);
  g.aim.act("end", "mouse", "m", p);
  expect(g.gate?.remaining).toBe(8 - n);
  g.aim.act("begin", "mouse", "m", p);
  g.advance(13 * BAR + 8 * STEP);
  expect(g.gateLocks).toBe(8 - n);
  g.aim.act("end", "mouse", "m", p);
  expect([g.gate?.hits, g.gate?.ready, g.volleys]).toEqual([8, true, 2]);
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
