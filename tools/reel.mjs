// Short chapter excerpts with live master audio and the normal/high test pilots.
// Each clip runs in real time, starting with a seek. No pitch or time changes.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const root = "work/reel";
mkdirSync(root, { recursive: true });
const cuts = [1, 14, 25, 38, 70, 102, 110, 126, 163];
if (!process.argv.includes("--encode")) {
  const browser = await chromium.launch({
    executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: 848, height: 477 } });
  const log = [];
  const issues = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") issues.push(m.text().slice(-250));
  });
  try {
    await page.goto((process.argv[2] ?? "http://localhost:4173") + "/?qa");
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.waitForFunction(() => window.qa().mode === "play");
    for (const bar of cuts) {
      const { data, ...row } = await page.evaluate(async (b) => {
        window.pilot([38, 70, 102, 126].includes(b) ? "high" : "normal");
        await window.seek(b);
        const { view, score, game } = window.qa();
        const layer = document.createElement("canvas");
        layer.width = 848;
        layer.height = 476;
        const c = layer.getContext("2d"),
          stream = layer.captureStream(30),
          dest = score.c.createMediaStreamDestination();
        score.mixer.out.connect(dest);
        stream.addTrack(dest.stream.getAudioTracks()[0]);
        const rec = new MediaRecorder(stream, {
          mimeType: "video/webm;codecs=vp8,opus",
          audioBitsPerSecond: 180000,
          videoBitsPerSecond: 3300000,
        });
        const base = view.draw.bind(view),
          chunks = [];
        rec.ondataavailable = (e) => chunks.push(e.data);
        const start = game.time;
        return new Promise((resolve) => {
          let before = 0,
            peak = 0,
            peakTime = 0;
          const envelope = [];
          rec.onstop = () => {
            stream.getTracks().forEach((t) => t.stop());
            score.mixer.out.disconnect(dest);
            const f = new FileReader();
            f.onload = () =>
              resolve({
                bar: b,
                from: start,
                to: game.time,
                frames: before,
                peak,
                peakTime,
                envelope,
                sweeps: [...score.scheduled].filter((k) => k.startsWith("swell:")).length,
                kills: game.kills,
                endScene: game.sky.scene,
                won: game.victory,
                data: f.result.split(",")[1],
              });
            f.readAsDataURL(new Blob(chunks));
          };
          view.draw = (g) => {
            base(g);
            const { charge, rush } = view.field.lattice.crossing;
            if (rush > peak) {
              peak = rush;
              peakTime = g.time;
            }
            if (!envelope.length || g.time - envelope.at(-1)[0] >= 0.23) {
              envelope.push([g.time, g.gate?.hits ?? 0, charge, rush].map((x) => +x.toFixed(4)));
            }
            c.drawImage(view.canvas, 0, 0, 848, 476);
            c.drawImage(view.hud, 0, 0, 848, 476);
            if (!before++) rec.start();
            if (g.time - start > 6.8 || g.result) {
              view.draw = base;
              rec.stop();
            }
          };
        });
      }, bar);
      log.push(row);
      console.log(row.bar, row.endScene, row.peak, row.peakTime, row.sweeps, row.frames);
      writeFileSync(root + "/" + bar + ".webm", Buffer.from(data, "base64"));
      assert(row.frames > 8);
      if ([14, 38, 70, 102, 126].includes(bar)) {
        assert(row.peak > 0.8);
        assert.equal(row.sweeps, 2);
        assert(Math.abs(row.peakTime - (bar + 2) * 1.875) < 0.21);
      }
    }
    assert.deepEqual(issues, []);
  } finally {
    await browser.close();
  }
  writeFileSync("docs/qa/m1/reel.json", JSON.stringify(log, null, 2) + "\n");
}
const seconds = 5.625; // three bars @ 128, 135 frames at 24 fps
const edit =
  cuts
    .map(
      (_, i) =>
        `[${i}:v]fps=24,trim=start_frame=5:end_frame=140,setpts=PTS-STARTPTS,setsar=1[v${i}];` +
        `[${i}:a]aresample=48000:async=1:first_pts=0,atrim=start=0.208333:duration=${seconds},asetpts=PTS-STARTPTS,volume=-.8dB,afade=t=in:d=0.027,afade=t=out:st=5.56:d=0.065[a${i}];`,
    )
    .join("") +
  cuts.map((_, i) => `[v${i}][a${i}]`).join("") +
  `concat=n=${cuts.length}:v=1:a=1[v][a]`;
execFileSync("ffmpeg", [
  "-loglevel",
  "error",
  "-y",
  ...cuts.flatMap((b) => ["-i", root + "/" + b + ".webm"]),
  "-filter_complex",
  edit,
  "-map",
  "[v]",
  "-map",
  "[a]",
  "-c:v",
  "libx264",
  "-preset",
  "fast",
  "-crf",
  "27",
  "-r",
  "24",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-b:a",
  "192k",
  "-movflags",
  "+faststart",
  "docs/qa/m1/reel.mp4",
]);
