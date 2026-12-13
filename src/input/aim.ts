import { clamp, STEP } from "../core/time";
export const ASPECT = 16 / 9;
export const MAX_LOCKS = 8;
export type Device = "mouse" | "touch" | "pad";
export type Point = { x: number; y: number };
export type Target = Point & {
  id: string;
  depth: number;
  radius: number;
  valid: boolean;
  hp: number;
  gate?: unknown;
};
// A gate counts distinct releases. Combat targets take one hit per reserved slot.
export const lockLimit = (t: Target) => Math.min(t.gate ? 1 : MAX_LOCKS, t.hp);
export type Action = "begin" | "aim" | "end" | "cancel" | "pause" | "overdrive";
export const controls = {
  mouse: 1,
  pad: 1,
  touch: 1,
  assist: 0.066,
  offset: 0,
  dead: 0.16,
  vibrate: false,
  left: false,
};
export function point(
  x: number,
  y: number,
  rect: Pick<DOMRect, "width" | "height" | "left" | "top">,
  offset = 0,
  sensitivity = 1,
) {
  return {
    x: clamp((((x - rect.left) * 2) / rect.width - 1) * sensitivity, -1, 1),
    y: clamp((1 - (2 * (y - rect.top - offset)) / rect.height) * sensitivity, -1, 1),
  };
}
function entry(a: Point, b: Point, p: Target, assist: number) {
  const dx = (b.x - a.x) * ASPECT,
    dy = b.y - a.y,
    x = (a.x - p.x) * ASPECT,
    y = a.y - p.y;
  const c = x * x + y * y - (p.radius + assist) ** 2;
  if (c <= 0) return 0;
  const d = dx * dx + dy * dy,
    h = x * dx + y * dy,
    f = h * h - d * c;
  if (d === 0 || f < 0 || h > 0) return Infinity;
  return (-h - Math.sqrt(f)) / d;
}
export function available(p: Target) {
  return (
    p.hp > 0 && p.valid && p.depth > 1 && p.depth <= 180 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1
  );
}
export class Aim {
  owner = "";
  device: Device = "mouse";
  pos: Point = { x: 0, y: 0 };
  locks: string[] = [];
  tick = 0;
  private next = new Map<string, number>();
  constructor(
    public targets: () => Target[],
    public fire: (ids: string[]) => void,
    public onLock: (id: string, n: number) => void,
    public assist = 0.066,
  ) {}
  cancel() {
    this.owner = "";
    this.locks = [];
    this.next.clear();
  }
  count(id: string) {
    let n = 0;
    for (const lock of this.locks) if (lock === id) n++;
    return n;
  }
  advance(tick: number) {
    if (tick <= this.tick) return;
    this.tick = tick;
    if (this.owner) this.sweep(this.pos, this.pos);
  }
  sweep(a: Point, b: Point) {
    // Only fully covered targets are occluded. Partial overlap remains traceable.
    const visible = this.targets().filter(available);
    const targets = visible.filter(
      (p) =>
        !visible.some(
          (q) =>
            q.depth < p.depth &&
            q.radius >= p.radius &&
            Math.hypot((q.x - p.x) * ASPECT, q.y - p.y) + p.radius <= q.radius,
        ),
    );
    // Drop invalid slots and excess hits in acquisition order, including at release.
    const kept = new Map<string, number>();
    this.locks = this.locks.filter((id) => {
      const t = targets.find((t) => t.id === id);
      const n = kept.get(id) ?? 0;
      if (!t || n >= lockLimit(t)) return false;
      kept.set(id, n + 1);
      return true;
    });
    // A sweep can collect a first hit. Extra hits require uninterrupted contact
    // at the endpoint. Leaving keeps the slots but drops all partial dwell time.
    const previous = this.next;
    this.next = new Map();
    if (!this.owner || this.locks.length === MAX_LOCKS) return;
    const hits = targets.map((t) => ({ t, i: entry(a, b, t, this.assist) })).filter((h) => h.i <= 1);
    hits.sort((a, b) => a.i - b.i || a.t.depth - b.t.depth || a.t.id.localeCompare(b.t.id));
    for (const { t } of hits) {
      let n = kept.get(t.id) ?? 0;
      const limit = lockLimit(t);
      if (n >= limit) continue;
      const inside = entry(b, b, t, this.assist) === 0;
      const due = previous.get(t.id) ?? this.tick + STEP;
      const repeat = inside && this.tick + 1e-7 >= due;
      if (!n || repeat) {
        this.locks.push(t.id);
        kept.set(t.id, ++n);
        this.onLock(t.id, this.locks.length);
        if (this.locks.length === MAX_LOCKS) {
          this.next.clear();
          break;
        }
      }
      if (n < limit && inside) this.next.set(t.id, repeat ? due + STEP : due);
    }
  }
  act(action: Exclude<Action, "pause" | "overdrive">, device: Device, key: string, p = this.pos) {
    if (this.owner && this.owner !== key) return;
    if (action === "cancel") return this.cancel();
    if (action === "end" && !this.owner) return;
    this.device = device;
    if (action === "begin" && !this.owner) {
      this.owner = key;
      this.pos = p;
    }
    if (this.owner) this.sweep(this.pos, p);
    this.pos = p;
    if (action === "end") {
      const ids = this.locks;
      this.cancel();
      if (ids.length) this.fire(ids);
    }
  }
}
export function stick(p: Point, x: number, y: number, dt: number, c = controls) {
  const l = Math.hypot(x, y);
  if (l <= c.dead) return p;
  const k = (((Math.min(1, l) - c.dead) / (1 - c.dead)) ** 1.55 * c.pad * dt * 2.9) / l;
  return { x: clamp(p.x + (x * k) / ASPECT, -1, 1), y: clamp(p.y - y * k, -1, 1) };
}
export class Buttons {
  prev: number[] = [];
  armed = false;
  reset() {
    this.armed = false;
    this.prev = [];
  }
  poll(v: number[]) {
    if (!this.armed) {
      this.armed = v.every((n) => n < 0.18);
      return [];
    }
    const keys: string[] = [];
    v.forEach((n, i) => {
      const down = this.prev[i] > 0.5;
      const next = n >= (down ? 0.28 : 0.57);
      this.prev[i] = +next;
      if (next && !down)
        keys.push(
          [
            "ok",
            "back",
            "",
            "",
            "",
            "drive",
            "",
            "down",
            "",
            "pause",
            "",
            "",
            "upMenu",
            "downMenu",
            "left",
            "right",
          ][i],
        );
      if (!next && down && i === 7) keys.push("up");
    });
    return keys;
  }
}
