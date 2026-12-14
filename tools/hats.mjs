// Render both versions of the UI instrument with the same chart, input and mixer.
// The old voice is the portable-stage fallback, not a recording from another run.
import { chromium } from "playwright";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const logs = [];
mkdirSync("work/hats", { recursive: true });
await page.goto((process.argv[2] ?? "http://localhost:4173") + "/?qa");
await page.getByRole("button", { name: "Start", exact: true }).click();
await page.waitForFunction(() => window.qa().mode === "play");
for (const [bar, part] of [
  [0, "line"],
  [72, "mixed"],
  [12, "gate"],
  [0, "fast"],
]) {
  await page.evaluate((bar) => window.seek(bar), bar);
  let before;
  for (const kit of ["tap", "hat"]) {
    const result = await page.evaluate(
      async ({ part, bar, kit }) => {
        const q = window.qa(),
          rate = 48000,
          start = bar * 3840;
        const stage = structuredClone(q.game.stage);
        if (kit === "tap") stage.assets = stage.assets.filter((a) => !a.id.startsWith("Hat"));
        const g = new q.game.constructor(stage, () => {}, false, start);
        const c = new OfflineAudioContext(5, 180000, rate);
        const s = new q.score.constructor(c, g);
        s.bank.buffers = new Map(q.score.bank.buffers);
        const events = [];
        g.respond = (kind, actors, n) => {
          s.respond(kind, actors, n);
          if (kind === "lock" || kind === "release")
            events.push({
              kind,
              n,
              frame: Math.round(c.currentTime * rate),
              ids: actors.map((a) => a.id),
            });
        };
        const merge = c.createChannelMerger(5);
        s.mixer.out.disconnect();
        for (const [node, i] of [
          [s.mixer.out, 0],
          [s.mixer.bus("Music"), 2],
        ]) {
          const split = c.createChannelSplitter(2);
          node.connect(split);
          split.connect(merge, 0, i);
          split.connect(merge, 1, i + 1);
        }
        s.mixer.bus("UI").connect(merge, 0, 4);
        merge.connect(c.destination);
        s.clock.start(0, start);
        s.bar = bar;
        s.arrange(0, true);
        s.pump(start);
        const times = [4, 6, 8, 10, 12, 13, 14, 15];
        const stops = Array.from({ length: 30 }, (_, i) => c.suspend(((i + 1) * 5625) / rate));
        const render = c.startRendering();
        for (let j = 1; j <= stops.length; j++) {
          await stops[j - 1];
          g.advance(s.clock.now(c.currentTime));
          s.pump();
          const move = (action, p) => g.aim.act(action, "mouse", "take", p);
          if (part === "gate") {
            if (j === 4) move("begin", { x: 0, y: 0.08 });
            if (j === 9) move("end");
          } else if (part === "fast") {
            if (j === 4) {
              move("begin", { x: -0.9, y: 0 });
              move("aim", { x: 0.9, y: 0 });
            }
            if (j === 6) move("end");
          } else {
            const i = times.indexOf(j);
            if (i >= 0) {
              const a = g.actors.find((a) => a.i === i);
              move(i ? "aim" : "begin", { x: a.x, y: a.y });
            }
            if (j === 19) move("end");
          }
          await c.resume();
        }
        const pcm = await render;
        const raw = new Float32Array(pcm.length * 5);
        for (let ch = 0; ch < 5; ch++) {
          const x = pcm.getChannelData(ch);
          for (let i = 0; i < pcm.length; i++) raw[5 * i + ch] = x[i];
        }
        const bytes = new Uint8Array(raw.buffer);
        let data = "";
        for (let i = 0; i < bytes.length; i += 24576)
          data += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
        return { data, events, late: s.late, locks: g.maxLocks, volleys: g.volleys };
      },
      { part, bar, kit },
    );
    const { data, ...log } = result;
    console.log(part, kit, log.locks, log.volleys, log.late);
    assert.equal(log.late, 0);
    assert.equal(log.volleys, 1);
    assert.equal(log.locks, part === "gate" ? 3 : 8);
    if (before) assert.deepEqual(before, log);
    before = log;
    writeFileSync("work/hats/" + part + "-" + kit + ".f32", Buffer.from(data, "base64"));
  }
  logs.push({ bar, part, ...before });
}
writeFileSync("work/hats/actions.json", JSON.stringify(logs));
await browser.close();
