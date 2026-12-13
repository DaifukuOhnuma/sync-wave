// Capture the game's real Web Audio output plus WebGL and HUD at the end of each render.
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
const record = await p.evaluate(async () => {
  const { view, score, game } = window.qa();
  const layer = document.createElement("canvas");
  layer.width = 960;
  layer.height = 540;
  const ctx = layer.getContext("2d");
  const stream = layer.captureStream(30),
    dest = score.c.createMediaStreamDestination();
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
  };
  window.movie = { rec, done, game };
  rec.start();
  return game.time;
});
const wait = (ms) => p.waitForTimeout(ms);
await wait(320);
await p.mouse.move(168, 270);
await p.mouse.down();
for (let i = 0; i < 11; i++) {
  await p.mouse.move(168 + 62 * i, 270);
  await wait(62);
}
await p.screenshot({ path: "docs/qa/m1/screens/locks.png" });
await wait(160);
await p.mouse.up();
await wait(345);
await p.screenshot({ path: "docs/qa/m1/screens/playing.png" });
await wait(175);
await p.evaluate(() => window.pilot("normal"));
await wait(8500);
const result = await p.evaluate(async () => {
  const { rec, done, game } = window.movie;
  rec.stop();
  return { data: await done, end: game.time, kills: game.kills, lock: game.maxLocks };
});
writeFileSync("work/flight.webm", Buffer.from(result.data, "base64"));
console.log({ start: record, end: result.end, kills: result.kills, locks: result.lock });
await browser.close();
