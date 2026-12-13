import { test, expect } from "@playwright/test";
test.use({ viewport: { width: 860, height: 484 } });

test("the lead waits for release and player order drives the actual Interactive bus", async ({
  page,
}) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().score?.mixer.peak("Master") > 0.001);
  await page.mouse.move(785, 242);
  await page.mouse.down();
  await page.mouse.move(75, 242);
  const idle = await page.evaluate(() => {
    const { score: s, game: g } = Reflect.get(window, "qa")();
    return [
      g.aim.locks.length,
      s.mixer.peak("Interactive"),
      s.adaptive.get("Motif").gain.value,
      s.adaptive.get("Prism").gain.value,
      s.strikes.length,
    ];
  });
  expect(idle).toEqual([8, 0, 0, 0, 0]);
  await page.mouse.up();
  await page.waitForFunction(() => Reflect.get(window, "qa")().score?.mixer.peak("Interactive") > 0.025);
  // The moving wave uses exactly the sampler's onset. A queued note must
  // not light the world even when the whole phrase is already scheduled.
  await page.waitForFunction(() => {
    const { view, game } = Reflect.get(window, "qa")();
    const voices = view.field.lattice.song.voices;
    return voices[7].x >= 0 && voices[7].y > 0 && game.playTick > 0;
  });
  const notes = await page.evaluate(() => {
    const { score: s, game: g } = Reflect.get(window, "qa")();
    return [g.kills, g.volleys, s.strikes.map((n: { pitch: number }) => n.pitch)];
  });
  expect(notes).toEqual([8, 1, [81, 77, 76, 74, 72, 69, 65, 62]]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Resume" }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().score?.mixer.peak("Master") > 0.001);
  expect(await page.evaluate(() => Reflect.get(window, "qa")().score.strikes.length)).toBe(0);
  await page.waitForFunction(() => Reflect.get(window, "qa")().view.field.lattice.song.energy === 0);
});

test("a second phrase can interrupt a scheduled run without deleting its own attack", async ({
  page,
}) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  const actual = await page.evaluate(() => {
    const { score: s, game: g } = Reflect.get(window, "qa")();
    const a = g.actors;
    const t = s.c.currentTime;
    s.perform(a.slice(0, 6), t);
    s.perform([a[7]], t);
    return [s.strikes.map((n: { pitch: number }) => n.pitch), s.voices.size];
  });
  expect(actual).toEqual([[62, 81], 2]);
});

test("Studio Play keeps the guide, Playtest hands the melody to the player", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const act = (k: string) =>
    page
      .locator('[data-act="' + k + '"]')
      .first()
      .click();
  const lead = async () => {
    await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
    return page.evaluate(() => Reflect.get(window, "qa")().score.adaptive.get("Motif").gain.value);
  };
  await act("play");
  expect(await lead()).toBe(1);
  await act("stop");
  await act("test");
  expect(await lead()).toBe(0);
});
