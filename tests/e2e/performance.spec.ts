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

test("one swipe plays eight immediate hat strokes and chokes the open tail on re-entry", async ({
  page,
}) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  const take = await page.evaluate(() => {
    const { score: s, game: g } = Reflect.get(window, "qa")();
    const hits: { name: string; at: number; gain: number; stop?: number }[] = [];
    const schedule = s.schedule.bind(s);
    const names = ["HatTip", "HatFoot", "HatOpen", "tap"];
    s.schedule = (
      src: AudioBufferSourceNode,
      at: number,
      offset: number,
      end: number,
      vol: GainNode,
      ...rest: unknown[]
    ) => {
      const name = names.find((n) => s.bank.buffers.get(n) === src.buffer);
      if (name) {
        const i = hits.length;
        hits.push({ name, at, gain: vol.gain.value });
        const stop = src.stop.bind(src);
        src.stop = (t = 0) => {
          hits[i].stop = t;
          stop(t);
        };
      }
      return schedule(src, at, offset, end, vol, ...rest);
    };
    const left = { x: -0.9, y: 0 },
      right = { x: 0.9, y: 0 };
    g.aim.act("begin", "mouse", "p", left);
    const first = s.c.currentTime;
    g.aim.act("aim", "mouse", "p", right);
    const done = s.c.currentTime;
    g.aim.cancel();
    g.aim.act("begin", "touch", "t", g.actors[0]);
    g.aim.cancel();
    return { hits, first, done, volleys: g.volleys, notes: s.strikes.length };
  });
  expect(take.hits.map((h) => h.name)).toEqual([
    "HatTip",
    "HatFoot",
    "HatTip",
    "HatFoot",
    "HatTip",
    "HatFoot",
    "HatTip",
    "HatOpen",
    "HatFoot",
  ]);
  expect(take.hits[0].at).toBeGreaterThanOrEqual(take.first);
  expect(take.hits[0].at).toBeLessThanOrEqual(take.done);
  expect(take.hits.every((h) => h.gain > 0.08 && h.gain < 0.18)).toBe(true);
  expect(take.hits[7].at - take.done).toBeLessThanOrEqual(0.02801);
  expect(take.hits[7].stop! - take.hits[8].at).toBeCloseTo(0.016, 5);
  expect([take.volleys, take.notes]).toEqual([0, 0]);
});
