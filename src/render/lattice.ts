import * as T from "three";
import { active, BAR, clamp, random } from "../core/time";
import type { Runner } from "../game/runner";
import { scenes, type Of } from "../content/schema";
import { Weave, streaks } from "./weave";
import { Landmarks } from "./landmarks";
import { crossing, still } from "./crossing";
import { Anchors, passage, Resonance } from "./resonance";
import type { Strike } from "../audio/lead";
import {
  dustSurface,
  dustVertex,
  panelSurface,
  panelVertex,
  riverSurface,
  riverVertex,
} from "./surfaces";

const tau = Math.PI * 2;
const capacity = 2000;
const up = new T.Vector3(0, 1, 0);
type Anchor = { x: number; y: number; z: number };
type Options = { level: number; flash: boolean; motion: boolean; trails: boolean };
const noise = (n: number) => {
  const f = Math.sin(n * 187.217 + 8.37) * 37462.911;
  return f - Math.floor(f);
};

// Silicon, ceramic, glass, light and windowed towers share one instanced batch.
// The UVs are in metres. Each panel also belongs to one of eight tuned strings.
export class Lattice extends T.Group {
  readonly song = new Resonance();
  readonly uniforms = {
    charge: { value: 0 },
    bar: { value: 0 },
    meter: { value: 0 },
    touch: { value: new T.Vector3() },
    flow: { value: 0 },
    screen: { value: 720 },
    rush: { value: 0 },
    voices: { value: this.song.voices },
    lane: { value: 0 },
    tail: { value: 1 },
    particles: { value: 1 },
    swatches: { value: this.song.colors },
    biome: { value: 0 },
    clock: { value: 0 },
    kick: { value: 0 },
    expression: { value: 0 },
    strength: { value: 0 },
    fade: { value: 0 },
    travel: { value: 0 },
    motion: { value: 0 },
    resonance: { value: 0 },
    tone: { value: new T.Color() },
  };
  crossing = still;
  weave = new Weave(this.uniforms);
  landmarks = new Landmarks(this.uniforms);
  streaks = streaks(this.uniforms);
  private anchors = new Anchors();
  private pen = new T.Object3D();
  private delta = new T.Vector3();
  private surface = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  panels: T.InstancedMesh;
  river: T.Mesh;
  dust: T.Points;
  private accent = 1;
  private used = 0;
  private time = 0;
  private lod = 1;
  private pulse = 0;
  private cameraBar = 0;
  private gate = { end: Infinity, progress: 0, inhale: 0, reveal: 0, exit: 0 };
  constructor() {
    super();
    const box = new T.BoxGeometry(1, 1, 1);
    this.surface.setUsage(T.DynamicDrawUsage);
    box.setAttribute("surface", this.surface);
    this.panels = new T.InstancedMesh(
      box,
      new T.ShaderMaterial({
        vertexShader: panelVertex,
        fragmentShader: panelSurface,
        uniforms: this.uniforms,
      }),
      capacity,
    );
    this.panels.frustumCulled = false;
    this.panels.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.add(this.panels);
    // A continuous surface in the same 3D space as the buildings and enemies.
    this.river = new T.Mesh(
      new T.PlaneGeometry(220, 260, 152, 96),
      new T.ShaderMaterial({
        vertexShader: riverVertex,
        fragmentShader: riverSurface,
        uniforms: this.uniforms,
        side: T.DoubleSide,
      }),
    );
    this.river.frustumCulled = false;
    this.river.renderOrder = 1;
    this.add(this.river);
    const seed = random(984712);
    const points = new T.BufferGeometry();
    points.setAttribute(
      "position",
      new T.BufferAttribute(
        Float32Array.from({ length: 12288 * 3 }, () => seed()),
        3,
      ),
    );
    this.dust = new T.Points(
      points,
      new T.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: dustVertex,
        fragmentShader: dustSurface,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.dust.frustumCulled = false;
    this.add(this.dust, this.weave, this.streaks, this.landmarks);
  }
  private store(kind: number, pitch: number, dye: number) {
    if (this.used >= capacity) return;
    const m = this.pen;
    m.updateMatrix();
    this.panels.setMatrixAt(this.used, m.matrix);
    this.surface.setXYZW(this.used++, kind, pitch & 7, dye, this.accent);
  }
  private box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roll: number,
    kind: number,
    key: number,
    dye: number,
    tilt = 0,
    yaw = 0,
  ) {
    const m = this.pen;
    m.position.set(x, y, z);
    m.rotation.set(tilt, yaw, roll, "ZXY");
    m.scale.set(w, h, d);
    this.store(kind, key, dye);
  }
  private wire(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    w: number,
    width: number,
    key: number,
    dye: number,
    kind = 2,
  ) {
    const m = this.pen,
      delta = this.delta.set(u - x, v - y, w - z);
    m.position.set((u + x) / 2, (v + y) / 2, (w + z) / 2);
    m.scale.set(width, delta.length() + 0.025, width);
    m.quaternion.setFromUnitVectors(up, delta.normalize());
    this.store(kind, key, dye);
  }
  // A slotted resonator. The gaps, outer reed lengths and tilt produce an
  // asymmetric silhouette that remains identifiable when seen edge-on.
  private dial(
    p: Anchor,
    r: number,
    angle: number,
    n: number,
    gap: number,
    spread: number,
    dye: number,
  ) {
    const step = tau / n;
    for (let i = 0; i < n; i++) {
      if (gap && Math.abs(Math.sin(i * step)) < gap) continue;
      const a = angle + i * step,
        c = Math.cos(a),
        s = Math.sin(a);
      const h = 1.35 + spread * (0.5 + 0.5 * Math.cos(i * step * 5)) ** 3 + (i % 4 === 0 ? 2.5 : 0.15);
      const z = p.z + Math.sin(a * 2) * 2.8;
      const rad = r + h / 2;
      this.box(
        p.x + c * rad,
        p.y + s * rad,
        z,
        r * step * 0.92,
        h,
        2.6,
        a - Math.PI / 2,
        0,
        i,
        dye,
        0.14,
      );
      this.box(
        p.x + c * r,
        p.y + s * r,
        z + 0.35,
        r * step * (i % 4 ? 0.63 : 0.94),
        i % 4 ? 0.14 : 0.35,
        2.3,
        a - Math.PI / 2,
        2,
        i,
        i % 4 ? dye : 0.92,
      );
      if (i % 2 === 0 && this.lod > 0)
        this.box(
          p.x + c * (rad + 0.38),
          p.y + s * (rad + 0.38),
          z + 1.42,
          0.11,
          h * 0.75,
          0.1,
          a - Math.PI / 2,
          2,
          i,
          dye,
        );
    }
  }
  private signal(p: Anchor, n: number) {
    const { x, y, z } = p;
    const a = ((n % 16) + 16) % 16;
    // Leave the first four bars open. Flat strips below the first keys
    // turn into a playable surface, then a causeway grows out of its banks.
    if (a < 4) return;
    if (a === 4 || a === 12)
      this.dial(
        p,
        a === 4 ? 11 : 18,
        this.time * 0.035 + n,
        32,
        a === 4 ? 0.05 : 0.31,
        6,
        a === 4 ? 0.18 : 0.8,
      );
    // Open the roof for the answer, then drop into a V-shaped intake.
    if (a >= 5 && a <= 8) return;
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const key = side < 0 ? j : 7 - j;
        const lean = (a < 5 ? -0.41 : 0.32) * side;
        const r = (a < 5 ? 13 : 17) + j * 3.1;
        const h = 12 + noise(n * 6 + j) * 12;
        const px = x + side * r,
          py = y + (a < 5 ? 5 : -6) + j * 2;
        this.box(px, py, z + 6 - j * 4, 2.1, h, 3.6, lean, 1, key, j % 2 ? 0.72 : 0.13, 0, -side * 0.16);
        this.box(
          px - side * 1.19,
          py - side * 1.19 * Math.tan(lean),
          z + 6 - j * 4,
          0.24,
          h * 0.88,
          3.7,
          lean,
          2,
          key,
          j === 0 ? 0.18 : 0.72,
          0,
          -side * 0.16,
        );
      }
      if (a < 5) {
        this.wire(x + side * 15, y + 11, z, x + side * 4, y + 8, z - 6, 1.85, n, 0.2, 0);
        this.wire(x + side * 15, y + 10, z, x + side * 4, y + 7, z - 6, 0.13, n, 0.2);
      }
    }
  }
  private towers(p: Anchor, n: number) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6 + this.lod * 3; i++) {
        const k = side * (n * 43 + i + 2),
          layer = i % 3,
          seed = noise(k);
        const x = p.x + side * (13.5 + layer * 15 + 9 * noise(k * 3));
        const z = p.z + noise(k * 2) * 22 - 11;
        const width = 2 + seed * 6,
          top = -8 + noise(k * 5) ** 1.7 * (layer * 15 + 27);
        const height = top + 43;
        const dye = seed > 0.82 ? 0.83 : seed * 0.38;
        this.box(x, top - height / 2, z, width, height, 5 + seed * 4, 0, 3, k, dye, 0, 0.13 * side);
        if (i % 3 === 0) {
          this.box(x, top + 0.6, z, width * 0.74, 1.3, width * 0.57, 0, 1, k, 0.45);
          this.box(x, top + 3, z, 0.09, 6, 0.09, 0, 2, k, dye);
          this.box(x - side * width * 0.48, top - 11, z + 3, 0.15, 18, 0.14, 0, 2, k, dye);
        }
      }
    }
    if (n % 4 === 2) {
      this.box(p.x, p.y + 12, p.z, 54, 2.4, 3, 0.11, 1, n, 0.15);
      this.box(p.x, p.y + 10.79, p.z, 54, 0.14, 3, 0.11, 2, n, 0.24);
    }
  }
  private braid(p: Anchor, q: Anchor, n: number, sync: boolean) {
    const arms = sync ? 8 : 3,
      step = sync ? -0.54 : 0.82,
      r = (sync ? 16 : 21) + 13 * (0.5 - 0.5 * Math.cos((tau * n) / 16)) ** 4;
    for (let k = 0; k < arms; k++) {
      const a = (k * tau) / arms + n * step + this.time * (sync ? 0.096 : -0.14);
      const dye = sync ? (k % 2 ? 0.96 : 0.27) : k * 0.39;
      for (let j = 0; j < (sync ? 1 : 3); j++) {
        const angle = a + j * 0.071,
          key = (k * 3 + j) % 8;
        const radius = r + 3.5 * Math.sin(n * 0.75 + k) + j;
        const s = r + 3.5 * Math.sin((n + 1) * 0.75 + k) + j;
        this.wire(
          p.x + radius * Math.cos(angle),
          p.y + radius * Math.sin(angle),
          p.z,
          q.x + s * Math.cos(angle + step),
          q.y + s * Math.sin(angle + step),
          q.z,
          j === 0 ? (sync ? 1.32 : 0.76) : 0.12,
          key,
          dye,
          j === 0 ? 0 : 2,
        );
        if (sync) {
          const rad = radius - 0.78;
          this.wire(
            p.x + rad * Math.cos(angle),
            p.y + rad * Math.sin(angle),
            p.z,
            q.x + (s - 0.78) * Math.cos(angle + step),
            q.y + (s - 0.78) * Math.sin(angle + step),
            q.z,
            0.18,
            key,
            dye,
          );
        }
      }
      if (!sync) {
        for (let i = 0; i < 9 + this.lod * 4; i++) {
          const t = noise(n * 41 + i),
            u = a + t * step + 0.75 * (noise(77 * i + n) - 0.5);
          const rad = r + noise(i + n * 35) * 14 - 4;
          const h = 0.45 + 2.6 * noise(i * 6 + n) ** 3;
          this.box(
            p.x + rad * Math.cos(u),
            p.y + rad * Math.sin(u),
            p.z + (q.z - p.z) * t,
            h,
            h,
            h,
            u + this.time * 0.25,
            1,
            k + i,
            dye,
            u * 3,
            t * 12,
          );
        }
      }
    }
    if (sync && n % 2 === 0 && r < 25)
      this.dial(p, 12 + Math.cos(n) * 3 + this.pulse, n * 0.48 + this.time * 0.09, 24, 0.16, 11, 0.65);
  }
  private silence(p: Anchor, n: number) {
    for (let i = 0; i < 9 + this.lod * 6; i++) {
      const s = noise(n * 41 + i),
        a = tau * s + this.time * 0.048;
      const r = 22 + noise(i + 37 * n) * 30;
      this.box(
        p.x + r * Math.cos(a),
        p.y + r * Math.sin(a),
        p.z + noise(i * 5) * 18,
        0.12 + 1.85 * s,
        1.2 + s * 8,
        0.26,
        a,
        1,
        i,
        s,
        0.4 + a + this.time * 0.071,
        n,
      );
    }
  }
  private vault(p: Anchor, n: number, phase: number, release: number) {
    if (n % 3 === 0)
      this.dial(p, 16 + phase * 2 + release * 24, n + this.time * 0.083, 32, 0.13, 16, 0.08);
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12 + this.time * 0.073,
        r = 23 + 4 * Math.sin(n * 0.8) + release * (23 + 16 * Math.sin(i * 7 + n));
      const u = Math.cos(a),
        v = Math.sin(a);
      this.box(
        p.x + r * u,
        p.y + r * v,
        p.z,
        9.6,
        6.2,
        19,
        a - Math.PI / 2,
        3,
        i,
        0.21,
        0.1 + release * (1.34 + Math.sin(i * 3)),
      );
      this.box(
        p.x + (r - 3.1) * u,
        p.y + (r - 3.1) * v,
        p.z,
        7.5,
        0.25,
        1,
        a - Math.PI / 2,
        2,
        i,
        i % 3 ? 0.1 : 0.97,
      );
    }
  }
  // The outer machine is visible on approach. Each released group of reeds
  // moves clear permanently, even if the player needs another measure.
  private lock(g: Runner) {
    const latch = g.route.span(g.playTick).exit;
    if (!latch || this.gate.end / BAR - this.cameraBar > 10) return;
    const p = this.anchors.at(g, this.gate.end / BAR);
    const n = latch.section.gateHits;
    const rise = this.gate.exit ** 3;
    const r = 11 + rise * 31 + this.gate.inhale * 4;
    const pivot = -Math.PI / 2 + this.time * 0.11;
    const center = { x: p.x, y: p.y + 1, z: p.z - 29 };
    this.dial(center, r + 5, pivot, 40, 0.01, 12, 0.11);
    for (let i = 0; i < n; i++) {
      const open = i < latch.hits;
      const hit = open && i === latch.hits - 1 ? Math.exp(-Math.max(0, g.time - latch.lastHit) * 6) : 0;
      const stroke = open ? 1 - hit : 0;
      for (let j = -2; j <= 2; j++) {
        const a = pivot + ((i + j * 0.14) * tau) / n + stroke * 0.14;
        const c = Math.cos(a),
          s = Math.sin(a);
        const radius = r + stroke * 8 + Math.abs(j) * 0.69;
        const h = 8 + 3 * Math.cos(j * 1.8);
        const width = (radius * 0.71) / n;
        const angle = a - Math.PI / 2;
        const z = center.z + stroke * 6 + Math.abs(j) * 0.58;
        this.box(
          p.x + c * radius,
          center.y + s * radius,
          z,
          width,
          h,
          3.1,
          angle,
          0,
          i,
          open ? 0.94 : 0.14,
          0.29,
        );
        this.box(
          p.x + c * radius,
          center.y + s * radius,
          z + 1.73,
          width * 0.38,
          h * 0.81,
          0.28,
          angle,
          2,
          i,
          open ? 0.99 : 0.44,
          0.29,
        );
      }
    }
  }
  private build(g: Runner, n: number, sky: Of<"visual">) {
    const p = this.anchors.at(g, n),
      q = this.anchors.at(g, n + 1);
    const bar = n - Math.floor(sky.tick / BAR);
    switch (sky.scene) {
      case "Signal":
        this.signal(p, bar);
        break;
      case "Link":
        this.towers(p, bar);
        break;
      case "Transmission":
        this.braid(p, q, bar, false);
        break;
      case "Sync":
        this.braid(p, q, bar, true);
        break;
      case "Null":
        this.silence(p, bar);
        break;
      case "Guardian":
        this.vault(
          p,
          bar,
          g.phase?.phase ?? (g.victory ? 3 : 1),
          clamp((g.playTick - g.victoryTick) / (2 * BAR)),
        );
        break;
      case "Resonance": {
        if (bar % 4 === 0) this.dial(p, 17 + bar * 1.3, this.time * 0.028, 28, 0.56, 8, 0.24);
        break;
      }
    }
  }
  update(g: Runner, options: Options, level: number, notes: Strike[], beat: number) {
    this.used = 0;
    this.cameraBar = g.railTick / BAR;
    this.time = g.time * (options.motion ? 1 : 0.12);
    this.lod = options.level;
    this.pulse = options.motion ? beat : 0;
    this.gate = passage(g);
    this.song.update(g.playTick, notes, options.flash);
    const u = this.uniforms,
      sky = g.sky;
    this.crossing = crossing(g);
    const { charge, rush, flow } = this.crossing;
    u.bar.value = (g.railTick - sky.tick) / BAR;
    u.meter.value = (g.playTick * 4) / BAR;
    u.touch.value.set(g.aim.pos.x, g.aim.pos.y, g.aim.locks.length / 8);
    u.charge.value = charge * (options.motion ? 1 : 0.38);
    u.rush.value = options.motion ? rush : 0;
    u.flow.value = options.motion ? flow : 0;
    this.weave.follow(g, this.anchors, options.level);
    this.landmarks.update(
      g,
      this.anchors,
      options.level,
      options.motion,
      options.flash,
      charge,
      rush,
      this.crossing.wake,
    );
    this.streaks.visible = options.motion && sky.particles > 0 && charge > 0;
    this.streaks.geometry.instanceCount = [576, 1536, 2304][options.level];
    u.clock.value = this.time;
    u.lane.value = g.space.k;
    u.tail.value = options.trails && options.motion ? 1 : 0;
    // Keep the first approach dark enough to read the player's own route.
    // The first crossing restores full exposure before the new skyline arrives.
    const focus = sky.scene === scenes[0] ? 0.52 + 0.48 * charge : 1;
    u.particles.value = sky.particles * sky.intensity * focus;
    this.dust.visible = sky.particles > 0;
    this.dust.geometry.setDrawRange(
      0,
      Math.ceil([2900, 8100, 12288][options.level] * (0.52 + 0.48 * sky.particles)),
    );
    u.kick.value = beat;
    u.motion.value = options.motion ? 1 : 0;
    u.resonance.value = this.song.energy;
    u.expression.value = clamp(g.sync / 125 + (g.driving ? 0.5 : 0) + this.gate.progress * 0.4);
    u.strength.value =
      focus * sky.intensity * (0.92 + (options.flash ? Math.min(0.24, level * 0.36) : 0));
    u.fade.value = [129, 187, 227][options.level];
    u.travel.value = -g.space.center.z;
    u.tone.value.set(sky.color).convertLinearToSRGB();
    if (g.victory && sky.scene === "Guardian")
      u.tone.value.lerp(
        this.tint.setRGB(1, 0.84, 0.53),
        clamp((g.playTick - g.victoryTick) / (2 * BAR)),
      );
    if (this.gate.reveal > 0)
      u.tone.value.lerp(
        this.tint.set(active(g.visual, this.gate.end).color).convertLinearToSRGB(),
        this.gate.reveal,
      );
    this.river.visible = ["Signal", "Link", "Null", "Resonance"].includes(sky.scene);
    this.river.position.copy(g.space.center);
    this.river.position.z -= 103;
    // The floor no longer rides the lift with the ship. Keep its datum in
    // scene space, with a clearance guard for steep user-authored dives.
    const base = this.anchors.at(g, sky.tick / BAR).y;
    const sea = sky.scene === "Link" ? 29 : sky.scene === "Null" ? 19 : 9;
    this.river.position.y = Math.min(base - sea, g.space.position.y - 5.5);
    u.biome.value = scenes.indexOf(sky.scene);
    const start = Math.floor(this.cameraBar) - 1;
    for (let n = start; n < start + [9, 12, 14][this.lod]; n++) {
      if (n < 0) continue;
      const after = n * BAR >= this.gate.end;
      if (after && this.gate.reveal <= 0) continue;
      this.accent = after ? this.gate.reveal : 1;
      this.build(g, n, active(g.visual, n * BAR));
    }
    this.accent = 1;
    this.lock(g);
    this.panels.count = this.used;
    this.panels.instanceMatrix.clearUpdateRanges();
    this.panels.instanceMatrix.addUpdateRange(0, this.used * 16);
    this.panels.instanceMatrix.needsUpdate = true;
    this.surface.clearUpdateRanges();
    this.surface.addUpdateRange(0, this.used * 4);
    this.surface.needsUpdate = true;
  }
  private tint = new T.Color();
}
