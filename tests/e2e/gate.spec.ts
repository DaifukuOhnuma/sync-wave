import { expect, test } from "@playwright/test";
test.use({ viewport: { width: 960, height: 540 }, hasTouch: true });
test("holds the actual outgoing stems until three releases, including across pause", async ({
  page,
}) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  await page.evaluate(() => Reflect.get(window, "seek")(15.55));
  await page.waitForFunction(() => window.read().holding);
  const state = () =>
    page.evaluate(() => {
      const { game: g, score: s } = Reflect.get(window, "qa")();
      return [
        g.song.id,
        g.gate?.hits ?? -1,
        s.mixer.peak("Master") > 0,
        s.adaptive.get("Motif").gain.value,
        [...s.scheduled].some((k: string) => k.endsWith(":cDrums16")),
        [...s.scheduled].filter((k: string) => k.startsWith("swell:")).length,
        [...s.scheduled].filter((k: string) => k.startsWith("break:")).length,
      ];
    });
  await page.touchscreen.tap(480, 248);
  await page.mouse.click(480, 248);
  expect(await state()).toEqual(["s0", 2, true, 0, false, 0, 0]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Resume" }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().score?.mixer.peak("Master") > 0.001);
  expect(await state()).toEqual(["s0", 2, true, 0, false, 0, 0]);
  await page.mouse.click(480, 248);
  await page.waitForFunction(() => window.read().song.id === "s1");
  expect(await state()).toEqual(["s1", -1, true, 0, true, 2, 1]);
  expect(await page.evaluate(() => window.read().tick - window.read().playTick)).toBeLessThanOrEqual(
    -3839,
  );
});
