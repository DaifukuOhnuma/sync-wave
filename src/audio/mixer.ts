import { buses, type Stage } from "../content/schema";
export type Levels = { gain: number; mute: boolean; solo: boolean; send: number };
export type Mix = Record<string, Levels>;
export function defaults(): Mix {
  return Object.fromEntries(
    buses.map((id) => [
      id,
      { gain: 1, mute: false, solo: false, send: id === "Interactive" ? 0.27 : 0 },
    ]),
  );
}
export function shoulder(x: number) {
  const a = Math.abs(x);
  return Math.sign(x) * (a <= 0.55 ? a : 0.55 + 0.295 * Math.tanh((a - 0.55) / 0.295));
}
export class Mixer {
  strips = new Map<
    string,
    { node: GainNode; send: GainNode; meter: AnalyserNode; buf: Float32Array<ArrayBuffer> }
  >();
  out: WaveShaperNode;
  gate: GainNode;
  delay: DelayNode;
  verb: ConvolverNode;
  constructor(
    public c: AudioContext,
    stage: Stage,
    public mix: Mix,
  ) {
    this.out = c.createWaveShaper();
    this.out.curve = Float32Array.from({ length: 8193 }, (_, i) => shoulder((i - 4096) / 4096));
    this.gate = c.createGain();
    this.gate.connect(this.out).connect(c.destination);
    this.delay = c.createDelay(2);
    this.delay.delayTime.value = 45 / stage.tempo[0].bpm;
    const hi = c.createBiquadFilter();
    hi.type = "highpass";
    hi.frequency.value = 280;
    this.delay.connect(hi);
    this.verb = c.createConvolver();
    const ir = c.createBuffer(2, Math.floor(c.sampleRate * 1.4), c.sampleRate);
    for (let j = 0; j < 2; j++) {
      const ch = ir.getChannelData(j);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.sin(i * i * (13 + j)) * (1 - i / ch.length) ** 4;
    }
    this.verb.buffer = ir;
    const room = c.createGain();
    room.gain.value = 0.54;
    hi.connect(this.verb).connect(room);
    for (const id of [...buses, ...stage.tracks.map((t) => t.id)]) {
      const node = c.createGain(),
        meter = c.createAnalyser(),
        send = c.createGain();
      meter.fftSize = 1024;
      node.connect(meter);
      this.strips.set(id, { node, meter, send, buf: new Float32Array(meter.fftSize) });
      const tr = stage.tracks.find((t) => t.id === id);
      if (!Object.hasOwn(mix, id))
        mix[id] = { gain: tr?.gain ?? 1, mute: false, solo: false, send: tr?.send ?? 0 };
    }
    for (const [id, { node, send }] of this.strips) {
      if (id === "Master") node.connect(this.gate);
      else {
        node.connect(this.bus(buses.some((v) => v === id) ? "Master" : "Music"));
        node.connect(send).connect(this.delay);
      }
    }
    hi.connect(this.bus("Master"));
    room.connect(this.bus("Master"));
    this.apply(true);
  }
  bus(id: string) {
    return this.strips.get(id)!.node;
  }
  apply(initial = false) {
    const tracks = [...this.strips.keys()].slice(buses.length);
    const isolated = tracks.some((id) => this.mix[id].solo),
      solo = buses.slice(0, 4).some((id) => this.mix[id].solo);
    for (const [id, { node, send }] of this.strips) {
      const m = this.mix[id],
        track = tracks.includes(id);
      const audible =
        id === "Master" ||
        m.solo ||
        (track ? !isolated : id === "Music" ? isolated || !solo : !isolated && !solo);
      const set = (p: AudioParam, v: number) =>
        initial ? (p.value = v) : p.setTargetAtTime(v, this.c.currentTime, 0.012);
      set(node.gain, audible && !m.mute ? m.gain : 0);
      set(
        send.gain,
        track && (this.mix.Music.mute || !audible || (solo && !this.mix.Music.solo && !isolated))
          ? 0
          : m.send,
      );
    }
  }
  peak(id: string) {
    const s = this.strips.get(id);
    if (!s) return 0;
    s.meter.getFloatTimeDomainData(s.buf);
    let max = 0;
    for (const x of s.buf) max = Math.max(max, Math.abs(x));
    return max;
  }
  stop() {
    this.gate.gain.setTargetAtTime(0, this.c.currentTime, 0.018);
    setTimeout(() => {
      this.out.disconnect();
      this.verb.disconnect();
      this.delay.disconnect();
      for (const s of this.strips.values()) {
        s.node.disconnect();
        s.send.disconnect();
      }
    }, 155);
  }
}
