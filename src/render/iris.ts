import * as T from "three";
import { BAR, clamp, PPQ } from "../core/time";
import type { Runner } from "../game/runner";
import { passage } from "./resonance";
import { ASPECT } from "../input/aim";

const tau = Math.PI * 2;
const material = (color: number, emissive: number) =>
  new T.MeshPhongMaterial({ color, emissive, flatShading: true, specular: 0xbefbff, shininess: 25 });
function vane() {
  const shape = new T.Shape();
  shape.moveTo(0.73, -0.12);
  shape.lineTo(1.03, -0.2);
  shape.lineTo(1.19, 0.04);
  shape.lineTo(1.06, 0.24);
  shape.lineTo(0.73, 0.11);
  shape.lineTo(0.63, 0.02);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelSize: 0.025,
    bevelThickness: 0.038,
    bevelSegments: 1,
  });
}

// Reserved vanes light up on contact. Only confirmed hits move them apart.
export class Iris extends T.Group {
  rotor = new T.Group();
  core = new T.Mesh(new T.OctahedronGeometry(0.5), material(0xffffff, 0xa3fff7));
  vanes: T.Mesh<T.ExtrudeGeometry, T.MeshPhongMaterial>[] = [];
  arcs: T.Mesh<T.TorusGeometry, T.MeshBasicMaterial>[] = [];
  constructor() {
    super();
    this.add(this.rotor, this.core);
    const blade = vane();
    for (let i = 0; i < 8; i++) {
      const m = new T.Mesh(blade, material(0x53cbff, 0x133478));
      this.vanes.push(m);
      this.rotor.add(m);
      const mark = new T.Mesh(
        new T.BoxGeometry(0.19, 0.038, 0.04),
        new T.MeshBasicMaterial({ color: 0xc1fcff }),
      );
      mark.position.set(0.91, 0, 0.152);
      m.add(mark);
    }
    for (let i = 0; i < 4; i++) {
      const m = new T.Mesh(
        new T.TorusGeometry(0.61 + i * 0.24, i === 0 ? 0.021 : 0.011, 6, 64, i % 2 ? tau * 0.78 : tau),
        new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          color: [0xfefffd, 0x65fff1, 0x9583ff, 0x7bdcff][i],
        }),
      );
      this.arcs.push(m);
      this.add(m);
    }
    this.visible = false;
  }
  update(g: Runner, zoom: number, motion: boolean) {
    const gate = g.gate;
    this.visible = !!gate;
    if (!gate) return;
    const progress = clamp((g.railTick - gate.start) / (BAR * 4));
    const { exit } = passage(g);
    const open = gate.ready ? clamp(((g.playTick - gate.opened) / PPQ) * 1.8) : 0;
    const hit = Math.exp(-10 * (g.time - gate.lastHit));
    const beat = (1 - (g.playTick % PPQ) / PPQ) ** 3;
    const reserved = g.gateLocks;
    const locked = reserved > 0 && reserved === gate.remaining;
    const dist = 20 + 38 * (1 - progress) ** 3;
    const y = 0.08;
    this.position.set(0, y * zoom * dist, -dist);
    this.scale.setScalar(
      zoom * dist * (clamp(5.6 / dist, 0.13, 0.25) * (1 + 0.09 * hit) + open * 0.21 + exit ** 3 * 1.85),
    );
    const t = g.time * (motion ? 1 : 0.25);
    this.rotation.set(-0.21 * Math.cos(t), 0.35 * Math.sin(t * 1.21), t * 0.23);
    this.core.visible = open < 1;
    this.core.material.emissive.set(locked ? 0xffbc40 : 0xa3fff7);
    this.core.rotation.set(t * 0.61, t * 1.62, Math.PI / 4 + t * 0.7);
    this.core.scale.setScalar((1 + 0.11 * beat + hit * 0.47) * (1 - open));
    this.rotor.rotation.z = -t * 0.55 + gate.hits * 0.17;
    for (const [i, m] of this.vanes.entries()) {
      m.visible = i < gate.section.gateHits;
      const angle = (tau * i) / gate.section.gateHits;
      const on = i < gate.hits;
      const pending = !on && i < gate.hits + reserved;
      const d = (on ? 0.22 : 0) + open * 0.31;
      m.rotation.set((on ? 0.35 : -0.24) * Math.cos(angle), -Math.sin(angle) * 0.37, angle);
      m.position.set(Math.cos(angle) * d, Math.sin(angle) * d, on ? -0.18 : 0);
      m.material.color.set(on ? 0xffce67 : pending ? 0xffffff : 0x68a6ff);
      m.material.emissive.set(on ? 0xe67b0c : pending ? (locked ? 0xffc65c : 0x35e7ef) : 0x1e247e);
    }
    for (const [i, m] of this.arcs.entries()) {
      const tilt = (i % 2 ? 1 : -1) * (0.35 + 0.49 * Math.sin(t * 0.7 + i)) * (1 - open);
      m.rotation.set(tilt, tilt * 1.23, (i % 2 ? -1 : 1) * t * (0.4 + i * 0.37));
      m.material.opacity = 1 - open * (0.19 + 0.81 * exit ** 2);
      m.position.z = -open * (i - 1) * 0.6;
    }
  }
}

export function gateHud(ctx: CanvasRenderingContext2D, g: Runner) {
  const gate = g.gate;
  if (!gate) return;
  const reserved = g.gateLocks;
  const locked = reserved > 0 && reserved === gate.remaining;
  ctx.save();
  ctx.textAlign = "center";
  ctx.shadowBlur = 8;
  ctx.shadowColor = "#04091c";
  ctx.fillStyle = gate.ready || locked ? "#ffe099" : "#b6ffff";
  ctx.font = "bold 25px IBM Plex Mono, monospace";
  const tag = gate.ready ? "OPEN" : locked ? "LOCKED" : g.holding ? "HOLD" : "GATE";
  const x = 450 * ASPECT;
  ctx.fillText(tag + "   /   " + gate.section.name.toUpperCase().slice(0, 20), x, 69);
  for (let i = 0; i < gate.section.gateHits; i++) {
    ctx.fillStyle =
      i < gate.hits
        ? "#ffad48"
        : i < gate.hits + reserved
          ? locked
            ? "#ffe28a"
            : "#7affff"
          : "#46618a";
    ctx.fillRect(x + (i - (gate.section.gateHits - 1) / 2) * 57 - 24, 88, 48, 7);
  }
  ctx.restore();
}
