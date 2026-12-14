import { Arcs } from "./arcs";
import { Strings } from "./strings";
import { Fleet } from "./fleet";
import * as T from "three";
import { ASPECT, type Point } from "../input/aim";
import { clamp, BAR, PPQ } from "../core/time";
import type { Strike } from "../audio/lead";
import type { Runner } from "../game/runner";

export const quality = { level: 1, flash: true, motion: true, trails: true, rgb: true };
import { Iris, gateHud } from "./iris";
import { Field } from "./field";
import { Glow } from "./glow";
import { spectrum } from "./resonance";
function minimumScale(width: number) {
  return Math.min(0.65, Math.max(0.22, 448 / width));
}
export class View {
  field: Field;
  glow = new Glow();
  iris = new Iris();
  strikes: Strike[] = [];
  note = 0;
  level = 0;
  gl: T.WebGLRenderer;
  scene = new T.Scene();
  world = new T.Scene();
  camera = new T.PerspectiveCamera(60, ASPECT, 0.1, 380);
  rig = new T.Group();
  fleet = new Fleet();
  arcs = new Arcs();
  strings = new Strings();
  ship = new T.Group();
  particleCanvas = document.createElement("canvas");
  private resonance = spectrum.map((color) => {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 128;
    const ctx = sprite.getContext("2d")!;
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.1, color + "df");
    gradient.addColorStop(0.38, color + "59");
    gradient.addColorStop(1, color + "00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    return sprite;
  });
  private pressure = 0;
  private stalls = 0;
  private resolution = 1;
  adapt(dt: number) {
    // Resize in small steps only after sustained pressure. Never skip input, audio or cues.
    const target = quality.level === 0 ? 33.4 : 16.8;
    // On a software GPU a large surface can take half a second per frame.
    // Three consecutive stalls warrant an immediate drop, but one slow
    // shader compilation or a return from pause must not lower the quality.
    this.stalls = dt >= 85 ? this.stalls + 1 : 0;
    const floor = minimumScale(this.hud.width);
    if (this.stalls >= 3 && this.resolution > floor) {
      this.resolution = Math.max(floor, this.resolution * clamp(Math.sqrt(38 / dt), 0.34, 0.75));
      this.pressure = this.stalls = 0;
      this.resize();
      return;
    }
    const load = dt > target * 2.4 ? 4 : dt > target * 1.35 ? 1 : -0.45;
    this.pressure = clamp((load > 0 ? Math.max(-28, this.pressure) : this.pressure) + load, -280, 70);
    if (this.pressure >= 69 && this.resolution > floor) {
      this.resolution = Math.max(floor, this.resolution - 0.12);
      this.pressure = 0;
      this.resize();
    } else if (this.pressure <= -279 && this.resolution < 1) {
      this.resolution = Math.min(1, this.resolution + 0.08);
      this.pressure = 0;
      this.resize();
    }
  }
  resetScale() {
    this.stalls = 0;
    this.resolution = 1;
    this.pressure = 0;
    this.resize();
  }
  dispose() {
    const resources = new Set<T.Material | T.BufferGeometry>();
    for (const tree of [this.scene, this.world])
      tree.traverse((m) => {
        if (m instanceof T.Mesh || m instanceof T.Line || m instanceof T.Points) {
          resources.add(m.geometry);
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) resources.add(mat);
          if (m instanceof T.InstancedMesh) m.dispose();
        }
      });
    for (const obj of resources) obj.dispose();

