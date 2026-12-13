import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { it, expect } from "vitest";
import { compile, lane } from "../src/content/schema";
import { project } from "../src/content/project";
import { notes, pitch, withMusic } from "../src/audio/score";
import { shoulder } from "../src/audio/mixer";
import { BAR } from "../src/core/time";
const s = compile(
  withMusic(project("Carrier", 176), JSON.parse(readFileSync("public/session.json", "utf8"))),
);
it("ships aligned independent sections with matching hashes", () => {
  expect(s.tracks).toHaveLength(8);
  for (const a of s.assets) {
    expect(
      createHash("sha256")
        .update(readFileSync("public/" + a.path))
        .digest("hex"),
    ).toBe(a.sha256);
    if (a.kind === "stem") expect(a.frames - a.tail).toBe(720000);
  }
  expect(lane(s, "harmony")).toHaveLength(88);
});
it("plays in the destination harmony and bounds the bus", () => {
  const chords = lane(s, "harmony");
  const events = notes(4 * BAR - 282, ["Pulse", "Orbit", "Echo"], chords, 2);
  expect(events[1].tick).toBe(4 * BAR);
  expect(events[1].chord).toEqual(chords[2]);
  for (const h of chords)
    for (let i = 0; i < 8; i++) expect(Math.abs(pitch(h, i, 60) - 60)).toBeLessThanOrEqual(6);
  expect(shoulder(-10)).toBeGreaterThan(-0.89);
  expect(shoulder(30)).toBeLessThan(0.89);
});
