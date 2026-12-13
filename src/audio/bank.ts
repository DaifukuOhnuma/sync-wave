import type { Asset } from "../content/schema";
import { Decoder } from "./decoder";
export type Files = Map<string, Blob>;
export async function hash(b: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", b);
  return Array.from(new Uint8Array(h), (x) => x.toString(16).padStart(2, "0")).join("");
}
export async function fileFor(a: Asset, files: Files) {
  const blob = files.get(a.path);
  if (blob) return blob;
  const r = await fetch("./" + a.path);
  if (!r.ok) throw Error(a.path + " / HTTP " + r.status);
  return r.blob();
}
export function checkWav(data: ArrayBuffer) {
  const v = new DataView(data);
  const text = (p: number) => String.fromCharCode(...new Uint8Array(data, p, 4));
  if (
    data.byteLength < 44 ||
    text(0) !== "RIFF" ||
    text(8) !== "WAVE" ||
    v.getUint32(4, true) + 8 > data.byteLength
  )
    throw Error("破損した WAV");
  let fmt = 0,
    channels = 0,
    rate = 0,
    bits = 0,
    size = 0;
  for (let i = 12; i + 8 <= v.byteLength; ) {
    const len = v.getUint32(i + 4, true);
    if (i + 8 + len > v.byteLength) throw Error("不正な WAV 長");
    if (text(i) === "fmt " && len >= 16) {
      fmt = v.getUint16(i + 8, true);
      channels = v.getUint16(i + 10, true);
      rate = v.getUint32(i + 12, true);
      bits = v.getUint16(i + 22, true);
      if (fmt === 65534 && len >= 40) fmt = v.getUint16(i + 32, true);
    }
    if (text(i) === "data") size = len;
    i += 8 + len + (len % 2);
  }
  const frames = (size * 8) / bits / channels;
  if (
    ![44100, 48000].includes(rate) ||
    ![1, 2].includes(channels) ||
    !((fmt === 1 && [16, 24, 32].includes(bits)) || (fmt === 3 && bits === 32)) ||
    !Number.isInteger(frames) ||
    frames <= 0 ||
    frames > 360 * rate
  )
    throw Error("WAV は 44.1 / 48 kHz、mono / stereo、PCM 16 / 24 / 32 または float32、360秒以内");
  return { rate: rate as Asset["rate"], channels, frames };
}
export class Bank {
  buffers = new Map<string, AudioBuffer>();
  pending = new Map<string, Promise<AudioBuffer>>();
  private backward = new Map<string, AudioBuffer>();
  // Never reverse a shared WAV in place. Limit derived buffers to short
  // accents even if the project author replaces a sample with a long stem.
  reverse(id: string) {
    const cached = this.backward.get(id);
    if (cached) return cached;
    const src = this.buffers.get(id);
    if (!src || src.duration > 2) return;
    const b = this.ctx.createBuffer(src.numberOfChannels, src.length, src.sampleRate);
    for (let i = 0; i < b.numberOfChannels; i++) {
      const dest = b.getChannelData(i);
      dest.set(src.getChannelData(i));
      dest.reverse();
    }
    this.backward.set(id, b);
    return b;
  }
  decoder?: Decoder;
  disposed = false;
  constructor(
    public ctx: BaseAudioContext,
    public files: Files,
  ) {}
  get bytes() {
    let size = 0;
    for (const b of this.buffers.values()) size += b.length * b.numberOfChannels * 4;
    for (const b of this.backward.values()) size += b.length * b.numberOfChannels * 4;
    return size;
  }
  async decode(a: Asset) {
    const data = await (await fileFor(a, this.files)).arrayBuffer();
    if (data.byteLength > 80 * 1024 ** 2 || (await hash(data)) !== a.sha256)
      throw Error(a.path + " SHA-256 不一致");
    if (this.disposed) throw Error("cancelled");
    let b: AudioBuffer;
    if (a.path.endsWith(".ogg")) {
      this.decoder ??= new Decoder();
      const r = await this.decoder.decodeFile(a.id, data);
      if (r.samplesDecoded !== a.frames || r.errors.length || r.channelData.length !== a.channels)
        throw Error(a.path + " Opus 長が一致しません " + r.samplesDecoded);
      b = this.ctx.createBuffer(a.channels, a.frames, 48000);
      r.channelData.forEach((ch, i) => {
        b.getChannelData(i).set(ch);
      });
    } else {
      const info = checkWav(data);
      if (info.frames !== a.frames || info.channels !== a.channels || info.rate !== a.rate)
        throw Error(a.path + " WAV 長が一致しません");
      b = await this.ctx.decodeAudioData(data);
    }
    if (!this.disposed) this.buffers.set(a.id, b);
    return b;
  }
  load(a: Asset): Promise<AudioBuffer> {
    const b = this.buffers.get(a.id);
    if (b) return Promise.resolve(b);
    const p = this.pending.get(a.id);
    if (p) return p;
    const job = this.decode(a).finally(() => this.pending.delete(a.id));
    this.pending.set(a.id, job);
    return job;
  }
  dispose() {
    this.disposed = true;
    void this.decoder?.free();
    this.buffers.clear();
    this.backward.clear();
  }
}
