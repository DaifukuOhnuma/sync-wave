import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { Of } from "../content/schema";
import { active, clamp } from "../core/time";
import { ASPECT, type Point } from "../input/aim";
import type { Actor } from "./runner";

type Key = Of<"camera">;
const d = Math.PI / 180;
export function pose(rail: Key[], tick: number) {
  const a = active(rail, tick),
    i = rail.indexOf(a),
    b = rail[i + 1] ?? a;
  const t = clamp((tick - a.tick) / (b.tick - a.tick || 1));
  const before = rail[i - 1] ?? a,
    after = rail[i + 2] ?? b;
  const length = b.tick - a.tick;
  // A half-bar gate shot and a long glide share one tangent in time.
  // Harmonic slopes avoid reversing through walls between uneven keys.
  const slope = (x: number, y: number) => (x * y > 0 ? (2 * x * y) / (x + y) : 0);
  const mix = (key: "x" | "y" | "z" | "pitch" | "yaw" | "roll" | "fov") => {
    const p = a[key],
      q = b[key];
    if (!length || a.curve === "linear") return MathUtils.lerp(p, q, t);
    const speed = (q - p) / length;
    const entry = before === a ? speed : slope((p - before[key]) / (a.tick - before.tick), speed);
    const exit = after === b ? speed : slope(speed, (after[key] - q) / (after.tick - b.tick));
    return (
      MathUtils.lerp(p, q, t * t * (3 - 2 * t)) + t * (1 - t) * length * ((1 - t) * entry - t * exit)
    );
  };
  return {
    x: mix("x"),
    y: mix("y"),
    z: mix("z"),
    pitch: mix("pitch"),
    yaw: mix("yaw"),
    roll: mix("roll"),
    fov: mix("fov"),
  };
}
export type Flight = { origin: ReturnType<typeof pose>; exit: ReturnType<typeof pose> };

// Simulation and WebGL consume the same transform. A target's mesh never
// changes scale to compensate for depth, FOV or steering.
export class Space {
  center = new Vector3();
  position = new Vector3();
  rotation = new Quaternion();
  inverse = new Quaternion();
  local = new Vector3();
  euler = new Euler();
  fov = 60;
  k = Math.tan(Math.PI / 6);
  motion = true;
  constructor(public rail: Key[]) {}
  path(born: number, duration: number): Flight {
    return { origin: pose(this.rail, born), exit: pose(this.rail, born + duration) };
  }
  update(tick: number, ship: Point) {
    const p = pose(this.rail, tick);
    const bank = this.motion ? 1 : 0.14;
    const dx = ship.x * bank * 6.7,
      dy = (ship.y + 0.69) * bank * 6;
    this.center.set(p.x, p.y, p.z);
    this.position.set(p.x + dx, p.y + dy, p.z);
    this.rotation.setFromEuler(
      this.euler.set(
        p.pitch * d * (this.motion ? 1 : 0.42) - dy / 58,
        p.yaw * d * (this.motion ? 1 : 0.42) + dx / 58,
        p.roll * d * bank,
        "YXZ",
      ),
    );
    this.inverse.copy(this.rotation).invert();
    this.fov = this.motion ? p.fov : 60 + (p.fov - 60) * 0.32;
    this.k = Math.tan((this.fov * d) / 2);
  }
  project(a: Actor) {
    const v = this.local.copy(a.world).sub(this.position).applyQuaternion(this.inverse);
    a.depth = -v.z;
    const plane = Math.max(0.01, a.depth) * this.k;
    a.x = v.x / plane / ASPECT;
    a.y = v.y / plane;
    a.radius = clamp(a.size / plane, 0.034, 0.33);
  }
  // Aimed threats travel from the attacker's world position to our near plane.
  at(p: Point, z: number, out: Vector3) {
    return out
      .set(p.x * z * this.k * ASPECT, p.y * z * this.k, -z)
      .applyQuaternion(this.rotation)
      .add(this.position);
  }
  fly(a: Actor, x: number, y: number, z: number, age: number, f: number) {
    const { origin: from, exit: to } = a.path,
      w = a.wave;
    const line = w.path === "Line" || w.path === "Return";
    // Bow the row in Z. Other formations also twist around the rail.
    const ripple = line
      ? -0.24 * f * f + 0.085 * Math.sin(5 * age + f * 2)
      : 0.19 * Math.sin(2 * Math.PI * (age * 0.79 + a.i / w.count));
    const depth0 = w.z * (1 + ripple) + z;
    const travel = age * (0.76 + 0.24 * age);
    const lane = depth0 * (0.85 - 0.682 * travel);
    // Split into two banks once the player has had time to play the phrase.
    // A late dive past the camera leaves the following row visible.
    const slip = clamp((age - 0.56) / 0.44) ** 2;
    const bank = a.i % 2 ? 1 : -1;
    const sweep = (f < 0 ? -1 : 1) * (w.path === "Return" ? -1 : 1) * slip * (5 + 5 * Math.abs(f));
    const lift = slip * bank * (12 + 3 * Math.cos(a.i * 1.76));
    const originX = MathUtils.lerp(from.x, to.x, age * 0.55);
    const originY = MathUtils.lerp(from.y, to.y, age * 0.55);
    // The convergence plane is authored at a 60° reference lens. Neither
    // instantaneous camera orientation nor live FOV drives the trajectory.
    a.world.set(
      originX + sweep + lane * (x * w.spread + w.x) * ASPECT * 0.57735,
      originY + lift + lane * (y * w.spread + w.y) * 0.57735,
      MathUtils.lerp(from.z - depth0, to.z - 5 + slip * 5, travel),
    );
    this.project(a);
    a.valid = w.target && a.depth > 1;
  }
}
