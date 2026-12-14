// Reproducible gestures run the actual game, renderer and audio engine. Sample
// suspensions align to a render quantum, not an assumed video frame boundary.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
const root = "work/phrasing",
  out = "docs/qa/m1",
  url = process.argv[2] ?? "http://127.0.0.1:4173";
mkdirSync(root, { recursive: true });
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const cuts = [
  { bar: 0, frames: 360 },
  { bar: 14, frames: 180 },
];
const logs = [],
  errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.exposeFunction("saveShot", (i, jpg) =>
    writeFileSync(root + "/" + String(i).padStart(4, "0") + ".jpg", Buffer.from(jpg, "base64")),
  );
  await p.goto(url + "/?qa");
  await p.getByRole("button", { name: "Start", exact: true }).click();
  await p.waitForFunction(() => window.qa().mode === "play");
  let offset = 0;
  for (const { bar, frames } of cuts) {
    if (bar) {
      await p.getByRole("button", { name: "Resume" }).click();
      await p.waitForFunction(() => window.qa().mode === "play");
      await p.evaluate((b) => window.seek(b), bar);
    }
    await p.evaluate(() => {
      const q = window.qa();
      window.ready = {
        stage: q.game.stage,
        buffers: new Map(q.score.bank.buffers),
        Runner: q.game.constructor,
        Score: q.score.constructor,
      };
    });
    await p.keyboard.press("Escape");
    assert.equal(await p.evaluate(() => window.qa().mode), "pause");
    const record = await p.evaluate(
      async ({ bar, frames, offset }) => {
        const { stage, buffers, Runner, Score } = window.ready;
        const { view: v, quality } = window.qa();
        quality.level = 2;
        v.resetScale();
        const layer = document.createElement("canvas");
        layer.width = 960;
        layer.height = 540;
        const ctx = layer.getContext("2d");
        const take = { bar, frames, offset, events: [], onsets: [], motion: [], automation: [] };
        for (const current of [false, true]) {
          const rate = 48000,
            start = bar * 3840;
          const project = structuredClone(stage);
          if (!current) project.assets = project.assets.filter((a) => !a.id.startsWith("Hull"));
          const g = new Runner(project, () => {}, false, start);
          const c = new OfflineAudioContext(2, frames * 1500, rate);
          const s = new Score(c, g);
          s.bank.buffers = new Map(buffers);
          if (!current) s.rhythm.clear();
          const actions = [];
          g.respond = (kind, actors, n) => {
            s.respond(kind, actors, n);
            if (current && kind === "release")
              take.onsets.push(
                s.strikes
                  .filter((n) => n.tick >= g.playTick)
                  .map((n) => [Math.round(s.clock.at(n.tick) * rate), n.pitch, n.degree]),
              );
            if (["lock", "open", "release"].includes(kind))
              actions.push([kind, Math.round(c.currentTime * rate), n, g.aim.locks.length]);
          };
          s.clock.start(0, start);
          s.bar = bar;
          s.arrange(0, true);
          s.pump(start);
          const stops = Array.from({ length: frames - 1 }, (_, i) => c.suspend((i + 1) / 32));
          const render = c.startRendering();
          for (let i = 0; i < frames; i++) {
            if (i) await stops[i - 1];
            g.advance(g.clock.now(c.currentTime));
            s.pump();
            const move = (action, pos) => g.aim.act(action, "mouse", "gesture", pos);
            if (!bar) {
              const ix = [24, 32, 40, 48, 64, 72, 80, 88].indexOf(i);
              if (ix >= 0) {
                const target = g.actors.find((a) => a.i === ix);
                move(ix ? "aim" : "begin", { x: target.x, y: target.y });
              }
              if (i === 100 || i === 288) move("end");
              if (i === 264 || i === 266) {
                const y = g.actors[3].y;
                move(i === 264 ? "begin" : "aim", { x: i === 264 ? 0.91 : -0.91, y });
              }
            } else {
              if (i === 22) move("begin", { x: 0, y: 0.08 });
              if (i === 52) move("end");
            }
            if (current) {
              v.level = s.mixer.peak("Music");
              v.strikes = s.strikes;
              v.draw(g);
              if (v.gl.getContext().getError()) throw Error("WebGL");
              ctx.drawImage(v.canvas, 0, 0, 960, 540);
              ctx.drawImage(v.hud, 0, 0, 960, 540);
              await window.saveShot(i + offset, layer.toDataURL("image/jpeg", 0.97).split(",")[1]);
              const t = Math.round(c.currentTime * rate);
              const state = [v.strings.held, v.strings.ringing, g.kills, g.song.id];
              if (!take.motion.length || state.some((a, j) => a !== take.motion.at(-1)[j + 2]))
                take.motion.push([i, t, ...state]);
              if (bar && i % 4 === 0)
                take.automation.push([
                  i,
                  t,
                  ...["Bass", "Drums", "Percussion"].map((id) => s.rhythm.get(id).gain.value),
                  v.field.lattice.crossing.rest,
                ]);
            }
            if (i) await c.resume();
          }
          const b = await render;
          const pcm = new Float32Array(b.length * 2);
          for (let k = 0; k < 2; k++) {
            const ch = b.getChannelData(k);
            for (let i = 0; i < ch.length; i++) pcm[2 * i + k] = ch[i];
          }
          const bytes = new Uint8Array(pcm.buffer);
          let data = "";
          for (let i = 0; i < bytes.length; i += 24576)
            data += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
          if (current) {
            if (JSON.stringify(actions) !== JSON.stringify(take.events)) throw Error("Inputs diverged");
            take.current = data;
            take.late = s.late;
            take.kills = g.kills;
            take.volley = g.volleys;
            take.scheduler = [...s.scheduled].filter((k) => k.startsWith("break:"));
          } else {
            take.previous = data;
            take.events = actions;
          }
        }
        return take;
      },
      { bar, frames, offset },
    );
    const { previous, current, ...log } = record;
    console.log(bar, log.kills, log.volley, log.late, log.scheduler);
    assert.equal(log.kills, bar ? 0 : 16);
    assert.equal(log.volley, bar ? 1 : 2);
    assert.equal(log.late, 0);
    assert.equal(log.scheduler.length, bar ? 1 : 0);
    logs.push(log);
    for (const [name, audio] of Object.entries({ previous, current }))
      writeFileSync(root + "/" + bar + name + ".pcm", Buffer.from(audio, "base64"));
    offset += frames;
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
writeFileSync(out + "/phrasing.json", JSON.stringify(logs, null, 2) + "\n");
for (const take of ["previous", "current"]) {
  const filter =
    cuts
      .map(
        ({ frames }, i) =>
          `[${i}:a]afade=t=in:d=0.012,afade=t=out:st=${frames / 32 - 0.045}:d=0.045[c${i}]`,
      )
      .join(";") + ";[c0][c1]concat=n=2:v=0:a=1,volume=-1.5dB[m]";
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-y",
    ...cuts.flatMap((r) => [
      "-f",
      "f32le",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-i",
      root + "/" + r.bar + take + ".pcm",
    ]),
    "-filter_complex",
    filter,
    "-map",
    "[m]",
    root + "/" + take + ".wav",
  ]);
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-i",
    root + "/" + take + ".wav",
    "-b:a",
    "256k",
    out + "/listen/phrase-" + take + ".mp3",
  ]);
}
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-y",
  "-framerate",
  "32",
  "-i",
  root + "/%04d.jpg",
  "-i",
  root + "/current.wav",
  "-frames:v",
  "540",
  "-c:v",
  "libx264",
  "-preset",
  "fast",
  "-crf",
  "20",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-b:a",
  "224k",
  "-movflags",
  "+faststart",
  out + "/phrasing.mp4",
]);
