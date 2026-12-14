// Record three real-time CARRIER excerpts. Drive only the shared aim inputs.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const root = "work/locks";
const out = "docs/qa/m1";
mkdirSync(root, { recursive: true });
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const issues = [],
  takes = [];
page.on("pageerror", (e) => issues.push(e.message));
try {
  await page.goto((process.argv[2] ?? "http://127.0.0.1:4173") + "/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForFunction(() => window.qa().mode === "play");
  // Internal bar, length in seconds, [index, press, release] relative to the seek.
  for (const cut of [
    [
      42.5,
      3.75,
      [
        [2, 0.32, 0.32],
        [2, 0.75, 1.47],
        [4, 1.85, 2.65],
      ],
    ],
    [138, 3.75, [[1, 0.28, 1.21]]],
    [
      148,
      5.625,
      [
        [0, 0.18, 1.32],
        [0, 2.94, 3.73],
      ],
    ],
  ]) {
    const { data, ...take } = await page.evaluate(async ([bar, seconds, gestures]) => {
      await window.seek(bar);
      const { game: g, score: s, view: v } = window.qa();
      const layer = document.createElement("canvas");
      layer.width = 960;
      layer.height = 540;
      const ctx = layer.getContext("2d");
      const stream = layer.captureStream(30);
      const dest = s.c.createMediaStreamDestination();
      s.mixer.out.connect(dest);
      stream.addTrack(dest.stream.getAudioTracks()[0]);
      const rec = new MediaRecorder(stream, {
        mimeType: "video/webm;codecs=vp8,opus",
        audioBitsPerSecond: 192000,
        videoBitsPerSecond: 4800000,
      });
      const chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      const data = new Promise((resolve) => {
        rec.onstop = () => {
          const f = new FileReader();
          f.onload = () => resolve(f.result.split(",")[1]);
          f.readAsDataURL(new Blob(chunks));
        };
      });
      const start = g.clock.seconds(bar * 3840);
      const relative = () => Number((g.time - start).toFixed(4));
      const locks = [],
        releases = [];
      const respond = g.respond;
      g.respond = (event, actors, n) => {
        respond(event, actors, n);
        if (event === "lock") locks.push({ time: relative(), id: actors[0].id, n });
      };
      let index = 0,
        frames = 0,
        peak = 0;
      const draw = v.draw.bind(v);
      v.draw = (run) => {
        const t = relative();
        const step = gestures[index];
        if (step && t >= step[1]) {
          const a = run.actors.find(
            (a) =>
              a.i === step[0] &&
              !a.bolt &&
              (bar === 42.5 ? a.family === "Prism" && a.wave.hp === 2 : !!a.phase),
          );
          if (!a) throw Error("Missing actor at " + t);
          // Aim above the core's centre to keep the incoming bolt outside the trace.
          const p = { x: a.x, y: a.y + (bar === 148 && index === 1 ? 0.17 : 0) },
            aim = run.aim;
          aim.act(aim.owner ? "aim" : "begin", "mouse", "demo", p);
          if (t >= step[2]) {
            const before = a.hp,
              count = aim.count(a.id),
              ids = [...aim.locks];
            const prior = new Set(s.strikes);
            aim.act("end", "mouse", "demo", p);
            releases.push({
              time: t,
              id: a.id,
              before,
              count,
              after: a.hp,
              ids,
              notes: s.strikes.filter((n) => !prior.has(n)).map((n) => [n.tick, n.pitch]),
            });
            index++;
          }
        }
        draw(run);
        ctx.drawImage(v.canvas, 0, 0, 960, 540);
        ctx.drawImage(v.hud, 0, 0, 960, 540);
        frames++;
        peak = Math.max(peak, s.mixer.peak("Interactive"));
        if (t >= seconds) {
          v.draw = draw;
          rec.stop();
        }
      };
      rec.start();
      const buffer = await data;
      for (const track of stream.getTracks()) track.stop();
      s.mixer.out.disconnect(dest);
      return {
        bar,
        seconds,
        data: buffer,
        frames,
        locks,
        releases,
        volleys: g.volleys,
        kills: g.kills,
        victory: g.victory,
        peak,
        late: s.late,
        gl: v.gl.getContext().getError(),
      };
    }, cut);
    writeFileSync(root + "/" + take.bar + ".webm", Buffer.from(data, "base64"));
    console.log(take.bar, JSON.stringify(take.releases), take.peak, take.gl);
    takes.push(take);
  }
} finally {
  await browser.close();
}
writeFileSync(root + "/locks.json", JSON.stringify(takes, null, 2) + "\n");
assert.deepEqual(issues, []);
assert.deepEqual(
  takes.flatMap((t) => t.releases.map((r) => [r.before, r.count, r.after])),
  [
    [2, 1, 1],
    [1, 1, 0],
    [2, 2, 0],
    [4, 4, 0],
    [10, 8, 2],
    [2, 2, 0],
  ],
);
assert.equal(takes[2].victory, true);
for (const t of takes) {
  assert.ok(t.peak > 0 && t.late === 0 && t.gl === 0);
  assert.equal(t.volleys, t.releases.length);
  for (const r of t.releases) {
    assert.equal(r.ids.length, r.count);
    assert.equal(r.notes.length, r.ids.length);
    assert.ok(r.notes.every(([tick], i) => !i || tick - r.notes[i - 1][0] === 240));
  }
}
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-y",
  ...takes.flatMap((t) => ["-i", root + "/" + t.bar + ".webm"]),
  "-filter_complex",
  takes
    .map(
      (t, i) =>
        `[${i}:v]fps=30:start_time=0,setpts=PTS-STARTPTS[v${i}];[${i}:a]aresample=48000,volume=-0.8dB,asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=${t.seconds - 0.055}:d=0.055[a${i}]`,
    )
    .join(";") + ";[v0][a0][v1][a1][v2][a2]concat=n=3:v=1:a=1[v][a]",
  "-map",
  "[v]",
  "-map",
  "[a]",
  "-c:v",
  "libx264",
  "-preset",
  "fast",
  "-crf",
  "23",
  "-maxrate",
  "2350k",
  "-bufsize",
  "3400k",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-b:a",
  "192k",
  "-movflags",
  "+faststart",
  out + "/locks.mp4",
]);
writeFileSync(out + "/locks.json", JSON.stringify(takes, null, 2) + "\n");
