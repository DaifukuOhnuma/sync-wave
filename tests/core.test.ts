import { expect, it } from "vitest";
import { BAR, PPQ, Transport, grid, random } from "../src/core/time";
import { project } from "../src/content/project";
import { compile } from "../src/content/schema";
it("has exact boundaries and lookahead grid", () => {
  const t = new Transport(128);
  expect(t.sample(PPQ)).toBe(22500);
  for (let i = 0; i <= 176; i++) {
    expect(t.sample(i * BAR)).toBe(i * 90000);
    expect(t.ticks(t.seconds(i * BAR))).toBe(i * BAR);
  }
  t.start(1.2, 960);
  expect(t.now(1.2)).toBe(960);
  expect(grid(240)).toBe(240);
  expect(grid(241)).toBe(480);
  expect(random(20)()).toBe(random(20)());
});
it("validates and migrates without mutation", () => {
  const a = project();
  expect(compile(JSON.parse(JSON.stringify(compile(a))))).toEqual(compile(a));
  expect(compile({ ...a, schemaVersion: 0 })).toEqual(compile(a));
  for (const bad of [
    { durationTicks: NaN },
    { tempo: [...a.tempo, ...a.tempo] },
    { schemaVersion: 2 },
    { events: [...a.events, a.events[0]] },
    { events: [...a.events, { ...a.events[0], id: "xx", tick: a.durationTicks }] },
  ])
    expect(() => compile({ ...a, ...bad })).toThrow();
});
