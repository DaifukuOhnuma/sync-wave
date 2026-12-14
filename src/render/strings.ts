import * as T from "three";
import type { Strike } from "../audio/lead";
import { PPQ, clamp } from "../core/time";
import type { Runner } from "../game/runner";
import { ASPECT, type Point } from "../input/aim";
import { spectrum } from "./resonance";

const colors = spectrum.map((c) => new T.Color(c).convertLinearToSRGB());
const tau = Math.PI * 2;
const capacity = 2048;

// One dynamic ribbon batch in the camera rig. A reservation is an unplucked
// string. Its contact stays at the last known projected position, including
// when an enemy is removed from the simulation on release.
export class Strings extends T.Mesh<T.BufferGeometry, T.ShaderMaterial> {
  private pos = new T.BufferAttribute(new Float32Array(capacity * 4 * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  private dye = new T.BufferAttribute(new Float32Array(capacity * 4 * 3), 3).setUsage(
    T.DynamicDrawUsage,
  );
  private p = new T.Vector3();
  private q = new T.Vector3();
  private a = new T.Vector3();
  private b = new T.Vector3();
  private normal = new T.Vector3();
  private used = 0;
  private lens = 1;
  private bright = 1;
  held = 0;
  ringing = 0;
  constructor() {
    super(
      new T.BufferGeometry(),
      new T.ShaderMaterial({
        vertexShader: `
        attribute float side;
        attribute vec3 dye;
        varying vec3 light;
        varying float u;
        void main(){
          light=dye;
          u=side;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
        fragmentShader: `
        varying vec3 light;
        varying float u;
        void main(){
          float x=abs(u);
          float a=.47*(1.-x)*(1.-x)+.83*(1.-smoothstep(.04,.24,x));
          gl_FragColor=vec4(light*a,1.);
        }`,
        transparent: true,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    this.material.forceSinglePass = true;
    const index = [],
      side = [];
    for (let i = 0; i < capacity; i++) {
      const k = i * 4;
      index.push(k, k + 1, k + 2, k + 1, k + 2, k + 3);
      side.push(-1, 1, -1, 1);
    }
    this.geometry.setIndex(index);
    this.geometry.setAttribute("position", this.pos);
    this.geometry.setAttribute("dye", this.dye);
    this.geometry.setAttribute("side", new T.Float32BufferAttribute(side, 1));
    this.frustumCulled = false;
    this.renderOrder = 3;
  }
  private strip(from: T.Vector3, to: T.Vector3, width: number, color: T.Color, energy: number) {
    if (this.used >= capacity) return;
    const n = this.normal
      .crossVectors(from, to)
      .normalize()
      .multiplyScalar(width * this.lens);
    const k = this.used++ * 4;
    const e = energy * this.bright;
    for (let i = 0; i < 4; i++) {
      const v = i < 2 ? from : to,
        f = i % 2 ? v.z : -v.z;
      this.pos.setXYZ(k + i, v.x + f * n.x, v.y + f * n.y, v.z + f * n.z);
      this.dye.setXYZ(k + i, color.r * e, color.g * e, color.b * e);
    }
  }
  private point(dst: T.Vector3, pos: Point, z: number) {
    return dst.set(pos.x * ASPECT * z * this.lens, pos.y * z * this.lens, -z);
  }
  private cord(
    g: Runner,
    target: Point,
    depth: number,
    color: T.Color,
    bend: number,
    pulse: number,
    power: number,
  ) {
    const { a, b, p, q } = this;
    this.point(a, g.ship, 6);
    a.x += Math.sign(target.x - g.ship.x) * 0.48;
    this.point(b, target, depth);
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      // Equal projected steps keep the pulse readable on very long strings.
      const u = (t * a.z) / (b.z * (1 - t) + a.z * t);
      p.lerpVectors(a, b, u);
      const d = 4 * t * (1 - t) * -p.z * this.lens;
      p.x += bend * d;
      p.y += 0.12 * d;
      const w = clamp(1 - Math.abs(t - pulse) * 5);
      if (i) this.strip(q, p, 0.007 + 0.021 * w, color, power * (0.72 + 0.4 * t) + w * 1.4);
      q.copy(p);
    }
  }
  private plume(n: Strike, color: T.Color, age: number, depth: number, detail: number) {
    const { a, p, q } = this;
    this.point(a, n, depth);
    const u = 1 - (1 - age) ** 3;
    const r = depth * this.lens * (0.016 + 0.21 * u);
    const angle = n.degree * 0.93 + n.tick * 0.001 + u * 0.44;
    const level = (1 - age) ** 1.55 * n.gain * 3;
    // A rotating broken ellipse and splinters flying out of its plane.
    for (let j = 0; j <= 32; j++) {
      const t = (j * tau) / 32,
        x = r * Math.cos(t),
        y = r * Math.sin(t);
      p.set(
        a.x + x * Math.cos(angle) - 0.56 * y * Math.sin(angle),
        a.y + x * Math.sin(angle) + 0.56 * y * Math.cos(angle),
        a.z + 0.79 * y,
      );
      if (j && j % 8 > 1) this.strip(q, p, 0.009, color, level * 0.85);
      q.copy(p);
    }
    const count = [10, 24, 40][detail];
    for (let j = 0; j < count; j++) {
      const t = angle + j * 2.4,
        z = Math.cos(j * 7.4 + angle);
      const d = r * (0.36 + 1.22 * (0.5 + 0.5 * Math.sin(j * 12.32 + angle)));
      p.set(Math.cos(t) * d, Math.sin(t) * d, d * z * 1.35);
      q.copy(p)
        .multiplyScalar(0.64 + 0.31 * u)
        .add(a);
      p.add(a);
      this.strip(q, p, 0.007 + (j % 3) * 0.002, color, level);
    }
  }
  update(
    g: Runner,
    strikes: Strike[],
    options: { flash: boolean; motion: boolean; trails: boolean; level: number },
  ) {
    this.used = this.held = this.ringing = 0;
    this.lens = g.space.k;
    this.bright = options.flash ? 1 : 0.45;
    const animate = options.motion && options.trails;
    for (const [i, id] of g.aim.locks.entries()) {
      const a = g.actors.find((x) => x.id === id && x.valid && x.hp > 0);
      if (!a) continue;
      const phase = animate ? ((g.playTick / PPQ) * 0.68 + i / 8) % 1 : -1;
      this.cord(g, a, a.depth, colors[i], (i - 3.5) * 0.045, phase, 0.55);
      this.held++;
    }
    for (const n of strikes) {
      const elapsed = (g.playTick - n.tick) / PPQ;
      if (elapsed >= 1 || !animate) continue;
      const depth = clamp(n.depth ?? 24, 7, 105);
      const color = colors[n.degree];
      if (elapsed < 0.14) {
        const pulse = elapsed < -0.24 ? -1 : clamp(1 + elapsed / 0.24);
        this.cord(
          g,
          n,
          depth,
          color,
          (n.degree - 3.5) * 0.045,
          pulse,
          elapsed < 0 ? 0.32 : 0.8 * (1 - elapsed / 0.14),
        );
      }
      if (elapsed >= 0) {
        this.ringing++;
        this.plume(n, color, elapsed, depth, options.level);
      }
    }
    this.visible = this.used > 0;
    this.geometry.setDrawRange(0, this.used * 6);
    if (!this.visible) return;
    for (const attr of [this.pos, this.dye]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.used * 12);
      attr.needsUpdate = true;
    }
  }
}
