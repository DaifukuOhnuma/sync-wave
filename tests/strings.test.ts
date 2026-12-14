import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { carrier } from "../src/content/carrier";
import { PPQ, STEP } from "../src/core/time";
import { keyFor, stroke } from "../src/audio/lead";
import { Runner } from "../src/game/runner";
import { Strings } from "../src/render/strings";

const stage = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
const full = { level: 1, flash: true, trails: true, motion: true };
it("discards held strings on cancel without a shot and never rings a queued note early", () => {
  const g = new Runner(stage),
    strands = new Strings();
  const keys = g.actors.map((a) => ({ ...keyFor(a, 0), depth: a.depth }));
  const sweep = () => {
    g.aim.act("begin", "mouse", "p", { x: -0.9, y: 0 });
    g.aim.act("aim", "mouse", "p", { x: 0.9, y: 0 });
  };
  sweep();
  strands.update(g, [], full);
  expect([strands.held, strands.ringing, g.kills]).toEqual([8, 0, 0]);
  g.aim.cancel();
  strands.update(g, [], full);
  expect([strands.visible, g.volleys]).toEqual([false, 0]);
  sweep();
  g.aim.act("end", "mouse", "p");
  const notes = stroke(STEP, keys, g.chords, 0, false);
  strands.update(g, notes, full);
  expect([strands.held, strands.ringing, g.kills, g.volleys]).toEqual([0, 0, 8, 1]);
  for (const [steps, count] of [
    [1.1, 1],
    [3.25, 3],
    [5.25, 4],
    [11.9, 1],
    [12.25, 0],
  ]) {
    g.advance(STEP * steps);
    strands.update(g, notes, full);
    expect(strands.ringing).toBe(count);
    expect(strands.visible).toBe(count > 0);
    expect(strands.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
  }
});
it("does not leave a plume on a muted, dropped or interrupted step", () => {
  const g = new Runner(stage),
    strands = new Strings();
  const notes = stroke(
    PPQ,
    g.actors.map((a) => keyFor(a, 0)),
    g.chords,
    0,
    false,
  );
  g.advance(PPQ + STEP * 0.3);
  strands.update(g, notes, full);
  expect(strands.ringing).toBe(1);
  for (const opts of [
    { ...full, motion: false },
    { ...full, trails: false },
  ]) {
    strands.update(g, notes, opts);
    expect(strands.visible).toBe(false);
  }
  strands.update(g, [], full);
  expect(strands.ringing).toBe(0);
  expect(strands.geometry.drawRange.count).toBe(0);
});
