// Record the actual master and interactive bus against one AudioContext sample clock.
// Invoke against a built game served on localhost. No desktop or microphone capture.
import { chromium } from "playwright";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const root = "docs/qa/m1";
mkdirSync("work", { recursive: true });
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
});
const p = await browser.newPage({ viewport: { width: 640, height: 360 } });
p.on("pageerror", (e) => console.log(e.message));
await p.goto((process.argv[2] ?? "http://localhost:4173") + "/?qa");
await p.getByRole("button", { name: "Start", exact: true }).click();
await p.waitForFunction(() => window.qa().mode === "play");
await p.evaluate(async () => {
  const ctx = window.qa().score.c;
  const code = `
 class Take extends AudioWorkletProcessor{
 constructor(o){
   super();
   this.start=o.processorOptions.start;
   this.n=15*sampleRate;
   this.data=new Float32Array(4*this.n);
 }
 process(inputs){
   const a=currentFrame-this.start;
   for(let j=Math.max(-a,0);j<128 && a+j<this.n;j++){
     for(let ch=0;ch<4;ch++){
       this.data[(a+j)*4+ch]=inputs[ch>>1]?.[ch%2]?.[j]??0;
     }
   }
   if(a+128>=this.n){
     this.port.postMessage(this.data,[this.data.buffer]);
     return false;
   }
   return true;
 }
 }
 registerProcessor("take",Take)
 `;
  const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  await ctx.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
});
const results = [];
for (const mode of ["rest", "taps", "sweep"]) {
  const result = await p.evaluate(async (mode) => {
    await window.seek(0);
    const { game: g, score: s } = window.qa();
    const c = s.c,
      rate = c.sampleRate;
    const start = Math.round(s.clock.origin * rate);
    const capture = new AudioWorkletNode(c, "take", {
      numberOfInputs: 2,
      channelCount: 2,
      channelCountMode: "explicit",
      processorOptions: { start },
    });
    s.mixer.out.connect(capture, 0, 0);
    s.mixer.bus("Interactive").connect(capture, 0, 1);
    capture.connect(c.destination);
    const firstFrameMargin = start - Math.round(c.currentTime * rate);
    const take = new Promise((resolve) => {
      capture.port.onmessage = (e) => resolve(e.data);
    });
    const script = [];
    const rows = [8, 8];
    for (let i = 0; i < rows.length; i++) {
      const start = i * 4 * 3840,
        n = rows[i],
        order = Array.from({ length: n }, (_, k) => k);
      if (i % 2) order.reverse();
      const row = "wave" + start;
      if (mode === "taps") {
        const keys = [0, 2, 3, 1, 5, 4, 7, 6];
        const onsets = [2, 5, 8, 10, 16, 19, 24, 30];
        for (const [k, j] of keys.entries()) {
          script.push({ row, indices: [i === 1 ? 7 - j : j], tick: start + 240 * onsets[k] });
        }
      }
      if (mode === "sweep") script.push({ row, indices: order, tick: start + 6 * 240 });
    }
    const events = [];
    const timer = setInterval(() => {
      const next = script[0];
      if (!next || next.tick > g.tick) return;
      script.shift();
      const targets = next.indices
        .map((i) => g.actors.find((a) => a.wave.id === next.row && a.i === i && a.hp > 0))
        .filter(Boolean);
      if (!targets.length) return;
      const old = new Set(s.strikes);
      g.aim.act("begin", "mouse", "gesture", targets[0]);
      for (const a of targets) g.aim.act("aim", "mouse", "gesture", a);
      g.aim.act("end", "mouse", "gesture");
      const played = s.strikes.filter((n) => !old.has(n));
      if (played.length)
        events.push({
          row: next.row,
          release: +(c.currentTime - s.clock.origin).toFixed(4),
          pitch: played.map((n) => n.pitch),
          at: played.map((n) => +s.clock.seconds(n.tick).toFixed(4)),
        });
    }, 10);
    const pcm = await take;
    clearInterval(timer);
    capture.disconnect();
    const bytes = new Uint8Array(pcm.buffer);
    let data = "";
    for (let i = 0; i < bytes.length; i += 24576)
      data += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
    return {
      data,
      rate,
      events,
      firstFrameMargin,
      mode,
      volleys: g.volleys,
      locks: g.maxLocks,
      late: s.late,
    };
  }, mode);
  const { data, ...metrics } = result;
  console.log(
    mode,
    metrics.firstFrameMargin,
    metrics.volleys,
    metrics.locks,
    metrics.events.slice(0, 2),
  );
  const pcm = Buffer.from(data, "base64");
  assert.equal(pcm.length, 15 * metrics.rate * 16);
  assert.ok(metrics.firstFrameMargin > 0);
  if (mode === "rest") assert.equal(metrics.volleys, 0);
  else {
    assert.equal(metrics.volleys, mode === "taps" ? 16 : 2);
    assert.equal(metrics.events.flatMap((e) => e.pitch).length, 16);
  }
  if (mode === "sweep") assert.deepEqual(metrics.events[0].pitch, [62, 65, 69, 72, 74, 76, 77, 81]);
  const raw = "work/" + mode + ".f32";
  writeFileSync(raw, pcm);
  for (const [name, channels] of [
    [mode, "c0=c0|c1=c1"],
    ["part-" + mode, "c0=c2|c1=c3"],
  ]) {
    const out =
      name.startsWith("part-") && mode !== "sweep"
        ? "work/" + name + ".wav"
        : root + "/listen/" + name + ".mp3";
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-y",
      "-f",
      "f32le",
      "-ar",
      String(metrics.rate),
      "-ac",
      "4",
      "-i",
      raw,
      "-af",
      "pan=stereo|" + channels + ",afade=t=out:st=14.88:d=0.12,volume=-1.5dB",
      ...(out.endsWith(".mp3") ? ["-c:a", "libmp3lame", "-b:a", "224k"] : []),
      out,
    ]);
  }
  results.push(metrics);
}
writeFileSync(root + "/gestures.json", JSON.stringify(results, null, 2) + "\n");
await browser.close();
