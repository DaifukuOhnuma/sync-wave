import { expect, test } from "@playwright/test";
test.use({ viewport: { width: 800, height: 450 } });

test("a timer inside seek preroll cannot replay tails from the preceding eight stems", async ({
  page,
}) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  const report = await page.evaluate(async () => {
    await Reflect.get(window, "seek")(72);
    const { score: s } = Reflect.get(window, "qa")();
    clearInterval(s.timer);
    const tick = 72 * 3840;
    s.clock.start(s.c.currentTime + 0.06, tick);
    s.pump();
    const played = (at: number) =>
      s.clips.filter(
        (e: { tick: number; id: string }) => e.tick === at && s.scheduled.has("0:0:" + e.id),
      ).length;
    return { previous: played(64 * 3840), current: played(tick), late: s.late };
  });
  expect(report).toEqual({ previous: 0, current: 8, late: 0 });
});

test("preserves a clear foreground and obeys post-processing controls at a gate", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  const observed = await page.evaluate(() => {
    const { game, quality, view: v } = Reflect.get(window, "qa")();
    const g = new game.constructor(game.stage, () => {}, false, 15 * 3840);
    const gate = g.actors.find((a: { gate?: unknown }) => a.gate);
    for (let i = 0; i < 3; i++) {
      g.aim.act("begin", "mouse", "m", gate);
      g.aim.act("end", "mouse", "m", gate);
    }
    g.advance(16 * 3840);
    const old = { ...quality };
    const draw = () => {
      v.draw(g);
      const u = v.glow.plane.material.uniforms;
      return {
        blur: u.zoom.value,
        split: u.split.value,
        heat: u.heat.value,
        streaks: v.field.lattice.streaks.visible,
        error: v.gl.getContext().getError(),
        inWorld: v.fleet.parent === v.world,
      };
    };
    const full = draw();
    quality.motion = false;
    quality.flash = false;
    quality.rgb = false;
    const reduced = draw();
    quality.motion = true;
    quality.trails = false;
    const clean = draw();
    Object.assign(quality, old);
    quality.level = 0;
    const mobile = draw();
    const lite = v.glow.plane.material.uniforms.lite.value;
    Object.assign(quality, old);
    return { full, reduced, clean, mobile, lite };
  });
  expect(observed.full).toEqual({ blur: 1, split: 1, heat: 1, streaks: true, error: 0, inWorld: false });
  expect(observed.reduced).toEqual({
    blur: 0,
    split: 0,
    heat: 0.16,
    streaks: false,
    error: 0,
    inWorld: false,
  });
  expect(observed.clean.blur).toBe(0);
  expect([observed.mobile.error, observed.mobile.blur, observed.lite]).toEqual([0, 1, 1]);
  expect(errors).toEqual([]);
});

test("keeps the incoming harmonic and reversed ride aligned to the shared bar clock", async ({
  page,
}) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  await page.evaluate(async () => {
    await Reflect.get(window, "seek")(14);
    const { game: g, score: s } = Reflect.get(window, "qa")();
    const notes: { duration: number; offset: number; rate: number; reversed: boolean }[] = [];
    const schedule = s.schedule.bind(s);
    Reflect.set(window, "swells", notes);
    const endTime = s.clock.at(g.route.arrival(g.gate));
    s.schedule = (
      src: AudioBufferSourceNode,
      at: number,
      offset: number,
      end: number,
      ...rest: unknown[]
    ) => {
      if (end === endTime && rest[1]) {
        const b = src.buffer!;
        const source = s.bank.buffers.get(b.duration > 1 ? "rise" : "glass").getChannelData(0);
        notes.push({
          duration: end - at,
          rate: src.playbackRate.value,
          offset,
          reversed: source[330] === b.getChannelData(0)[b.length - 331],
        });
      }
      return schedule(src, at, offset, end, ...rest);
    };
    const gate = g.actors.find((a: { gate?: unknown }) => a.gate);
    for (let i = 0; i < 3; i++) {
      g.aim.act("begin", "pad", "p", gate);
      g.aim.act("end", "pad", "p", gate);
    }
  });
  await page.waitForFunction(() => window.read().song.id === "s1");
  const seen = await page.evaluate(() => Reflect.get(window, "swells"));
  expect(seen).toHaveLength(2);
  expect(seen[0].duration).toBeCloseTo(1.875, 2);
  expect(seen[0].offset).toBeCloseTo(0, 3);
  expect(seen[0].rate).toBeCloseTo(1.7 / 1.875, 4);
  expect(seen[0].reversed && seen[1].reversed).toBe(true);
  expect(seen[1].duration).toBeLessThan(1.2);
});

test("a release inside an unscheduled lookahead reserves exactly one more bar", async ({ page }) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  const result = await page.evaluate(async () => {
    await Reflect.get(window, "seek")(15);
    const { game: g, score: s } = Reflect.get(window, "qa")();
    clearInterval(s.timer);
    const key = g.actors.find((a: { gate?: unknown }) => a.gate);
    const hit = () => {
      g.aim.act("begin", "mouse", "m", key);
      g.aim.act("end", "mouse", "m", key);
    };
    hit();
    hit();
    // Reproduce a delayed callback. Only 80 ms remain of the old bar,
    // inside the 180 ms audio horizon. The final hit is still immediate.
    const cut = 16 * 3840;
    s.clock.start(s.c.currentTime + 0.08, cut);
    g.advance(s.clock.now(s.c.currentTime));
    hit();
    const scheduled = () => [...s.scheduled].filter((k: string) => k.startsWith("swell:"));
    const onRelease = scheduled();
    s.pump();
    return {
      hits: g.gate.hits,
      first: g.gate.opened < cut,
      arrival: g.route.arrival(g.gate),
      repeats: g.gate.repeats,
      onRelease,
      after: scheduled(),
    };
  });
  expect(result).toEqual({
    hits: 3,
    first: true,
    arrival: 17 * 3840,
    repeats: 1,
    onRelease: ["swell:65280:rise"],
    after: ["swell:65280:rise"],
  });
});

test("preloads an imminent gate on seek and reduces the world after sustained stalls", async ({
  page,
}) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  const report = await page.evaluate(async () => {
    await Reflect.get(window, "seek")(11);
    const { view, score } = Reflect.get(window, "qa")();
    view.resetScale();
    const width = view.canvas.width;
    view.adapt(150);
    const first = view.canvas.width;
    view.adapt(150);
    view.adapt(150);
    return {
      width,
      first,
      world: view.canvas.width,
      hud: view.hud.width,
      decoded: score.bank.buffers.has("Drums16"),
      reserved: [...score.scheduled].some((k: string) => k.endsWith(":cDrums16")),
    };
  });
  expect(report.decoded).toBe(true);
  expect(report.reserved).toBe(false);
  expect(report.first).toBe(report.width);
  expect(report.world).toBeLessThan(report.width);
  expect(report.hud).toBe(report.width);
});
