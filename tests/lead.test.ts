import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { carrier } from "../src/content/carrier";
import { lane } from "../src/content/schema";
import { Runner } from "../src/game/runner";
import { active, BAR, STEP } from "../src/core/time";
import { keyFor, stroke, zone, keyboard, hullPitch } from "../src/audio/lead";

const s = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
const g = new Runner(s);
const keys = g.actors.map((a) => keyFor(a, 0));
const opening = [62, 65, 69, 72, 74, 76, 77, 81];

it("puts the printed leads on guide tracks and leaves the groove to the band", () => {
  expect(s.tracks.filter((t) => t.variation === "guide").map((t) => t.id)).toEqual(["Motif", "Prism"]);
  expect(s.tracks.filter((t) => t.variation === "base").map((t) => t.id)).toEqual([
    "Drums",
    "Percussion",
    "Bass",
    "Harmony",
    "Atmosphere",
  ]);
  expect(
    lane(s, "spawn")
      .slice(0, 2)
      .map((w) => [w.tick / BAR, w.path, w.count]),
  ).toEqual([
    [0, "Line", 8],
    [4, "Return", 8],
  ]);
});
it("plays the eight keys in capture order, with identical pitches for split gestures", () => {
  const play = (notes: typeof keys) => stroke(1, notes, g.chords, 0, false).map((n) => n.pitch);
  expect(play(keys)).toEqual(opening);
  expect(play([...keys].reverse())).toEqual([...opening].reverse());
  expect(keys.flatMap((k) => play([k]))).toEqual(opening);
  expect(play([])).toEqual([]);
  expect(play([keys[5], keys[0], keys[3]])).toEqual([76, 62, 72]);
});
it("keeps a deliberate break in the sweep, caps rests and respects the authored note limit", () => {
  const withGaps = keys.map((k, i) => ({ ...k, captured: Math.floor(i / 2) * STEP * 3 }));
  expect(stroke(0, withGaps, g.chords, 0, false).map((n) => n.tick / STEP)).toEqual([
    0, 1, 3, 4, 6, 7, 8, 9,
  ]);
  expect(stroke(0, keys, [{ ...g.chords[0], density: 3 }], 1, false)).toHaveLength(3);
});
it("retunes across a chord boundary and chooses in-range multisamples in every section", () => {
  for (const chord of g.chords) {
    const degrees = keyboard(chord);
    expect(degrees).toHaveLength(8);
    for (const pitch of degrees) {
      expect(chord.notes.map((n) => n % 12)).toContain(pitch % 12);
      for (const name of ["Tine", "Wire", "Bow", "Flare"]) {
        const a = zone(s.assets, name, pitch)!;
        expect(Math.abs(a.root! - pitch)).toBeLessThanOrEqual(4);
      }
    }
    const run = stroke(chord.tick + 2 * BAR - STEP * 2 - 1, keys, g.chords, 2, true);
    for (const n of run)
      expect(active(g.chords, n.tick).notes.map((i) => i % 12)).toContain(n.pitch % 12);
  }
});
it("distinguishes a steady slow trace from a pause after the fourth key", () => {
  const play = (pause: number) =>
    stroke(
      0,
      keys.map((key, i) => ({
        ...key,
        captured: STEP * (2 * i + (i >= 4 ? pause : 0)),
      })),
      g.chords,
      0,
      false,
    );
  expect(play(0).map((n) => n.tick / STEP)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(play(2).map((n) => n.tick / STEP)).toEqual([0, 1, 2, 3, 5, 6, 7, 8]);
  for (const n of play(2)) {
    const body = hullPitch(n);
    expect(body % 12).toBe(n.pitch % 12);
    expect(Math.abs(zone(s.assets, "Hull", body)!.root! - body)).toBeLessThanOrEqual(3);
  }
});
it("maps simultaneous captures to sixteenths with a bounded wait, independent of input device", () => {
  const takes = [];
  for (const device of ["touch", "pad", "mouse"] as const) {
    const notes: number[] = [];
    const game = new Runner(s, (kind, actors) => {
      if (kind === "release")
        for (const n of stroke(
          13,
          actors.map((a) => keyFor(a, 0)),
          g.chords,
          0,
          false,
        ))
          notes.push(n.pitch);
    });
    game.aim.act("begin", device, "hand", { x: 0.9, y: 0 });
    game.aim.act("end", device, "hand", { x: -0.9, y: 0 });
    takes.push(notes);
  }
  expect(takes).toEqual(Array.from({ length: 3 }, () => [...opening].reverse()));
  for (let t = 0; t < STEP; t++)
    expect(g.clock.seconds(stroke(t, keys, g.chords, 0, false)[0].tick - t)).toBeLessThan(0.118);
});
