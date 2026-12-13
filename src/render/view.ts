import { CatmullRom } from "three/src/extras/core/Interpolations.js";
import * as T from "three";
import { ASPECT, type Point } from "../input/aim";
import { active, clamp, PPQ } from "../core/time";
import type { Runner } from "../game/runner";
import { families } from "../content/schema";
export const quality = { level: 1, flash: true, motion: true, trails: true, rgb: true };
export class View {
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
    const grid = new T.GridHelper(500, 100, 0x20a1d2, 0x114067);
    grid.position.set(0, -12, -160);
    this.scene.add(grid);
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
  draw(g: Runner) {
    this.pose(g);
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
      mat.color.set(a.bolt ? 0xff2828 : 0xffa448);
      mat.emissive.set(g.aim.locks.includes(a.id) ? 0x15c5af : 0x893324);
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
    ctx.font = "bold 20px monospace";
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
      circle(a, r, i >= 0 ? "#63fff6" : a.bolt ? "#ff374e" : "#ffd48a88");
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
      ctx.globalAlpha = 1 - u;
      if (f.kind === "ray") {
        ctx.strokeStyle = "#92ffff";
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
    ctx.fillText(g.song.name + "   " + Math.floor(g.tick / PPQ), 50, 48);
    ctx.fillText("◆".repeat(g.lives) + "   SYNC " + Math.floor(g.sync) + "   " + g.score, 1120, 48);
  }
}
