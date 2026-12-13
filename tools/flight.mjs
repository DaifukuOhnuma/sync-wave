// Capture the game's real Web Audio output plus WebGL and HUD at the end of each render.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { existsSync, writeFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
p.on("pageerror", (e) => console.error(e));
await p.goto((process.argv[2] ?? "http://localhost:4173") + "/?qa");
await p.getByRole("button", { name: "Start", exact: true }).click();
await p.waitForFunction(() => window.qa().mode === "play");
const gateLock = process.argv.includes("--gate-lock");
if (gateLock) await p.evaluate(() => window.seek(14));
const record = await p.evaluate(async (single) => {
  const { view, score, game } = window.qa();
  const layer = document.createElement("canvas");
  layer.width = 960;
  layer.height = 540;
  const ctx = layer.getContext("2d");
  const stream = layer.captureStream(single ? 0 : 30),
    dest = score.c.createMediaStreamDestination();
  const video = stream.getVideoTracks()[0];
  score.mixer.out.connect(dest);
  stream.addTrack(dest.stream.getAudioTracks()[0]);
  const rec = new MediaRecorder(stream, {
      mimeType: "video/webm;codecs=vp8,opus",
      audioBitsPerSecond: 160000,
      videoBitsPerSecond: 3300000,
    }),
    chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  const done = new Promise((resolve) => {
    rec.onstop = () => {
      const f = new FileReader();
      f.onload = () => resolve(f.result.split(",")[1]);
      f.readAsDataURL(new Blob(chunks));
    };
  });
  const base = view.draw.bind(view);
  view.draw = (g) => {
    base(g);
    ctx.drawImage(view.canvas, 0, 0, 960, 540);
    ctx.drawImage(view.hud, 0, 0, 960, 540);
    if (single) video.requestFrame();
  };
  const log = [];
  let last = "";
  const state = () => {
    const gate = game.gate;
    const key = [game.song.name, gate?.hits, gate?.repeats, game.holding].join("/");
    if (key === last) return;
    last = key;
    log.push({
      time: game.time,
      chart: game.tick / 3840,
      section: game.song.id,
      hits: gate?.hits,
      hold: game.holding,
      scheduledNext: [...score.scheduled].some((k) => k.endsWith(":cDrums16")),
      master: score.mixer.peak("Master"),
      arrival: gate?.ready ? game.clock.seconds(game.route.arrival(gate)) : null,
      swells: [...score.scheduled].filter((k) => k.startsWith("swell:")).length,
      charge: view.field.lattice.crossing.charge,
      rush: view.field.lattice.crossing.rush,
    });
  };
  setInterval(state, 40);
  window.movie = { rec, done, game, log, frames: window.qa().frames };
  rec.start();
  return game.time;
}, gateLock);
const at = async (sec) => p.waitForFunction((t) => window.read().time >= t, sec);
async function shot(name) {
  await p.screenshot({ path: "docs/qa/m1/screens/" + name + ".png" });
}
let second;
await p.evaluate(() => {
  const { game: g, score: s } = window.qa();
  const respond = g.respond;
  window.movie.events = [];
  g.respond = (event, actors, n) => {
    respond(event, actors, n);
    if (!["lock", "release", "open"].includes(event)) return;
    window.movie.events.push({
      event,
      time: g.time,
      locks: g.gateLocks,
      slots: g.aim.locks.length,
      hits: g.gate?.hits,
      ids: actors.map((a) => a.id),
      notes: event === "release" ? s.strikes.map((n) => [n.tick, n.pitch]) : undefined,
    });
  };
});
if (gateLock) {
  await at(26.7);
  await p.mouse.move(480, 248);
  await at(27);
  await p.mouse.down();
  await p.waitForFunction(() => window.read().gateLocks === 3);
  await p.screenshot({ path: "docs/qa/m1/screens/gate-locked.jpg", quality: 94 });
  await at(27.93);
  await p.mouse.up();
  await at(31.875);
} else {
  await at(0.52);
  await shot("approach");
  // Keep contact through the first row. Play the second in one quick rake.
  await at(0.88);
  await p.mouse.move(105, 270);
  await p.mouse.down();
  for (let i = 0; i < 8; i++) {
    await at(1.05 + i * 0.275);
    const point = await p.evaluate((i) => {
      const a = window.read().actors.find((a) => a.i === i);
      return [480 * (1 + a.x), 270 * (1 - a.y)];
    }, i);
    await p.mouse.move(...point);
  }
  await at(3.38);
  await p.mouse.up();
  await at(8.03);
  await shot("flyby");
  await at(8.62);
  const y = await p.evaluate(() => 270 * (1 - window.read().actors[3].y));
  await p.mouse.move(895, y);
  await p.mouse.down();
  await p.mouse.move(65, y);
  second = await p.evaluate(() => window.read().aim.locks.length);
  await shot("locks");
  await p.mouse.up();
  await p.waitForTimeout(280);
  await shot("playing");
  await at(15.25);
  await p.evaluate(() => window.pilot("normal"));
  await at(21.4);
  await p.evaluate(() => window.pilot("idle"));
  await p.mouse.move(480, 248);
  await at(23.7);
  await shot("gate");
  await p.mouse.click(480, 248);
  await at(25.5);
  await p.mouse.click(480, 248);
  await at(30.3);
  await shot("hold");
  await at(31.95);
  await p.mouse.click(480, 248);
  await at(32.65);
  await shot("open");
  await at(34.8);
  await p.evaluate(() => window.pilot("normal"));
  await at(37.5);
}
const result = await p.evaluate(async () => {
  const { rec, done, game } = window.movie;
  rec.stop();
  return {
    data: await done,
    end: game.time,
    kills: game.kills,
    lock: game.maxLocks,
    rendered: window.movie.frames.length,
    log: window.movie.log,
    events: window.movie.events,
    volleys: game.volleys,
    late: window.qa().score.late,
    gl: window.qa().view.gl.getContext().getError(),
  };
});
const name = gateLock ? "gate-lock" : "flight";
const source = "work/" + name + ".webm";
writeFileSync(source, Buffer.from(result.data, "base64"));
console.log({ start: record, end: result.end, kills: result.kills, locks: result.lock });
await browser.close();
const { data, ...metrics } = result;
if (gateLock) {
  const events = metrics.events;
  assert.deepEqual(
    events.map((e) => e.event),
    ["lock", "lock", "lock", "release", "open"],
  );
  assert.deepEqual(
    events.slice(0, 3).map((e) => [e.locks, e.hits]),
    [
      [1, 0],
      [2, 0],
      [3, 0],
    ],
  );
  assert.equal(new Set(events[3].ids).size, 1);
  assert.equal(events[3].ids.length, 3);
  assert.deepEqual(
    events[3].notes.map(([tick]) => tick - events[3].notes[0][0]),
    [0, 240, 480],
  );
  assert.deepEqual([events[4].hits, metrics.volleys, metrics.gl, metrics.late], [3, 1, 0, 0]);
  assert.equal(metrics.log.at(-1).section, "s1");
  assert.equal(metrics.log.at(-1).swells, 2);
  writeFileSync(
    "docs/qa/m1/gate-lock.json",
    JSON.stringify({ start: record, ...metrics }, null, 2) + "\n",
  );
} else {
  const opening = metrics.events.filter((e) => e.event === "release" && e.time < 15);
  assert.deepEqual(
    opening.map((e) => e.ids.length),
    [8, 8],
  );
  // This slow gesture crosses the chord change at 3.75 s. Each pitch
  // follows the harmony at its own onset, including the two held rests.
  const dm9 = [62, 65, 69, 72, 74, 76, 77, 81];
  const dm11 = [62, 65, 67, 69, 72, 74, 77, 79];
  assert.equal(opening[0].notes.length, 8);
  for (const [i, [tick, pitch]] of opening[0].notes.entries())
    assert.equal(pitch, (tick < 2 * 3840 ? dm9 : dm11)[i]);
  assert.deepEqual(
    opening[1].notes.map((n) => n[1]),
    [81, 77, 74, 70, 69, 65, 62, 58],
  );
  assert.equal(second, 8, "eight reverse-sweep locks on the second line");
  writeFileSync(
    "docs/qa/m1/gate.json",
    JSON.stringify({ start: record, second, ...metrics }, null, 2) + "\n",
  );
  assert.equal(result.lock, 8);
  assert(result.log.some((e) => e.hold && e.hits === 2 && !e.scheduledNext));
  assert(result.log.some((e) => e.hits === 3));
  assert(result.log.at(-1).section === "s1");
  assert.equal(result.log.at(-1).swells, 2);
  assert(result.log.filter((e) => e.hold && e.hits < 3).every((e) => e.rush === 0 && e.swells === 0));
}
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-y",
  "-i",
  source,
  ...(gateLock
    ? ["-vf", "fps=30:start_time=0", "-af", "afade=t=in:d=0.025,afade=t=out:st=5.52:d=0.08", "-t", "5.6"]
    : []),
  "-c:v",
  "libx264",
  "-preset",
  "fast",
  "-crf",
  gateLock ? "23" : "26",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-b:a",
  "192k",
  "-movflags",
  "+faststart",
  "docs/qa/m1/" + name + ".mp4",
]);
if (!gateLock)
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-i",
    "work/flight.webm",
    "-vn",
    "-af",
    "asetpts=N/SR/TB,atrim=start=21,asetpts=PTS-STARTPTS,volume=-1.5dB,afade=t=in:d=0.03",
    "-c:a",
    "libmp3lame",
    "-b:a",
    "224k",
    "docs/qa/m1/listen/gate.mp3",
  ]);