    this.glow.dispose();
    this.gl.dispose();
  }
  ctx: CanvasRenderingContext2D;
  constructor(
    public canvas: HTMLCanvasElement,
    public hud: HTMLCanvasElement,
  ) {
    this.gl = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.ctx = hud.getContext("2d")!;
    this.gl.autoClear = false;
    this.scene.fog = new T.FogExp2(0x071530, 0.009);
    this.scene.add(this.camera);
    this.camera.add(this.rig);
    this.rig.add(this.iris, this.strings);
    const sun = new T.DirectionalLight(0xffffff, 3.7);
    sun.position.set(-4, 6, 2);
    this.scene.add(sun, new T.HemisphereLight(0x9ddcff, 0x602f90, 1.06));
    this.field = new Field(this.world);
    this.world.add(sun.clone(), new T.HemisphereLight(0x9ddcff, 0x602f90, 1.06));
    this.rig.add(this.ship);
    const rim = new T.DirectionalLight(0xffb885, 1.4);
    rim.position.set(2, 0, -4);
    this.scene.add(rim, this.fleet, this.arcs);
    this.particleCanvas.width = this.particleCanvas.height = 128;
    const glow = this.particleCanvas.getContext("2d")!;
    const grad = glow.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "#ffd27a8a");
    grad.addColorStop(0.35, "#ff853359");
    grad.addColorStop(1, "#ef540000");
    glow.fillStyle = grad;
    glow.fillRect(0, 0, 128, 128);
    for (const side of [-1, 0, 1]) {
      const wing = new T.Mesh(
        new T.OctahedronGeometry(1),
        new T.MeshPhongMaterial({ color: side ? 0x35faff : 0xffffff, emissive: 0x097bb6 }),
      );
      wing.scale.set(0.28, 0.14, side ? 0.72 : 1);
      wing.position.x = side * 0.51;
      wing.rotation.y = side * 0.65;
      this.ship.add(wing);
    }
    for (const side of [-1, 1, -1, 1]) {
      const wing = new T.Mesh(
        new T.ConeGeometry(0.23, 1.36, 4),
        new T.MeshPhongMaterial({ color: 0x82fff3, emissive: 0x075daf }),
      );
      const i = this.ship.children.length < 5 ? 1 : 2;
      wing.position.set(side * (0.53 + i * 0.23), 0.03, 0.35);
      wing.rotation.set(-1.4, 0, side * (0.8 + i * 0.3));
      this.ship.add(wing);
    }
    this.resize();
  }
  resize() {
    const w = Math.max(
      16,
      Math.round(
        this.canvas.getBoundingClientRect().width *
          Math.min(devicePixelRatio, [1, 1.5, 2][quality.level]),
      ),
    );
    const width = Math.min([960, 1920, 2560][quality.level], w);
    this.resolution = Math.max(this.resolution, minimumScale(width));
    const scaled = Math.max(16, Math.round(width * this.resolution));
    this.gl.setSize(scaled, Math.round(scaled / ASPECT), false);
    this.field.lattice.uniforms.screen.value = this.canvas.height;
    if (this.hud.width !== width || this.hud.height !== Math.round(width / ASPECT)) {
      this.hud.width = width;
      this.hud.height = Math.round(width / ASPECT);
    }
  }
  pose(g: Runner) {
    this.camera.position.copy(g.space.position);
    this.camera.quaternion.copy(g.space.rotation);
    this.camera.fov = g.space.fov;
    this.camera.updateProjectionMatrix();
  }
  private render() {
    // Let architecture self-occlude without ever occluding an eligible lock.
    this.camera.updateMatrixWorld(true);
    const cue = this.field.lattice.crossing;
    const lowPass = quality.motion && quality.trails && cue.charge > 0.65;
    if (this.field.lattice.visible && (quality.level > 0 || lowPass))
      this.glow.draw(
        this.gl,
        this.world,
        this.camera,
        this.resolution >= 0.8 ? quality.level : 0,
        quality,
        cue,
        this.field.lattice.uniforms.tone.value,
      );
    else {
      this.gl.clear();
      this.gl.render(this.world, this.camera);
      this.gl.clearDepth();
    }
    this.gl.render(this.scene, this.camera);
  }
  title(g: Runner) {
    this.iris.visible = false;
    this.ship.visible = false;
    this.fleet.visible = false;
    this.arcs.visible = false;
    this.strings.visible = false;
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(0, 0, 0);
    this.camera.fov = 55;
    this.camera.updateProjectionMatrix();
    this.field.update(g, this.camera, true);
    this.render();
    this.ctx.clearRect(0, 0, 1600, 900);
  }
  draw(g: Runner) {
    this.ship.visible = true;
    this.ship.children.forEach((m, i) => {
      m.visible = i < 3 + g.form * 2;
    });
    this.pose(g);
    this.field.update(g, this.camera, false, this.level, this.strikes);
    const k = Math.tan((this.camera.fov * Math.PI) / 360);
    this.iris.update(g, k, quality.motion);
    const place = (m: T.Object3D, p: Point, z: number, r: number) => {
      m.position.set(p.x * z * k * ASPECT, p.y * z * k, -z);
      m.scale.setScalar(k * z * r);
    };
    const beat = (g.playTick % PPQ) / PPQ;
    // A short attack and longer recoil. Our ship pulses in transport time
    // independently of screen shake, steering, HUD and collision geometry.
    const swell = quality.motion
      ? ((1 - beat) ** 3 + clamp((beat - 0.88) / 0.12) ** 2) *
        (0.065 + 0.055 * g.sky.pulse + 0.042 * this.field.lattice.song.energy)
      : 0;
    place(this.ship, g.ship, 6, 0.14 * (1 + swell));
    this.ship.scale.x *= 1 + swell * 0.48;
    this.ship.rotation.z = -g.aim.pos.x * 0.42;
    this.ship.rotation.x = -0.14 + g.aim.pos.y * 0.14;
    this.ship.rotation.y = -g.aim.pos.x * 0.21;
    this.fleet.visible = true;
    this.fleet.update(g, quality.trails, quality.motion, quality.flash);
    this.arcs.draw(g, quality.flash, quality.trails);
    this.strings.update(g, this.strikes, quality);
    this.gl.info.autoReset = false;
    this.gl.info.reset();
    this.render();
    this.overlay(g);
  }
  overlay(g: Runner) {
    const ctx = this.ctx;
    ctx.setTransform(this.hud.width / 1600, 0, 0, this.hud.height / 900, 0, 0);
    ctx.clearRect(0, 0, 1600, 900);
    const xy = (p: Point): [number, number] => [(p.x + 1) * 800, (1 - p.y) * 450];
    const circle = (p: Point, r: number, c: string) => {
      ctx.beginPath();
      ctx.arc(...xy(p), r, 0, Math.PI * 2);
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      ctx.stroke();
    };
    ctx.font = "bold 23px IBM Plex Mono, monospace";
    if (quality.trails) {
      const [x, y] = xy(g.ship);
      const trail = ctx.createLinearGradient(0, y, 0, 930);
      trail.addColorStop(0, g.form === 2 ? "#ffcbfc" : "#76ffff");
      trail.addColorStop(1, "transparent");
      ctx.fillStyle = trail;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + side * 33, y);
        ctx.lineTo(x + side * (51 + g.form * 12), y + 13);
        ctx.lineTo(x + side * 69 - g.aim.pos.x * 115, 980);
        ctx.fill();
      }
    }
    if (this.note > 0 && quality.flash) {
      ctx.globalAlpha = this.note;
      circle(g.ship, 110 - 70 * this.note, "#dcefff");
      ctx.globalAlpha = 1;
    }
    if (quality.level > 0) {
      ctx.shadowBlur = 11;
      ctx.shadowColor = "#090e23";
    }
    ctx.fillStyle = "#fff";
    for (const a of g.actors) {
      if (a.hp <= 0) continue;
      const [x, y] = xy(a),
        i = g.aim.locks.indexOf(a.id),
        r = a.radius * 450 + 7;
      if (a.beam !== undefined) {
        ctx.fillStyle = "#ff385a44";
        ctx.fillRect((a.beam + 1 - 0.23) * 800, 0, 0.46 * 800, 900);
        ctx.fillStyle = "#ffbdc6";
        ctx.fillText("◀ MOVE ▶", (a.beam + 1) * 800 - 46, 310);
        continue;
      }
      if (!a.gate && quality.level && a.valid) {
        ctx.globalCompositeOperation = "lighter";
        ctx.shadowBlur = 0;
        ctx.globalAlpha = a.bolt ? 0.94 : i >= 0 ? 0.62 : 0.46;
        ctx.drawImage(this.particleCanvas, x - 1.24 * r, y - 1.24 * r, 2.48 * r, 2.48 * r);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
      if (a.phase && a.phase.open < 1) {
        const u = ((g.tick - a.born) % a.phase.period) / a.phase.period;
        ctx.strokeStyle = a.valid ? "#ffd792" : "#a3b3dc";
        ctx.lineWidth = 4;
        ctx.beginPath();
        const frac = a.valid ? clamp(1 - u / a.phase.open) : (u - a.phase.open) / (1 - a.phase.open);
        ctx.arc(x, y, r + 6, -Math.PI / 2, Math.PI * (frac * 2 - 0.5));
        ctx.stroke();
      }
      if (a.phase || a.bolt || !a.valid)
        circle(a, r, !a.valid ? "#97a5cc" : i >= 0 ? "#63fff6" : a.bolt ? "#ff374e" : "#ffd48abb");
      const armored = !a.bolt && (a.gate || a.phase || a.wave.hp > 1);
      const reserved = i >= 0 && armored ? g.aim.count(a.id) : 0;
      const lockColor = reserved === a.hp ? "#ffe28a" : "#99ffff";
      if (armored) {
        const label = !a.valid ? "▣" : reserved ? reserved + "/" + a.hp : "×" + a.hp;
        const w = ctx.measureText(label).width + 16;
        const cx = clamp(x, w / 2, 1600 - w / 2);
        const cy = y + r + 38 > 900 ? y - r - 23 : y + r + 23;
        ctx.fillStyle = "#060d21e6";
        ctx.fillRect(cx - w / 2, cy - 16, w, 32);
        ctx.fillStyle = !a.valid ? "#aab3cc" : reserved ? lockColor : "#ffe1ac";
        ctx.textAlign = "center";
        ctx.fillText(label, cx, cy + 8);
        ctx.textAlign = "start";
      }
      if (i >= 0 || a.gate) {
        ctx.strokeStyle = i >= 0 ? lockColor : "#c1f5ff99";
        ctx.lineWidth = i >= 0 ? 3 : 2;
        ctx.beginPath();
        for (const dx of [-1, 1])
          for (const dy of [-1, 1]) {
            ctx.moveTo(x + dx * r, y + dy * r * 0.43);
            ctx.lineTo(x + dx * r, y + dy * r);
            ctx.lineTo(x + dx * r * 0.43, y + dy * r);
          }
        ctx.stroke();
        // Each notch is one release slot, including interleaved captures.
        if (reserved) {
          const width = Math.max(9, Math.min(16, (2 * r) / g.aim.locks.length));
          for (const [slot, id] of g.aim.locks.entries()) {
            if (id !== a.id) continue;
            ctx.fillStyle = lockColor;
            ctx.fillRect(x + (slot - g.aim.locks.length / 2) * width + 1, y - r - 10, width - 2, 6);
          }
        }
      }
      if (a.bolt) circle(a, r + 8, "#ff5564");
      if (i >= 0) {
        ctx.fillStyle = "#fff";
        ctx.fillText(String(i + 1), clamp(x + r, 10, 1572), clamp(y - r, 28, 890));
      }
      if (a.bolt) {
        ctx.fillStyle = "#fff";
        ctx.fillText("!", x - 6, y + 6);
      }
    }
    for (const f of g.fx) {
      const u = (g.time - f.time) / 0.52;
      ctx.globalAlpha = (1 - u) * (quality.flash ? 1 : 0.55);
      if (f.kind === "spark" && quality.trails && quality.motion && this.strikes.length > 1)
        ctx.globalAlpha *= 0.33;
      if (f.kind === "spark" && quality.level > 0) {
        const [x, y] = xy(f.p);
        for (let i = 0; i < 17; i++) {
          const a = i * 7.23,
            d = u * (47 + 9 * i);
          ctx.fillStyle = i % 2 ? "#fff" : "#ffc66f";
          ctx.fillRect(x + Math.sin(a) * d, y + Math.cos(a) * d, 4, 4);
        }
      }
      if (f.kind !== "ray")
        circle(f.p, (f.kind === "ring" ? 1410 : 98) * u + 4, f.kind === "hurt" ? "#ff435d" : "#ffe48c");
    }
    ctx.globalAlpha = 1;
    // Leave small markers at the captured positions, then strike each one on
    // its musical onset. The damage and initial rays have already happened.
    ctx.save();
    ctx.lineCap = "round";
    ctx.globalCompositeOperation = "lighter";
    ctx.shadowBlur = 0;
    let prev: Strike | undefined;
    for (const n of this.strikes) {
      const elapsed = (g.playTick - n.tick) / 960;
      const color = spectrum[n.degree];
      const [x, y] = xy(n);
      if (elapsed < 0.82) {
        const u = clamp(elapsed / 0.82);
        const energy = (1 - u) ** 2;
        ctx.globalAlpha = elapsed < 0 ? 0.54 : energy * (quality.flash ? 1 : 0.55);
        if (prev && !n.head && quality.trails) {
          const [x0, y0] = xy(prev);
          const t = elapsed < 0 ? 1 : clamp(elapsed * 7);
          ctx.strokeStyle = color;
          ctx.lineWidth = elapsed < 0 ? 1.6 : 4;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + (x - x0) * t, y0 + (y - y0) * t);
          ctx.stroke();
        }
        circle(n, elapsed < 0 ? 9 : 13 + u * 68, color);
        if (elapsed >= 0 && quality.flash) {
          const r = quality.motion ? 102 + 132 * u : 68;
          ctx.drawImage(this.resonance[n.degree], x - r, y - r, r * 2, r * 2);
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, elapsed < 0 ? 3 : energy * 9, 0, Math.PI * 2);
        ctx.fill();
        if (elapsed >= 0 && quality.flash) {
          ctx.fillRect(x - 30 * energy, y - 1, 60 * energy, 2);
          ctx.fillRect(x - 1, y - 30 * energy, 2, 60 * energy);
        }
      }
      prev = n;
    }
    ctx.restore();
    const p = g.aim.pos;
    circle(p, g.aim.assist * 450, g.aim.locks.length === 8 ? "#ffdf86" : "#67fffc");
    if (g.aim.locks.length === 8) {
      circle(p, 45, "#fff5b4");
      const [x, y] = xy(p);
      ctx.fillStyle = "#ffda78";
      ctx.fillText("MAX", x - 22, y - 55);
    }
    circle(p, 3, "white");
    ctx.fillStyle = "white";
    ctx.fillText(g.aim.locks.length + "/8", clamp(xy(p)[0] + 34, 8, 1545), clamp(xy(p)[1] + 8, 24, 888));
    ctx.shadowColor = "#010817";
    ctx.shadowBlur = 5;
    ctx.fillStyle = "#9badcd";
    ctx.font = "20px IBM Plex Mono, monospace";
    ctx.fillText("AREA  /  " + g.stage.name.toUpperCase().slice(0, 18), 52, 53);
    ctx.fillText("SCORE", 1210, 55);
    ctx.fillStyle = "#f5fbff";
    ctx.font = "bold 32px Space Grotesk, sans-serif";
    ctx.fillText(g.song.name.toUpperCase().slice(0, 22), 50, 94);
    ctx.fillText(String(g.score).padStart(8, "0"), 1302, 57);
    ctx.fillStyle = "#69fff3";
    ctx.fillRect(0, 0, (1600 * g.tick) / g.stage.durationTicks, 4);
    ctx.font = "bold 25px IBM Plex Mono, monospace";
    ctx.fillText("◆ ".repeat(g.lives), 53, 804);
    ctx.fillText(
      ["SEED", "VECTOR", "RESONANT"][g.form] + "   " + Math.floor(g.sync) + "% SYNC",
      52,
      852,
    );
    ctx.fillText("× " + g.combo, 1398, 98);
    ctx.fillStyle = g.charge >= 100 ? "#ffd994" : "#d8eaff";
    ctx.fillText("OVERDRIVE  " + Math.floor(g.charge) + "%", 1230, 824);
    ctx.fillRect(1230, 843, g.charge * 2.56, 6);
    ctx.fillStyle = "#ffffff33";
    ctx.fillRect(1230, 843, 256, 6);
    ctx.textAlign = "center";
    gateHud(ctx, g);
    if (g.phase) {
      const a = g.phase,
        vol = g.actors.filter((p) => p.phase).reduce((v, p) => v + Math.max(0, p.hp), 0);
      ctx.fillStyle = "#ffb088";
      ctx.fillText(
        a.name +
          "  /  0" +
          a.phase +
          "   " +
          (g.actors.some((p) => p.phase && p.valid) ? "OPEN" : "SHIELD"),
        800,
        55,
      );
      ctx.fillRect(584, 77, (432 * vol) / (a.parts * a.hp), 6);
    } else if (g.victory && g.sky.scene === "Guardian") {
      ctx.fillStyle = "white";
      ctx.fillText("ARRAY SYNCHRONIZED", 800, 145);
    } else if (g.tick - g.sky.tick < BAR * 1.7 && g.tick > BAR * 2) {
      ctx.globalAlpha = Math.sin(((g.tick - g.sky.tick) / (BAR * 1.7)) * Math.PI);
      ctx.fillStyle = "white";
      ctx.fillText(g.sky.overlay.toUpperCase(), 800, 180);
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = "left";
    ctx.shadowBlur = 0;
  }
}
