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
