import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { carrier } from "../src/content/carrier";
import { project, spawn } from "../src/content/project";
import { compile } from "../src/content/schema";
import { BAR, STEP } from "../src/core/time";
import { Runner, type Actor } from "../src/game/runner";
import { keyFor, type Key, stroke } from "../src/audio/lead";

const s = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
const point = (a: Actor) => ({ x: a.x, y: a.y });
function lab(hp: number, bpm = 128) {
  const stage = project("hold", 8);
  stage.tempo[0].bpm = bpm;
  stage.events.push({ ...spawn(0), count: 1, hp, duration: BAR * 4, attack: "none" });
  return new Runner(compile(stage));
}

it.each([64, 128, 220])(
  "measures full sixteenths at %i BPM from contact, including skipped frames",
  (bpm) => {
    const take = (slow: boolean) => {
      const g = lab(5, bpm);
      const a = g.actors[0];
      const t = STEP - 2;
      g.advance(t);
      g.aim.act("begin", "pad", "p", point(a));
      const held = () => g.aim.count(a.id);
      g.advance(t + STEP - 1);
      for (let i = 0; i < 120; i++) g.aim.act("aim", "pad", "p", point(a));
      expect(held()).toBe(1);
      g.advance(t + STEP);
      expect(held()).toBe(2);
      if (!slow) for (let k = STEP; k < 4 * STEP; k += 10) g.advance(t + k);
      g.advance(t + 4 * STEP);
      expect(held()).toBe(5);
      expect([g.volleys, a.hp, g.kills]).toEqual([0, 5, 0]);
      g.aim.act("end", "pad", "p");
      const rays = g.fx.filter((f) => f.kind === "ray");
      expect(new Set(rays.map((f) => f.fan)).size).toBe(5);
      expect([g.volleys, a.hp, g.kills, g.combo]).toEqual([1, 0, 1, 1]);
      return [g.score, g.sync, g.maxLocks];
    };
    expect(take(true)).toEqual(take(false));
  },
);
it("retains earned slots but restarts timing after leaving, crossing and re-entering", () => {
  const g = lab(4),
    a = g.actors[0],
    aim = g.aim;
  const left = { x: -0.9, y: 0 },
    right = { x: 0.9, y: 0 };
  aim.act("begin", "mouse", "m", left);
  aim.act("aim", "mouse", "m", right);
  g.advance(3 * STEP);
  expect(aim.count(a.id)).toBe(1);
  aim.act("aim", "mouse", "m", point(a));
  g.advance(3.9 * STEP);
  aim.act("aim", "mouse", "m", left);
  aim.act("aim", "mouse", "m", point(a));
  g.advance(4.89 * STEP);
  expect(aim.count(a.id)).toBe(1);
  g.advance(4.9 * STEP);
  expect(aim.count(a.id)).toBe(2);
  aim.act("cancel", "mouse", "m");
  aim.act("end", "mouse", "m");
  g.advance(6 * STEP);
  aim.act("begin", "touch", "t", point(a));
  expect([aim.locks.length, g.volleys, a.hp]).toEqual([1, 0, 4]);
});
it("preserves interleaved order and trims hits when HP or eligibility changes before release", () => {
  const g = lab(3),
    a = g.actors[0],
    aim = g.aim;
  const b = g.add({ ...a.wave, id: "b", hp: 1, x: 0.5 }, 0);
  aim.act("begin", "mouse", "m", point(a));
  aim.act("aim", "mouse", "m", point(b));
  aim.act("aim", "mouse", "m", point(a));
  g.advance(2 * STEP);
  expect(aim.locks).toEqual([a.id, b.id, a.id, a.id]);
  g.damage(a, 2, 1);
  b.valid = false;
  const hit: string[] = [];
  g.respond = (k, list) => {
    if (k === "release") hit.push(...list.map((t) => t.id));
  };
  aim.act("end", "mouse", "m");
  expect(hit).toEqual([a.id]);
  expect([g.volleys, g.kills, g.combo, b.hp]).toEqual([1, 1, 1, 1]);
});
it("shares eight slots across targets and never rewards redundant damage", () => {
  const g = lab(10),
    a = g.actors[0],
    aim = g.aim;
  const b = g.add({ ...a.wave, id: "b", hp: 1, x: 0.5 }, 0);
  aim.act("begin", "touch", "t", point(b));
  aim.act("aim", "touch", "t", point(a));
  g.advance(STEP * 10);
  expect(aim.locks).toEqual([b.id, ...Array(7).fill(a.id)]);
  aim.act("end", "touch", "t");
  expect([a.hp, b.hp, g.volleys]).toEqual([3, 0, 1]);
  g.fire(Array(8).fill(a.id));
  expect([a.hp, g.kills, g.fx.filter((f) => f.kind === "ray").length]).toEqual([0, 2, 11]);
});
it("drops every slot when a shield closes", () => {
  const g = new Runner(s, () => {}, false, BAR * 138);
  const part = g.actors.find((a) => a.phase)!;
  g.aim.act("begin", "mouse", "m", point(part));
  for (let i = 1; i <= 18; i++) {
    g.advance(BAR * 138 + i * STEP);
    g.aim.act("aim", "mouse", "m", point(part));
    if (i === 3) expect(g.aim.count(part.id)).toBe(4);
  }
  expect(part.valid).toBe(false);
  expect(g.aim.count(part.id)).toBe(0);
  g.aim.act("end", "mouse", "m");
  expect(part.hp).toBe(4);
});
it("finishes the exposed ten-hit core with 8 + 2 and continues the melody", () => {
  const g = new Runner(s, () => {}, false, BAR * 148);
  const core = g.actors.find((a) => a.phase)!;
  const notes: number[] = [];
  let keys: Key[] = [];
  g.respond = (event, actors) => {
    if (event === "lock" && actors[0] === core) keys.push(keyFor(core, g.aim.tick, keys));
    if (event === "release") {
      const phrase = stroke(g.playTick, keys, g.chords, 0, true);
      notes.push(...phrase.map((n) => n.degree));
      keys = [];
    }
  };
  for (const count of [8, 2]) {
    g.aim.act("begin", "mouse", "m", point(core));
    const start = g.aim.tick;
    for (let i = 1; i <= count; i++) {
      g.advance(start + i * STEP);
      g.aim.act("aim", "mouse", "m", point(core));
    }
    expect(g.aim.count(core.id)).toBe(count);
    g.aim.act("end", "mouse", "m");
    expect(core.hp).toBe(count === 8 ? 2 : 0);
  }
  expect(notes).toEqual([0, 3, 4, 2, 5, 4, 6, 3, 5, 7]);
  expect([g.victory, g.volleys, g.kills]).toEqual([true, 2, 1]);
});
