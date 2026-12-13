// Short, isolated game runs. Leave other captures and tests stopped while sampling.
import { chromium } from "playwright";
import { existsSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const rows = [],
  issues = [];
try {
  for (const [width, height, touch] of [
    [640, 360, false],
    [854, 480, true],
    [1920, 1080, false],
  ]) {
    if (process.argv[3] && Number(process.argv[3]) !== width) continue;
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
    });
    page.on("pageerror", (e) => issues.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") issues.push(m.text());
    });
    await page.goto((process.argv[2] ?? "http://127.0.0.1:4173") + "/?qa");
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.waitForFunction(() => window.qa().mode === "play");
    console.log("starting", width);
    const sample = await page.evaluate(async () => {
      window.pilot("normal");
      await window.seek(11);
      const { view, game: g, score: s, frames, quality } = window.qa();
      const base = view.draw.bind(view);
      return new Promise((resolve, reject) => {
        const samples = [];
        const timeout = setTimeout(() => {
          view.draw = base;
          reject(
            Error(
              JSON.stringify([
                window.qa().mode,
                g.time,
                g.result,
                frames.length,
                s.stopped,
                document.body.innerText.slice(-280),
              ]),
            ),
          );
        }, 22500);
        view.draw = (run) => {
          base(run);
          if (run.time >= 22.5)
            samples.push([
              frames.at(-1),
              view.canvas.width,
              view.gl.info.render.calls,
              view.field.lattice.crossing.rush,
            ]);
          if (run.time >= 31.875 || run.result) {
            clearTimeout(timeout);
            view.draw = base;
            const sorted = samples.map((q) => q[0]).sort((a, b) => a - b);
            const widths = samples.map((q) => q[1]);
            const fixed = (x) => Math.round(x * 100) / 100;
            resolve({
              level: quality.level,
              dpr: devicePixelRatio,
              firstBar: 12,
              end: run.time,
              internalWidth: [Math.min(...widths), Math.max(...widths)],
              frames: samples.length,
              fps: fixed((1000 * sorted.length) / sorted.reduce((a, b) => a + b, 0)),
              p95: fixed(sorted[Math.floor(sorted.length * 0.95)]),
              p99: fixed(sorted[Math.floor(sorted.length * 0.99)]),
              maxCalls: Math.max(...samples.map((q) => q[2])),
              peak: fixed(Math.max(...samples.map((q) => q[3]))),
              song: g.song.id,
              late: s.late,
              hits: g.route.gates[0].hits,
              sweeps: [...s.scheduled].filter((k) => k.startsWith("swell:")).length,
              error: view.gl.getContext().getError(),
            });
          }
        };
      });
    });
    console.log(width, sample);
    rows.push({ width, height, touch, ...sample });
    assert.equal(sample.sweeps, 2);
    assert.equal(sample.song, "s1");
    assert.equal(sample.error, 0);
    await page.close();
  }
  assert.deepEqual(issues, []);
  writeFileSync(
    process.argv[3] ? "work/isolated-" + process.argv[3] + ".json" : "docs/qa/m1/approach.json",
    JSON.stringify({ browser: browser.version(), rows }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
