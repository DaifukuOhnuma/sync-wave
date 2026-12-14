export const PPQ = 960,
  BAR = 4 * PPQ,
  STEP = PPQ / 4;
export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
export const grid = (tick: number, unit = STEP) => Math.ceil(tick / unit) * unit;
export const position = (tick: number) =>
  [Math.floor(tick / BAR) + 1, (Math.floor(tick / PPQ) % 4) + 1, Math.floor(tick % PPQ)].join(":");
export const sorted = <T extends { tick: number }>(a: T[]) => a.slice().sort((a, b) => a.tick - b.tick);
export function active<T extends { tick: number }>(a: T[], t: number) {
  let i = 0;
  while (i + 1 < a.length && a[i + 1].tick <= t) i++;
  return a[i];
}
export class Transport {
  origin = 0;
  constructor(public bpm: number) {}
  seconds(tick: number) {
    return (tick * 60) / (this.bpm * PPQ);
  }
  ticks(seconds: number) {
    return (seconds * this.bpm * PPQ) / 60;
  }
  sample(tick: number, rate = 48000) {
    return Math.round(this.seconds(tick) * rate);
  }
  start(clock: number, tick = 0) {
    this.origin = clock - this.seconds(tick);
  }
  at(tick: number) {
    return this.origin + this.seconds(tick);
  }
  now(clock: number) {
    return Math.max(0, this.ticks(clock - this.origin));
  }
  phrase(tick: number) {
    return Math.floor(tick / (BAR * 8));
  }
}
export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
