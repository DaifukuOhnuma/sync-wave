// Real master recording + exact 120 Hz input replay rendered at 32 fps.
// At 128 BPM we get 15 unique images per beat, without frame interpolation.
import { chromium } from "playwright";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const root = "work/crossings",
  output = "docs/qa/m1",
  cuts = [16, 72],
  frames = 300;
mkdirSync(root, { recursive: true });
const records = [];
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const p = await browser.newPage({ viewport: { width: 640, height: 360 } });
const issues = [];
p.on("pageerror", (e) => issues.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") issues.push(m.text());
});
try {
  await p.goto((process.argv[2] ?? "http://127.0.0.1:4173") + "/?qa");
  await p.getByRole("button", { name: "Start", exact: true }).click();
  await p.waitForFunction(() => window.qa().mode === "play");
  await p.evaluate(async () => {
    const c = window.qa().score.c;
    const code = `
   class PCM extends AudioWorkletProcessor {
    constructor(options){
     super();this.start=options.processorOptions.start;
     this.data=new Float32Array(Math.round(9.375*sampleRate)*2)
    }
    process([input]){
     const at=currentFrame-this.start;
     for(let j=Math.max(-at,0);j<128 && 2*(at+j)<this.data.length;j++){
      for(let k=0;k<2;k++)this.data[(at+j)*2+k]=input[k]?.[j]??0;
     }
     if((at+128)*2>=this.data.length){
      this.port.postMessage(this.data,[this.data.buffer]); return false;
     }
     return true;
    }
   }
   registerProcessor("crossing",PCM);
  `;
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    await c.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
  });
  for (const bar of cuts) {
    const { data, ...record } = await p.evaluate(async (cut) => {
      const first = cut - 4,
        start = first - 0.25;
      window.pilot("normal");
      await window.seek(start);
      const { score: s, game: g, view: v } = window.qa(),
        ctx = s.c;
      const at = Math.round(s.clock.at(first * 3840) * ctx.sampleRate);
      const pcm = new AudioWorkletNode(ctx, "crossing", {
        channelCount: 2,
        channelCountMode: "explicit",
        processorOptions: { start: at },
      });
      const out = new Promise((resolve) => {
        pcm.port.onmessage = (e) => resolve(e.data);
      });
      s.mixer.out.connect(pcm);
      pcm.connect(ctx.destination);
      const margin = at - Math.round(ctx.currentTime * ctx.sampleRate);
      const controls = [],
        samples = [];
      const act = g.aim.act.bind(g.aim),
        drive = g.drive.bind(g),
        base = v.draw.bind(v);
      g.aim.act = (a, b, c, p) => {
        controls.push([g.frames, a, b, c, p ? { x: p.x, y: p.y } : null]);
        return act(a, b, c, p);
      };
      g.drive = () => {
        controls.push([g.frames, "drive"]);
        return drive();
      };
      v.draw = (run) => {
        samples.push({ step: run.frames, level: v.level, strikes: v.strikes.slice(), score: run.score });
        base(run);
      };
      const buffer = await out;
      pcm.disconnect();
      s.mixer.out.disconnect(pcm);
      v.draw = base;
      window.record = { controls, samples, stage: g.stage, start, first };
      const data = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.readAsDataURL(new Blob([buffer]));
      });
      return {
        data,
        cut,
        margin,
        rate: ctx.sampleRate,
        recordedFrames: buffer.length / 2,
        controls: controls.length,
        shots: g.volleys,
        gateHits: g.route.gates[0].hits,
        arrival: g.route.arrival(g.route.gates[0]) / 3840,
        sweeps: [...s.scheduled].filter((k) => k.startsWith("swell:")),
        late: s.late,
      };
    }, bar);
    await p.keyboard.press("Escape");
    assert.equal(await p.evaluate(() => window.qa().mode), "pause");
    assert(record.margin > 0 && record.arrival === bar && record.sweeps.length === 2);
    writeFileSync(root + "/" + bar + ".f32", Buffer.from(data, "base64"));
    console.log("recorded", record);
    await p.setViewportSize({ width: 1024, height: 576 });
    await p.evaluate(() => {
      const { game, view: v, quality } = window.qa();
      const r = window.record;
      quality.level = 2;
      v.resetScale();
      const g = new game.constructor(r.stage, () => {}, false, r.start * 3840);
      const layer = document.createElement("canvas");
      layer.width = 1024;
      layer.height = 576;
      const c = layer.getContext("2d");
      let i = 0,
        j = 0;
      window.renderFrame = (frame) => {
        const tick = r.first * 3840 + frame * 64;
        const last = Math.floor(g.clock.seconds(tick) * 120 + 1e-7);
        while (i < r.controls.length && r.controls[i][0] <= last) {
          const [step, a, b, key, point] = r.controls[i++];
          g.advance(g.clock.ticks(step / 120));
          if (a === "drive") g.drive();
          else g.aim.act(a, b, key, point ?? undefined);
        }
        g.advance(tick);
        while (j + 1 < r.samples.length && r.samples[j + 1].step <= last) j++;
        const sample = r.samples[j];
        if (sample.step <= last && sample.score !== g.score)
          throw Error("Input replay diverged on frame " + frame);
        v.level = sample.level;
        v.strikes = sample.strikes;
        v.draw(g);
        c.drawImage(v.canvas, 0, 0, 1024, 576);
        c.drawImage(v.hud, 0, 0, 1024, 576);
        const { charge, rush } = v.field.lattice.crossing;
        return {
          error: v.gl.getContext().getError(),
          charge,
          rush,
          frame,
          scene: g.sky.scene,
          jpeg: layer.toDataURL("image/jpeg", 0.97).split(",")[1],
        };
      };
    });
    const film = [];
    for (let n = 0; n < frames; n++) {
      const { jpeg, ...state } = await p.evaluate((index) => window.renderFrame(index), n);
      assert.equal(state.error, 0);
      if (n % 15 === 0) film.push(state);
      const file = frames * records.length + n;
      writeFileSync(root + "/" + String(file).padStart(4, "0") + ".jpg", Buffer.from(jpeg, "base64"));
      if (n % 75 === 0) console.log("render", bar, n);
    }
    assert.equal(film[16].rush, 1);
    records.push({ ...record, film });
    await p.setViewportSize({ width: 640, height: 360 });
  }
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
for (const index of [0, 160, 225, 240, 286, 415, 520, 540, 590]) {
  const frame = String(index).padStart(4, "0");
  copyFileSync(root + "/" + frame + ".jpg", output + "/screens/gate-" + frame + ".jpg");
}
writeFileSync(output + "/crossings.json", JSON.stringify(records, null, 2) + "\n");
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-y",
  "-framerate",
  "32",
  "-i",
  root + "/%04d.jpg",
  ...records.flatMap((r) => [
    "-f",
    "f32le",
    "-ac",
    "2",
    "-ar",
    String(r.rate),
    "-i",
    root + "/" + r.cut + ".f32",
  ]),
  "-filter_complex",
  "[1:a]afade=t=in:d=0.02,afade=t=out:st=9.33:d=0.045[a0];[2:a]afade=t=in:d=0.02,afade=t=out:st=9.33:d=0.045[a1];[a0][a1]concat=n=2:v=0:a=1,volume=-0.8dB[a]",
  "-map",
  "0:v",
  "-map",
  "[a]",
  "-c:v",
  "libx264",
  "-preset",
  "fast",
  "-crf",
  "23",
  "-maxrate",
  "2950k",
  "-bufsize",
  "4200k",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-b:a",
  "192k",
  "-movflags",
  "+faststart",
  output + "/crossings.mp4",
]);
