// Inspect the shared renderer under real Web Audio and screenshot each preset.
import { chromium } from "playwright";
import { existsSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const p = await browser.newPage({ viewport: { width: 1120, height: 630 } });
const problems = [];
p.on("pageerror", (e) => problems.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error" || /GL_INVALID|GL_OUT_OF_MEMORY/.test(m.text()))
    problems.push(m.text().slice(-800));
});
try {
  await p.goto((process.argv[2] ?? "http://localhost:4173") + "/?qa");
  await p.getByRole("button", { name: "Start", exact: true }).click();
  await p.waitForFunction(() => window.qa().mode === "play");
  const samples = [];
  for (const [name, bar] of Object.entries({
    arcade: 0.08,
    bridge: 8.8,
    vertical: 21.4,
    skyline: 28.1,
    braid: 52.5,
    organ: 82.3,
    satellite: 109.1,
    shadow: 115.9,
    vault: 129.3,
    ascend: 168.25,
  })) {
    await p.evaluate((b) => window.seek(b), bar);
    await p.waitForFunction((b) => window.qa().mode === "play" && window.read().tick >= b * 3840, bar);
    const data = await p.evaluate(async () => {
      const { view, game, score, quality } = window.qa();
      return new Promise((resolve) => {
        const base = view.draw.bind(view);
        view.draw = (g) => {
          // A still uses the authored detail even on a busy software GPU.
          quality.level = 2;
          view.resetScale();
          base(g);
          view.draw = base;
          const image = document.createElement("canvas");
          image.width = view.hud.width;
          image.height = view.hud.height;
          const ctx = image.getContext("2d");
          ctx.drawImage(view.canvas, 0, 0, image.width, image.height);
          ctx.drawImage(view.hud, 0, 0);
          resolve({
            scene: game.sky.scene,
            bar: game.tick / 3840,
            peak: score.mixer.peak("Master"),
            quality: quality.level,
            width: view.canvas.width,
            height: view.canvas.height,
            calls: view.gl.info.render.calls,
            panels: view.field.lattice.panels.count,
            glError: view.gl.getContext().getError(),
            snapshot: image.toDataURL("image/jpeg", 0.93).split(",")[1],
          });
        };
      });
    });
    const { snapshot, ...stats } = data;
    writeFileSync("docs/qa/m1/screens/" + name + ".jpg", Buffer.from(snapshot, "base64"));
    assert.equal(stats.glError, 0);
    samples.push({ name, ...stats });
  }
  console.log(samples.map((s) => [s.name, s.scene, s.panels]));
  assert.equal(new Set(samples.map((s) => s.scene)).size, 7);
  assert.deepEqual(problems, []);
  writeFileSync("docs/qa/m1/landscapes.json", JSON.stringify(samples, null, 2) + "\n");
} finally {
  await browser.close();
}
