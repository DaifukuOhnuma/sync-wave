import { chromium } from "playwright";
import { writeFileSync, existsSync } from "node:fs";
import { strict as assert } from "node:assert";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
});
const results = [];
for (const [width, height, deviceScaleFactor, hasTouch] of [
  [1920, 1080, 1, false],
  [844, 390, 2, true],
]) {
  const p = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor,
    hasTouch,
    isMobile: hasTouch,
  });
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto((process.argv[2] ?? "http://localhost:4173") + "/?qa");
  const shot = async (id) => p.screenshot({ path: "docs/qa/m1/screens/" + id + ".png", scale: "css" });
  await p.waitForTimeout(550);
  if (!hasTouch) await shot("title");
  else await shot("touch-title");
  await p.getByRole("button", { name: "Start", exact: true }).click();
  await p.waitForFunction(() => window.qa().mode === "play");
  await p.evaluate(() => window.seek(72));
  const info = await p.evaluate(async () => {
    const { score, view, game, frames, quality } = window.qa();
    const gl = view.gl.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const driver = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const logs = [],
      start = performance.now();
    while (performance.now() - start < 11500) {
      await new Promise((r) => setTimeout(r, 450));
      logs.push({
        width: view.canvas.width,
        calls: view.gl.info.render.calls,
        points: view.gl.info.render.points,
        voices: score.voices.size,
        nodes: score.nodes.size,
        heap: performance.memory?.usedJSHeapSize,
        samplePeak: score.mixer.peak("Master"),
      });
    }
    const sorted = frames.slice(2).sort((a, b) => a - b);
    return {
      quality: quality.level,
      driver,
      sampleRate: score.c.sampleRate,
      baseLatency: score.c.baseLatency,
      outputLatency: score.c.outputLatency,
      peakBytes: score.peakBytes,
      result: game.result,
      late: score.late,
      frames: sorted.length,
      fps: (1000 * sorted.length) / sorted.reduce((a, b) => a + b, 0),
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)],
      logs,
    };
  });
  console.log(width, info.driver, info.fps, info.p95);
  await p.evaluate(() => window.seek(72));
  await p.waitForTimeout(500);
  if (hasTouch) await shot("touch");
  const pause = [];
  for (let i = 0; i < 3; i++) {
    const t = await p.evaluate(() => {
      window.old = window.qa().score;
      return window.read().tick;
    });
    if (hasTouch) await p.locator(".od").tap();
    else if (i === 0) await p.keyboard.press("Space");
    else await p.locator("#scene").click({ button: "right" });
    const od = await p.evaluate(() => window.read().driving);
    if (i === 0) assert(od);
    await p.getByRole("button", { name: "Pause" }).click();
    const tick = await p.evaluate(() => window.read().tick);
    await p.waitForTimeout(240);
    const frozen = await p.evaluate(() => ({
      tick: window.read().tick,
      nodes: window.old.nodes.size,
      bytes: window.old.bank.bytes,
      voices: window.old.voices.size,
    }));
    assert(tick === frozen.tick && !frozen.nodes && !frozen.voices && !frozen.bytes);
    await p.getByRole("button", { name: "Resume" }).click();
    await p.waitForFunction(
      (t) => window.read().tick > t && window.qa().score?.mixer.peak("Master") > 0.002,
      tick,
    );
    const after = await p.evaluate(() => ({
      tick: window.read().tick,
      sources: window.qa().score.nodes.size,
      peak: window.qa().score.mixer.peak("Master"),
    }));
    pause.push({ before: t, od, tick, frozen, after });
  }
  if (!hasTouch) {
    await p.evaluate(() => window.seek(175));
    await p.waitForFunction(() => window.qa().mode === "result");
    await shot("result");
  }
  results.push({
    browser: browser.version(),
    os: process.platform,
    width,
    height,
    deviceScaleFactor,
    hasTouch,
    info,
    pause,
  });
  await p.close();
}
writeFileSync("docs/qa/m1/performance.json", JSON.stringify(results, null, 2) + "\n");
await browser.close();
