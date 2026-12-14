import { expect, it } from "vitest";
import { project, spawn } from "../src/content/project";
import { compile } from "../src/content/schema";
import { BAR } from "../src/core/time";
import { Runner } from "../src/game/runner";
import { Buttons, point, stick } from "../src/input/aim";
function run() {
  const s = project("lab", 10);
  for (let i = 0; i < 5; i++) s.events.push(spawn(i * BAR * 2));
  return new Runner(compile(s));
}
const l = { x: -0.9, y: 0 },
  r = { x: 0.9, y: 0 };
it.each(["mouse", "touch", "pad"] as const)("same swept volley on %s", (device) => {
  const g = run(),
    a = g.aim;
  a.act("begin", device, "1", l);
  a.act("aim", device, "1", r);
  expect(a.locks).toEqual(g.actors.map((a) => a.id));
  a.act("end", "pad", "other");
  expect(g.volleys).toBe(0);
  a.act("aim", device, "1", l);
  expect(a.locks).toHaveLength(8);
  a.act("end", device, "1");
  a.act("end", device, "1");
  expect([g.volleys, g.kills, g.score]).toEqual([1, 8, 2064]);
});
it("checks eligibility at both ends, cancellation never shoots", () => {
  const g = run(),
    a = g.aim;
  g.actors[0].depth = -1;
  g.actors[1].valid = false;
  g.actors[2].depth = 181;
  a.act("begin", "mouse", "m", g.actors[3]);
  expect(a.locks).toHaveLength(1);
  a.act("aim", "mouse", "m", l);
  expect(a.locks).toHaveLength(1);
  a.cancel();
  a.act("end", "mouse", "m");
  a.act("begin", "mouse", "m", g.actors[3]);
  g.actors[3].valid = false;
  a.act("end", "mouse", "m");
  expect(g.volleys).toBe(0);
});
it("maps letterboxing, assist, stick time, deadzone, edges, reconnect and hysteresis", () => {
  expect(point(210, 130, { left: 10, top: 40, width: 400, height: 200 }, -10)).toEqual({ x: 0, y: 0 });
  expect(stick(l, 0.1, 0, 1)).toBe(l);
  const b = new Buttons(),
    v = (n: number) => b.poll([0, 0, 0, 0, 0, 0, 0, n]);
  expect([0.9, 0, 0.4, 0.6, 0.4, 0.2, 0.2].map(v)).toEqual([[], [], [], ["down"], [], ["up"], []]);
  b.reset();
  expect(v(1)).toEqual([]);
  expect(stick(stick(l, 1, 0, 0.1), 1, 0, 0.1).x).toBeCloseTo(stick(l, 1, 0, 0.2).x);
});
it("replays identically at low fps, resolves damage, invincibility, form, drive, retry and both outcomes", () => {
  const g = run(),
    h = run();
  g.advance(BAR * 10);
  for (let i = 1; i <= 600; i++) h.advance((i * BAR) / 60);
  expect([g.result, h.result, g.lives, g.time]).toEqual(["lost", "lost", 0, h.time]);
  const j = run();
  j.hurt();
  j.hurt();
  expect(j.lives).toBe(2);
  j.updateSync(75);
  j.updateSync(-5);
  expect(j.form).toBe(2);
  j.charge = 100;
  expect(j.drive()).toBeTruthy();
  expect(j.drive()).toBeFalsy();
  for (let i = 0; i < 10; i++) {
    j.advance(i * BAR);
    j.fire(j.actors.map((a) => a.id));
  }
  j.advance(BAR * 10);
  expect(j.result).toBe("clear");
  expect(run().lives).toBe(3);
});
it("sorts by first intersection, excludes fully hidden actors and keeps the nearest eight", () => {
  const g = run();
  for (const [i, t] of g.actors.entries()) {
    t.x = -0.7 + i * 0.16;
    t.depth = 20;
    t.radius = 0.046;
  }
  g.actors[0].x = g.actors[1].x;
  g.actors[0].depth = 22;
  const last = g.add({ ...g.actors[0].wave, id: "new" }, 1);
  last.x = 0.7;
  last.y = 0;
  const overflow = g.add({ ...last.wave, id: "more" }, 1);
  overflow.x = 0.84;
  overflow.y = 0;
  g.aim.act("begin", "mouse", "a", l);
  g.aim.act("aim", "mouse", "a", r);
  expect(g.aim.locks).toEqual(g.actors.slice(1, 9).map((a) => a.id));
});
it("holds RB/menu until a fresh edge and rejects a held RT after a reconnect", () => {
  const b = new Buttons();
  const poll = (rb: number, rt: number, start: number) => b.poll([0, 0, 0, 0, 0, rb, 0, rt, 0, start]);
  poll(0, 0, 0);
  expect(poll(1, 0.65, 1)).toEqual(["drive", "down", "pause"]);
  expect(poll(1, 0.42, 1)).toEqual([]);
  b.reset();
  expect(poll(0, 1, 0)).toEqual([]);
  expect(poll(0, 0, 0)).toEqual([]);
  expect(poll(0, 0.61, 0)).toEqual(["down"]);
});
