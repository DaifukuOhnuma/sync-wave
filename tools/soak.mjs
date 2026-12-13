// Real-time browser audio & one continuous three-pass run. No time overrides.
import { chromium } from "playwright";
import { writeFileSync, existsSync, mkdirSync } from "node:fs";
const single = process.argv[3];
const root = process.argv[4] ?? (single ? "work/confirm" : "work/capture");
mkdirSync(root, { recursive: true });
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: [
    "--enable-unsafe-swiftshader",
    "--enable-precise-memory-info",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const width = Number(process.argv[5] ?? 800);
const page = await browser.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } });
page.on("pageerror", (e) => console.log(e.message));
await page.goto((process.argv[2] ?? "http://localhost:4173") + "/?qa");
const log = [];
for (const name of single ? [single] : ["normal", "low", "high"]) {
  await page.evaluate((m) => window.pilot(m), name);
  await page.getByRole("button", { name: !log.length ? "Start" : "Retry", exact: true }).click();
  await page.waitForFunction(() => window.qa().mode === "play");
  await page.evaluate(() => {
    const q = window.qa(),
      s = q.score,
      g = q.game;
    window.metrics = { maxVoices: 0, maxNodes: 0, heap: [], events: [], samples: 0 };
    window.files = {};
    window.ended = false;
    const metrics = window.metrics;
    let rec,
      phase = 0;
    const dest = s.c.createMediaStreamDestination();
    s.mixer.out.connect(dest);
    function record(id) {
      const chunks = [];
      const r = new MediaRecorder(dest.stream, {
        mimeType: "audio/webm;codecs=opus",
        audioBitsPerSecond: 192000,
      });
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        const reader = new FileReader();
        reader.onload = () => {
          window.files[id] = reader.result.split(",")[1];
        };
        reader.readAsDataURL(new Blob(chunks));
      };
      r.start();
      metrics.events.push([id, g.time]);
      return r;
    }
    const timer = setInterval(() => {
      const t = g.time;
      metrics.maxVoices = Math.max(metrics.maxVoices, s.voices.size);
      metrics.maxNodes = Math.max(metrics.maxNodes, s.nodes.size);
      if (metrics.samples++ % 200 === 0)
        metrics.heap.push([Math.round(t), performance.memory?.usedJSHeapSize, s.bank.bytes]);
      if ((g.phase?.phase ?? 0) !== phase) {
        phase = g.phase?.phase ?? 0;
        metrics.events.push(["phase", phase, t]);
      }
      if (g.victory && !metrics.won) metrics.won = t;
      if (t >= 135 && !rec && !metrics.mid) {
        rec = record("game");
        metrics.mid = t;
      }
      if (t >= 180 && rec && !metrics.midEnd) {
        rec.stop();
        rec = null;
        metrics.midEnd = t;
      }
      if (t >= 232 && !rec && !metrics.boss) {
        rec = record("boss");
        metrics.boss = t;
      }
      if (t >= 311 && rec && !metrics.bossEnd) {
        rec.stop();
        rec = null;
        metrics.bossEnd = t;
      }
      if (g.result || s.stopped) {
        clearInterval(timer);
        if (rec) rec.stop();
        const a = q.frames.slice(2).sort((a, b) => a - b);
        Object.assign(metrics, {
          fps: (1000 * a.length) / a.reduce((a, b) => a + b, 0),
          p95: a[Math.floor(a.length * 0.95)],
          p99: a[Math.floor(a.length * 0.99)],
          peakBytes: s.peakBytes,
          late: s.late,
          result: g.result,
          kills: g.kills,
          maxLocks: g.maxLocks,
          score: g.score,
          time: t,
          gates: g.route.gates.map((q) => ({
            target: q.section.name,
            hits: q.hits,
            openedBar: q.opened / 3840,
            repeats: q.repeats,
          })),
          finalNodes: s.nodes.size,
          endBytes: s.bank.bytes,
          gl: q.view.gl.info.memory,
        });
        window.ended = true;
      }
    }, 50);
  });
  await page.waitForFunction(() => window.ended, null, { timeout: 390000 });
  await page.waitForTimeout(700);
  const { metrics, files } = await page.evaluate(() => ({
    metrics: window.metrics,
    files: window.files,
  }));
  console.log(name, JSON.stringify(metrics));
  for (const [id, data] of Object.entries(files))
    writeFileSync(root + "/" + id + "-" + name + ".webm", Buffer.from(data, "base64"));
  log.push({ name, metrics });
  writeFileSync(root + "/soak.json", JSON.stringify(log, null, 2));
  if (metrics.result !== "clear") throw Error(await page.locator("body").innerText());
}
await browser.close();
