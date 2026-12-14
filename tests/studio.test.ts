import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { zipSync } from "fflate";
import { compile, lane } from "../src/content/schema";
import { carrier } from "../src/content/carrier";
import { History, sample, warnings } from "../src/studio/model";
import { checkWav } from "../src/audio/bank";
import { unpack } from "../src/studio/io";
const s = carrier(JSON.parse(readFileSync("public/session.json", "utf8")));
it("preserves contracts through undo and redo and reports stale tempo", () => {
  const h = new History(sample(s));
  h.change((v) => {
    v.stage.tempo[0].bpm = 112;
  });
  expect(warnings(h.state.stage).join()).toContain("BPM");
  h.undo();
  expect(warnings(h.state.stage)).toHaveLength(0);
  h.undo(true);
  expect(h.state.stage.tempo[0].bpm).toBe(112);
  expect(s.tempo[0].bpm).toBe(128);
});
it("rejects missing links, executable data and non-local URLs", () => {
  const a = structuredClone(s);
  lane(a, "clip")[0].asset = "ghost";
  expect(() => compile(a)).toThrow(/参照/);
  expect(() => compile({ ...s, execute: "script" })).toThrow();
  a.assets[0].path = "https://example.org/file.wav";
  expect(() => compile(a)).toThrow(/path/);
});
it("bounds archives before decompression and rejects broken PCM", async () => {
  for (const name of ["../escape", "/etc/path", "audio/../../q", "audio/a.exe", "audio/a.wav"]) {
    const data = new Uint8Array(
      zipSync({ [name]: new Uint8Array(5000) }, { level: name.endsWith(".wav") ? 9 : 0 }),
    );
    await expect(unpack(new Blob([data]))).rejects.toThrow();
  }
  await expect(unpack({ size: 512 * 1024 ** 2 } as Blob)).rejects.toThrow();
  expect(() => checkWav(new ArrayBuffer(50))).toThrow();
  const buf = new Uint8Array(readFileSync("public/audio/Workshop.wav"));
  expect(checkWav(buf.buffer).frames).toBe(180000);
  expect(() => checkWav(buf.buffer.slice(0, -2))).toThrow();
});
