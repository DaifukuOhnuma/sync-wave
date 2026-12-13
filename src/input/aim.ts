import { clamp } from "../core/time";
export const ASPECT = 16 / 9;
export type Device = "mouse" | "touch" | "pad";
export type Point = { x: number; y: number };
export type Target = Point & { id: string; depth: number; radius: number; valid: boolean };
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
  return p.valid && p.depth > 1 && p.depth <= 180 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1;
}
export class Aim {
  owner = "";
  device: Device = "mouse";
  pos: Point = { x: 0, y: 0 };
  locks: string[] = [];
  constructor(
    public targets: () => Target[],
    public fire: (ids: string[]) => void,
    public onLock: (id: string, n: number) => void,
    public assist = 0.066,
  ) {}
  cancel() {
    this.owner = "";
    this.locks = [];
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
    this.locks = this.locks.filter((id) => targets.some((t) => t.id === id));
    if (!this.owner || this.locks.length === 8) return;
    const hits = targets.map((t) => ({ t, i: entry(a, b, t, this.assist) })).filter((h) => h.i <= 1);
    hits.sort((a, b) => a.i - b.i || a.t.depth - b.t.depth || a.t.id.localeCompare(b.t.id));
    for (const { t } of hits)
      if (!this.locks.includes(t.id) && this.locks.length < 8) {
        this.locks.push(t.id);
        this.onLock(t.id, this.locks.length);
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
