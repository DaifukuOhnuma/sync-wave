import { CatmullRom } from "three/src/extras/core/Interpolations.js";
import * as T from "three";
import { ASPECT, type Point } from "../input/aim";
import { active, clamp, BAR } from "../core/time";
import type { Runner } from "../game/runner";
import { families } from "../content/schema";
export const quality = { level: 1, flash: true, motion: true, trails: true, rgb: true };
import { Field } from "./field";
export class View {
  field: Field;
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
    const sun = new T.DirectionalLight(0xffffff, 3.7);
    sun.position.set(-4, 6, 2);
    this.scene.add(sun, new T.HemisphereLight(0x9ddcff, 0x602f90, 1.6));
    this.field = new Field(this.scene, this.rig);
    this.rig.add(this.ship);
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
    this.gl.setSize(width, Math.round(width / ASPECT), false);
    this.hud.width = width;
    this.hud.height = this.canvas.height;
  }
  pose(g: Runner) {
    const c = active(g.camera, g.tick),
      i = g.camera.indexOf(c),
      b = g.camera[i + 1] ?? c;
    const t = clamp((g.tick - c.tick) / (b.tick - c.tick || 1));
    const mix = (key: "x" | "y" | "z" | "pitch" | "yaw" | "roll" | "fov") => {
      const p = c[key],
        q = b[key];
      if (c.curve === "linear") return T.MathUtils.lerp(p, q, t);
      return CatmullRom(t, (g.camera[i - 1] ?? c)[key], p, q, (g.camera[i + 2] ?? b)[key]);
    };
    const d = Math.PI / 180;
    this.camera.position.set(mix("x"), mix("y"), mix("z"));
    this.camera.rotation.set(mix("pitch") * d, mix("yaw") * d, mix("roll") * d, "YXZ");
    this.camera.fov = mix("fov");
    this.camera.updateProjectionMatrix();
  }
  title(g: Runner) {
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
    const place = (m: T.Object3D, p: Point, z: number, r: number) => {
      m.position.set(p.x * z * k * ASPECT, p.y * z * k, -z);
      m.scale.setScalar(k * z * r);
    };
    place(this.ship, g.ship, 6, 0.14);
    this.ship.rotation.z = -g.aim.pos.x * 0.42;
    let used = 0;
    for (const a of g.actors) {
      if (a.beam !== undefined || a.depth <= 0 || a.hp <= 0) continue;
      const shape = this.shapes[families.indexOf(a.family)];
      let m = this.pool[used++];
      if (!m) {
        m = new T.Mesh(shape, new T.MeshPhongMaterial({ flatShading: true }));
        this.pool.push(m);
        this.rig.add(m);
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
    this.gl.render(this.scene, this.camera);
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
        ctx.fillText(String(i + 1), x + r, y - r);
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
    const p = g.aim.pos;
    circle(p, g.aim.assist * 450, g.aim.locks.length === 8 ? "#ffdf86" : "#67fffc");
    circle(p, 3, "white");
    ctx.fillStyle = "white";
    ctx.fillText(g.aim.locks.length + "/8", xy(p)[0] + 34, xy(p)[1] + 8);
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
