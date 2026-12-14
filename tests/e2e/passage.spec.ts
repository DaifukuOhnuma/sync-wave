import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 800, height: 450 } });
test("locks raise the floor, then the played samples, shells and world move on the same tick", async ({
  page,
}) => {
  const issues: string[] = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") issues.push(m.text());
  });
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  const evidence = await page.evaluate(() => {
    const { game, score, view: v, quality } = Reflect.get(window, "qa")();
    const opts = { ...quality };
    const g = new game.constructor(game.stage);
    const c = new OfflineAudioContext(2, 96000, 48000);
    const s = new score.constructor(c, g);
    s.bank.buffers = new Map(score.bank.buffers);
    g.respond = s.respond;
    s.clock.start(0, 0);
    v.strikes = [];
    const l = v.field.lattice;
    const snap = () => {
      v.draw(g);
      return {
        scale: v.ship.scale.x / g.space.k,
        held: l.uniforms.touch.value.z,
        ringing: l.song.voices.filter((n: { y: number }) => n.y > 0).length,
        pending: [...g.frozen.values()].filter((p) => !p.shattered).length,
        ice: v.fleet.shells.get("Pulse").count,
        score: g.kills,
        error: v.gl.getContext().getError(),
      };
    };
    const on = snap();
    quality.motion = false;
    const quiet = snap();
    quality.motion = true;
    for (const a of g.actors) g.aim.act(a.i ? "aim" : "begin", "mouse", "m", a);
    const locked = snap();
    g.aim.act("end", "mouse", "m");
    v.strikes = s.strikes;
    const immediate = snap();
    const ticks = s.strikes.map((n: { tick: number }) => n.tick);
    g.advance(ticks[1] + 60);
    const second = snap();
    quality.motion = false;
    const calm = snap();
    Object.assign(quality, opts);
    return { on, quiet, locked, immediate, ticks, second, calm };
  });
  const { on, quiet, locked, immediate, ticks, second, calm } = evidence;
  expect(on.scale).toBeGreaterThan(quiet.scale * 1.09);
  expect(locked.held).toBe(1);
  expect(ticks).toHaveLength(8);
  expect(immediate).toMatchObject({ held: 0, score: 8, ringing: 0, pending: 8, ice: 8, error: 0 });
  expect(second).toMatchObject({ score: 8, ringing: 2, pending: 6, ice: 8, error: 0 });
  expect(calm.scale).toBeCloseTo(quiet.scale, 6);
  expect(calm.ice).toBe(6);
  expect(issues).toEqual([]);
});

test("flies through seven different structures with a one-way gate, including on Low", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => Reflect.get(window, "qa")().mode === "play");
  await page.keyboard.press("Escape");
  const result = await page.evaluate(() => {
    const { game, view: v, quality } = Reflect.get(window, "qa")();
    const old = { ...quality };
    const run = (bar: number) => new game.constructor(game.stage, () => {}, false, bar * 3840);
    const l = v.field.lattice;
    const gl = v.gl.getContext();
    const seen = [4, 19, 47, 82, 110, 129, 164].map((bar, i) => {
      quality.level = i % 3;
      v.draw(run(bar));
      const surface = l.landmarks.sheets.find((m: { visible: boolean }) => m.visible);
      return [surface?.material.uniforms.form.value, gl.getError()];
    });
    const g = run(14);
    const throat = () => {
      v.draw(g);
      return l.landmarks.sheets[3].visible;
    };
    const closed = throat();
    const gate = g.actors.find((a: { gate?: unknown }) => a.gate);
    g.fire([gate.id, gate.id, gate.id]);
    g.advance(15.65 * 3840);
    const tunnel = throat();
    quality.motion = false;
    const reduced = throat();
    quality.motion = true;
    g.advance(16.19 * 3840);
    const after = throat();
    const u = v.glow.plane.material.uniforms;
    const ring = u.wake.value;
    const tint = u.arrival.value.equals(l.uniforms.tone.value);
    Object.assign(quality, old);
    return { seen, closed, tunnel, reduced, after, ring, tint, error: gl.getError() };
  });
  expect(result.seen).toEqual(Array.from({ length: 7 }, (_, i) => [i, 0]));
  expect(result).toMatchObject({
    closed: false,
    tunnel: true,
    reduced: false,
    after: false,
    tint: true,
    error: 0,
  });
  expect(result.ring).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});
