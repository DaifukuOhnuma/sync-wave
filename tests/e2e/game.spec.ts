import { test, expect } from "@playwright/test";
test("boots, persists settings, runs the real mixer, pauses, clears and retries", async ({ page }) => {
  await page.goto("/?qa");
  const tap = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await expect(page).toHaveTitle(/Sync-wave/);
  await tap("Settings");
  await page.getByLabel("Master").fill("0.7");
  await tap("Back");
  await page.reload();
  await tap("Settings");
  await expect(page.getByLabel("Master")).toHaveValue("0.7");
  await tap("Back");
  await tap("Stage Select");
  await page.locator('[data-do="start"]').click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().score?.mixer.peak("Master") > 0.001);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Resume")).toBeVisible();
  const t = await page.evaluate(() => window.read().tick);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.read().tick)).toBe(t);
  await tap("Resume");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.evaluate(() => Reflect.get(window, "seek")(175.5));
  await expect(page.getByText("Synchronized")).toBeVisible();
  await tap("Retry");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  expect(
    await page.evaluate(() => [window.read().kills, window.read().score, window.read().lives]),
  ).toEqual([0, 0, 3]);
});

test("pauses on WebGL loss and restores the stage and sound on resume", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 450 });
  const faults: string[] = [];
  page.on("pageerror", (e) => faults.push(e.message));
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().score?.mixer.peak("Master") > 0.001);
  await page.mouse.move(200, 225);
  await page.mouse.down();
  await page.evaluate(() => {
    const ext = document
      .querySelector<HTMLCanvasElement>("#scene")
      ?.getContext("webgl2")
      ?.getExtension("WEBGL_lose_context");
    if (!ext) throw new Error("Context loss extension unavailable");
    Reflect.set(window, "loss", ext);
    ext.loseContext();
  });
  const resume = page.getByRole("button", { name: "Resume" });
  await expect(resume).toBeVisible();
  await page.mouse.up();
  const tick = await page.evaluate(() => window.read().tick);
  await page.evaluate(() => Reflect.get(window, "loss").restoreContext());
  await expect(page.getByRole("status")).toHaveText("描画を復旧しました");
  await resume.click();
  await page.waitForFunction((t) => {
    const q = Reflect.get(window, "qa")();
    return q.game.tick > t && q.score?.mixer.peak("Master") > 0.001 && q.view.gl.info.render.calls > 0;
  }, tick);
  expect(await page.evaluate(() => [window.read().volleys, window.read().aim.owner])).toEqual([0, ""]);
  expect(faults).toEqual([]);
});
