import { CatmullRom } from "three/src/extras/core/Interpolations.js";
import * as T from "three";
import { ASPECT, type Point } from "../input/aim";
import { active, clamp, BAR } from "../core/time";
import type { Strike } from "../audio/lead";
import type { Runner } from "../game/runner";
import { families } from "../content/schema";
export const quality = { level: 1, flash: true, motion: true, trails: true, rgb: true };
import { Iris, gateHud } from "./iris";
import { Field } from "./field";
export class View {
  field: Field;
  iris = new Iris();
  strikes: Strike[] = [];
  note = 0;
  level = 0;
  gl: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(60, ASPECT, 0.1, 380);
  rig = new T.Group();
  pool: T.Mesh[] = [];
  shapes = [
    new T.OctahedronGeometry(),
    new T.ConeGeometry(0.69, 2.3, 3),
    new T.TorusGeometry(0.82, 0.19, 10, 28),
    new T.IcosahedronGeometry(),
    new T.TorusKnotGeometry(0.62, 0.16, 40, 5),
    new T.DodecahedronGeometry(),
    new T.IcosahedronGeometry(1),
  ];
  ship = new T.Group();
  foreground = new T.Scene();
  flight = new T.PerspectiveCamera(60, ASPECT, 0.1, 210);
  particleCanvas = document.createElement("canvas");
  private pressure = 0;
  private resolution = 1;
  adapt(dt: number) {
    // Resize in small steps only after sustained pressure. Never skip input, audio or cues.
    const target = quality.level === 0 ? 33.4 : 16.8;
    this.pressure = clamp(this.pressure + (dt > target * 1.35 ? 1 : -0.45), -280, 70);
    if (this.pressure >= 69 && this.resolution > 0.66) {
      this.resolution = Math.max(0.65, this.resolution - 0.12);
      this.pressure = 0;
      this.resize();
    } else if (this.pressure <= -279 && this.resolution < 1) {
      this.resolution = Math.min(1, this.resolution + 0.08);
      this.pressure = 0;
      this.resize();
    }
  }
  resetScale() {
    this.resolution = 1;
    this.pressure = 0;
    this.resize();
  }
  dispose() {
    const resources = new Set<T.Material | T.BufferGeometry>();
    for (const scene of [this.scene, this.foreground])
      scene.traverse((m) => {
        if (m instanceof T.Mesh || m instanceof T.Line || m instanceof T.Points) {
          resources.add(m.geometry);
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) resources.add(mat);
          if (m instanceof T.InstancedMesh) m.dispose();
        }
      });
    for (const obj of resources) obj.dispose();
    for (const shape of this.shapes) if (!resources.has(shape)) shape.dispose();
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
    this.scene.background = new T.Color("#030919");
    this.scene.fog = new T.FogExp2(0x071530, 0.009);
    this.scene.add(this.camera);
    this.camera.add(this.rig);
    this.rig.add(this.iris);
    const sun = new T.DirectionalLight(0xffffff, 3.7);
    sun.position.set(-4, 6, 2);
    this.scene.add(sun, new T.HemisphereLight(0x9ddcff, 0x602f90, 1.6));
    this.field = new Field(this.scene, this.rig);
    this.foreground.add(this.ship, sun.clone(), new T.HemisphereLight(0xb8efff, 0x84449c, 1.9));
    this.particleCanvas.width = this.particleCanvas.height = 128;
    const glow = this.particleCanvas.getContext("2d")!;
    const grad = glow.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "#ffd27a8a");
    grad.addColorStop(0.35, "#ff853340");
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
    const scaled = Math.max(16, Math.round(width * this.resolution));
    this.gl.setSize(scaled, Math.round(scaled / ASPECT), false);
    this.hud.width = width;
    this.hud.height = Math.round(width / ASPECT);
  }
  pose(g: Runner) {
    const c = active(g.camera, g.railTick),
      i = g.camera.indexOf(c),
      b = g.camera[i + 1] ?? c;
    const t = clamp((g.railTick - c.tick) / (b.tick - c.tick || 1));
    const mix = (key: "x" | "y" | "z" | "pitch" | "yaw" | "roll" | "fov") => {
      const p = c[key],
        q = b[key];
      if (c.curve === "linear") return T.MathUtils.lerp(p, q, t);
      return CatmullRom(t, (g.camera[i - 1] ?? c)[key], p, q, (g.camera[i + 2] ?? b)[key]);
    };
    const d = Math.PI / 180;
    this.camera.position.set(mix("x"), mix("y"), mix("z"));
    this.camera.rotation.set(
      mix("pitch") * d,
      mix("yaw") * d,
      mix("roll") * d * (quality.motion ? 1 : 0.14),
      "YXZ",
    );
    this.camera.fov = mix("fov");
    this.camera.updateProjectionMatrix();
  }
  title(g: Runner) {
    this.iris.visible = false;
    this.ship.visible = false;
    for (const m of this.pool) m.visible = false;
    this.camera.fov = 55;
    this.camera.updateProjectionMatrix();
    this.field.update(g, this.camera, true);
    this.gl.render(this.scene, this.camera);
    this.ctx.clearRect(0, 0, 1600, 900);
  }
  draw(g: Runner) {
    this.ship.visible = true;
    this.ship.children.forEach((m, i) => {
      m.visible = i < 3 + g.form * 2;
    });
    this.pose(g);
    this.field.update(g, this.camera, false, this.level);
    const k = Math.tan((this.camera.fov * Math.PI) / 360);
    this.iris.update(g, k, quality.motion);
    const place = (m: T.Object3D, p: Point, z: number, r: number) => {
      m.position.set(p.x * z * k * ASPECT, p.y * z * k, -z);
      m.scale.setScalar(k * z * r);
    };
    place(this.ship, g.ship, 6, 0.14);
    this.ship.rotation.z = -g.aim.pos.x * 0.42;
    let used = 0;
    for (const a of g.actors) {
      if (a.gate || a.beam !== undefined || a.depth <= 0 || a.hp <= 0) continue;
      const shape = this.shapes[families.indexOf(a.family)];
      let m = this.pool[used++];
      if (!m) {
        m = new T.Mesh(shape, new T.MeshPhongMaterial({ flatShading: true }));
        this.pool.push(m);
        this.foreground.add(m);
      }
      m.geometry = shape;
      m.visible = true;
      const mat = m.material as T.MeshPhongMaterial;
      mat.color.set(!a.valid ? 0x384060 : a.bolt ? 0xff2828 : a.phase ? 0xff6253 : 0xffae42);
      mat.emissive.set(g.aim.locks.includes(a.id) ? 0x15c5af : !a.valid ? 0x182448 : 0x982c16);
      place(m, a, a.depth, a.radius);
      m.rotation.set(Math.sin(g.time + a.i) * 0.5, g.time * 0.7, a.i + g.time);
    }
    for (let j = used; j < this.pool.length; j++) this.pool[j].visible = false;
    this.gl.info.autoReset = false;
    this.gl.info.reset();
    this.gl.render(this.scene, this.camera);
    this.flight.fov = this.camera.fov;
    this.flight.updateProjectionMatrix();
    this.gl.autoClear = false;
    this.gl.clearDepth();
    this.gl.render(this.foreground, this.flight);
    this.gl.autoClear = true;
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
      if (a.gate) {
        if (i >= 0) {
          ctx.strokeStyle = "#bfffff";
          ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
          ctx.fillStyle = "#fff";
          ctx.fillText(String(i + 1), x + r, y - r);
        }
        continue;
      }
      if (quality.level && a.valid) {
        ctx.globalCompositeOperation = "lighter";
        ctx.shadowBlur = 0;
        ctx.drawImage(this.particleCanvas, x - 2 * r, y - 2 * r, 4 * r, 4 * r);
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
      ctx.setLineDash(i >= 0 ? [] : [r * 0.8, r * 0.246]);
      circle(a, r, !a.valid ? "#97a5cc" : i >= 0 ? "#63fff6" : a.bolt ? "#ff374e" : "#ffd48abb");
      ctx.setLineDash([]);
      if (a.phase || a.hp > 1) {
        ctx.fillStyle = a.valid ? "#ffe1ac" : "#aab3cc";
        ctx.fillText(a.valid ? "×" + a.hp : "▣", x - 12, y + r + 21);
      }
      if (a.family === "Echo" && quality.trails) {
        ctx.globalAlpha = 0.45;
        circle({ ...a, x: a.x - 0.032 }, r * 0.84, "#ffaf75");
        ctx.globalAlpha = 1;
      }
      if (i >= 0) {
        ctx.strokeStyle = "#9affff";
        ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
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
      if (f.kind === "spark" && quality.level > 0) {
        const [x, y] = xy(f.p);
        for (let i = 0; i < 17; i++) {
          const a = i * 7.23,
            d = u * (47 + 9 * i);
          ctx.fillStyle = i % 2 ? "#fff" : "#ffc66f";
          ctx.fillRect(x + Math.sin(a) * d, y + Math.cos(a) * d, 4, 4);
        }
      }
      if (f.kind === "ray") {
        ctx.shadowColor = "#57f8ff";
        ctx.shadowBlur = quality.level * 9;
        ctx.strokeStyle = g.form === 2 ? "#ffe4ad" : "#92ffff";
        ctx.lineWidth = 6 * (1 - u);
        ctx.beginPath();
        ctx.moveTo(...xy(g.ship));
        ctx.lineTo(...xy(f.p));
        ctx.stroke();
      } else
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
      const color = [
        "#5cf4f0",
        "#62faff",
        "#8adfff",
        "#a4afff",
        "#c9a6ff",
        "#ffa7e6",
        "#ffbf9c",
        "#ffe187",
      ][n.degree];
      const [x, y] = xy(n);
      if (elapsed < 0.82) {
        const u = clamp(elapsed / 0.82);
        const energy = (1 - u) ** 2;
        ctx.globalAlpha = elapsed < 0 ? 0.34 : energy * (quality.flash ? 1 : 0.55);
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
