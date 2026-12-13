import { expect, test } from "@playwright/test";
test.use({ viewport: { width: 960, height: 540 } });
test("projects the rendered instance center onto the actual pointer target", async ({ page }) => {
  const issues: string[] = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && m.text().includes("Shader")) issues.push(m.text());
  });
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().view?.fleet?.heart.count === 8);
  const track = () =>
    page.evaluate(() => {
      const { game: g, view: v } = Reflect.get(window, "qa")();
      const a = g.actors[2];
      const mesh = v.fleet.hulls.get("Pulse");
      const m = mesh.matrix.clone();
      mesh.getMatrixAt(2, m);
      const center = a.world.clone().setFromMatrixPosition(m).project(v.camera);
      return {
        x: 480 * (1 + center.x),
        y: 270 * (1 - center.y),
        error: Math.hypot(center.x - a.x, center.y - a.y),
        r: a.radius,
        size: a.world.clone().setFromMatrixScale(m).x,
      };
    });
  const start = await track();
  await page.waitForFunction(() => window.read().time > 2.5);
  const near = await track();
  expect([start.error, near.error].every((v) => v < 0.00001)).toBe(true);
  expect(near.size).toBeCloseTo(start.size, 5);
  expect(near.r).toBeGreaterThan(start.r);
  await page.mouse.click(near.x, near.y);
  expect(await page.evaluate(() => window.read().kills)).toBe(1);
  // Force the reduced-cost render path and verify the live context.
  const status = await page.evaluate(() => {
    const { view, game, quality } = Reflect.get(window, "qa")();
    const gl = view.gl.getContext();
    const errors = [];
    for (const level of [0, 2, 1]) {
      quality.level = level;
      view.resize();
      view.draw(game);
      errors.push(gl.getError());
    }
    return errors;
  });
  expect(status).toEqual([0, 0, 0]);
  expect(issues).toEqual([]);
});
