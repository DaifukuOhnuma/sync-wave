import { test, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";

// Play the shipped H.264/AAC files on the hosted Linux runner. Some bundled
// builds of headless Chromium have no decoder for these codecs.
if (process.env.CI && existsSync("/opt/google/chrome/chrome")) test.use({ channel: "chrome" });

test("scrubs the analysis, saves observations and reopens a local recording without uploading it", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/listen/cues.html");
  const movie = page.locator("video");
  await expect(page.locator("#count")).toContainText("9 CUES");
  await page.getByRole("button", { name: /ゲートの2小節前/ }).click();
  await page.locator("#zoom").click();
  await page.locator("#back").click();
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(10.81, 1);
  await page.locator("#loop").click();
  await page.locator("#speed").selectOption("0.5");
  await page.locator("#play").click();
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(10.9);
  await page.locator("#add").click();
  await page.locator("#kind").selectOption("音楽");
  await page.locator("#fact").fill("ABC <em>123</em>");
  await page.locator("#idea").fill("低音を確認");
  await page.getByRole("button", { name: "記録する" }).click();
  const saved = page.waitForEvent("download");
  await page.locator("#save").click();
  const bytes = readFileSync(await (await saved).path());
  expect(JSON.parse(bytes.toString()).entries.length).toBe(10);
  await page.locator("#clip").selectOption("gate-lock");
  await expect(page.locator("#count")).toContainText("3 CUES");
  await page
    .locator("#files")
    .setInputFiles({ name: "demo.json", mimeType: "application/json", buffer: bytes });
  await expect(page.getByText("ABC <em>123</em>", { exact: true })).toBeVisible();
  await expect(page.locator("#cues em")).toHaveCount(0);
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().startsWith("http")) requests.push(r.url());
  });
  await page
    .locator("#files")
    .setInputFiles(["docs/qa/m1/gate-lock.mp4", "docs/qa/m1/listen/gate-lock.json"]);
  await expect(page.locator("#count")).toContainText("0 CUES");
  await expect(movie).toHaveAttribute("src", /^blob:/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator("#chart").press("ArrowRight");
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(0.04, 2);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test("opens the ten flight excerpts and seeks to the city dive", async ({ page }) => {
  await page.goto("/listen/cues.html?clip=voyage");
  await expect(page.locator("#count")).toContainText("10 CUES");
  await expect(page.locator("#clip")).toHaveValue("voyage");
  const movie = page.locator("video");
  await expect(movie).toHaveAttribute("src", "../voyage.mp4");
  await page.getByRole("button", { name: /塔の屋上/ }).click();
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(14.6, 1);
  await page.locator("#clip").selectOption("phrasing");
  await expect(page.locator("#count")).toContainText("9 CUES");
});
