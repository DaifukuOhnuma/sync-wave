import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { families, type Family } from "../content/schema";
import type { Runner } from "../game/runner";
import { PPQ } from "../core/time";

const tau = 2 * Math.PI;
// The frozen shell shares the enemy's exact triangles. A per-face impulse
// splits them only on its final note. The fragment edges stay legible on Low.
const fracture = () =>
  new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    vertexShader: `
  varying vec3 bary, tint;
  varying float alpha;
  void main(){
    float u=instanceColor.r;
    int corner=gl_VertexID%3;
    bary=corner==0?vec3(1,0,0):corner==1?vec3(0,1,0):vec3(0,0,1);
    float id=float(gl_VertexID/3)+instanceColor.b*9.;
    vec3 v=fract(sin(id*vec3(13.451,3.921,71.213))*5531.7)*2.-1.;
    float d=1.-pow(1.-u,3.);
    vec3 p=position*(1.-.93*d)+v*(.15+2.35*d)*d;
    p.y-=u*u;
    float rim=abs(dot(normalMatrix*mat3(instanceMatrix)*normal,vec3(0.,0.,1.)));
    tint=mix(vec3(.12,.31,.76),vec3(.47,.95,1.),clamp(rim*.4+v.x*.23+.28,0.,1.));
    tint=mix(tint,vec3(1.,.83,.43),d*max(v.y,0.));
    tint+=vec3(.40,.26,.15)*instanceColor.g;
    alpha=1.-smoothstep(.18,1.,u);
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
  }`,
    fragmentShader: `
  varying vec3 bary,tint;
  varying float alpha;
  void main(){
    vec3 edge=smoothstep(vec3(0.),max(fwidth(bary)*.67,vec3(.001)),bary);
    float line=1.-min(edge.x,min(edge.y,edge.z));
    gl_FragColor=vec4(mix(tint*.57,vec3(.78,1.,1.),line*.85),alpha);
  }`,
  });
type Hull = Family | "Bolt";
const gold = 0xffa432,
  ivory = 0xffe2a6,
  shadow = 0x77263f,
  red = 0xf34424;

// Sculpt a ridge, a separate underside and an asymmetric leading edge.
// Each family has its own silhouette and folds, lit in world space.
function vane(length: number, width: number, sweep: number, tip: number) {
  const outline = [
    [0.22, 0, -0.18],
    [length * 0.56, width, sweep],
    [length, 0, tip],
    [length * 0.73, -width * 0.79, sweep * 0.68],
  ];
  const crest = [length * 0.54, 0, 0.39],
    keel = [length * 0.55, 0, -0.5];
  const p: number[] = [],
    colors: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = outline[i],
      b = outline[(i + 1) % 4];
    p.push(...b, ...a, ...crest, ...a, ...b, ...keel);
    for (const color of [[ivory, gold, red, 0xf68a35][i], i % 2 ? shadow : red]) {
      const c = new T.Color(color);
      for (let k = 0; k < 3; k++) colors.push(c.r, c.g, c.b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function model(f: Hull) {
  const parts: T.BufferGeometry[] = [];
  const add = (shape: T.BufferGeometry, c: number) => {
    const m = shape.index ? shape.toNonIndexed() : shape;
    m.deleteAttribute("uv");
    const tint = new T.Color(c);
    const colors = new Float32Array(m.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    m.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(m);
  };
  const wings = (count: number, length: number, width: number, z: number, tip: number, spin = 0) => {
    for (let i = 0; i < count; i++)
      parts.push(vane(length, width, z, tip).rotateZ(spin + (tau * i) / count));
  };
  const ring = (r: number, t: number, x: number, y: number, c: number, arc = tau) =>
    add(new T.TorusGeometry(r, t, 5, 28, arc).rotateX(x).rotateY(y), c);
  switch (f) {
    case "Pulse":
      wings(4, 1.12, 0.31, 0.04, -0.52, Math.PI / 4);
      ring(0.53, 0.047, 0, 0, gold);
      break;
    case "Shard":
      wings(3, 1.25, 0.2, -0.54, -1.04);
      add(new T.OctahedronGeometry().scale(0.44, 0.44, 1.05), gold);
      break;
    case "Orbit":
      ring(0.89, 0.1, 0.48, 0, gold);
      ring(0.78, 0.041, -0.63, 0.32, ivory);
      for (let i = 0; i < 3; i++)
        add(
          new T.OctahedronGeometry(0.23)
            .translate(0.9, 0, 0)
            .rotateZ((i * tau) / 3)
            .rotateX(0.48),
          red,
        );
      break;
    case "Echo":
      wings(2, 1.32, 0.41, -0.32, 0.42);
      ring(0.83, 0.077, -0.57, 0, ivory, Math.PI);
      ring(0.82, 0.05, 0.64, Math.PI, red, Math.PI);
      break;
    case "Prism":
      wings(3, 1.12, 0.43, 0.15, -0.25);
      wings(3, 0.94, 0.29, -0.43, 0.51, Math.PI / 3);
      break;
    case "Anomaly":
      add(new T.TorusKnotGeometry(0.72, 0.14, 54, 5), 0xff6366);
      ring(1.01, 0.045, 0.8, 0, ivory);
      break;
    case "Guardian":
      wings(6, 1.14, 0.32, -0.43, 0.49);
      ring(0.76, 0.077, 0.32, 0, red);
      ring(0.87, 0.032, -0.46, 0, ivory);
      break;
    case "Bolt":
      add(new T.OctahedronGeometry().scale(0.82, 0.82, 1.7), 0xff2525);
      ring(0.8, 0.14, 0.2, 0, red);
      break;
  }
  add(new T.IcosahedronGeometry(0.45), shadow);
  add(new T.TorusGeometry(0.33, 0.059, 5, 16).translate(0, 0, 0.37), ivory);
  return mergeGeometries(parts);
}

// Tapered luminous contrails, rendered in the same depth buffer as the hull.
function wake() {
  const g = new T.BufferGeometry();
  const p: number[] = [],
    c: number[] = [];
  for (const side of [-1, 1]) {
    for (const x of [0.22, 0.38, 0.27]) {
      p.push(side * x, 0, x === 0.27 ? -5.8 : -0.2);
      c.push(1, 0.32, 0.07, x === 0.27 ? 0 : 0.72);
    }
  }
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(c, 4));
  return g;
}

function batch(g: T.BufferGeometry, m: T.Material) {
  const b = new T.InstancedMesh(g, m, 224);
  b.frustumCulled = false;
  b.instanceMatrix.setUsage(T.DynamicDrawUsage);
  b.count = 0;
  return b;
}

export class Fleet extends T.Group {
  hulls = new Map<Hull, T.InstancedMesh>();
  shells = new Map<Hull, T.InstancedMesh>();
  heart = batch(
    new T.IcosahedronGeometry(1, 1),
    new T.ShaderMaterial({
      vertexShader: `varying vec3 light;
    void main(){
      vec4 pos=modelViewMatrix*instanceMatrix*vec4(position,1.);
      vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*normal);
      float face=max(0.,dot(normalize(-pos.xyz),n));
      float highlight=max(0.,dot(normalize(vec3(-.4,.55,.84)),n));
      light=instanceColor*(.44+.86*pow(face,.62))+vec3(.74)*pow(highlight,5.);
      gl_Position=projectionMatrix*pos;
    }`,
      fragmentShader: `varying vec3 light;
    void main(){gl_FragColor=vec4(light,1.);}`,
    }),
  );
  tails = batch(
    wake(),
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  temp = new T.Object3D();
  tint = new T.Color();
  constructor() {
    super();
    const surface = new T.MeshPhongMaterial({
      flatShading: true,
      vertexColors: true,
      shininess: 18,
      specular: 0xfee2af,
      emissive: 0x1b0504,
    });
    const glass = fracture();
    for (const family of [...families, "Bolt"] as const) {
      const hull = batch(model(family), surface);
      const shell = batch(hull.geometry, glass);
      this.add(hull, shell);
      this.shells.set(family, shell);
      this.hulls.set(family, hull);
    }
    this.add(this.heart, this.tails);
  }
  update(g: Runner, trails: boolean, motion: boolean, flash = true) {
    for (const m of this.children as T.InstancedMesh[]) m.count = 0;
    const o = this.temp,
      beat = (1 - (g.playTick % PPQ) / PPQ) ** 4;
    const speed = motion ? 1 : 0.4;
    for (const a of [...g.actors.filter((a) => !g.frozen.has(a)), ...g.frozen.keys()]) {
      const ice = g.frozen.get(a);
      if (
        a.beam !== undefined ||
        a.gate ||
        (!ice && a.hp <= 0) ||
        a.depth <= 1 ||
        Math.abs(a.x) > 1.6 ||
        Math.abs(a.y) > 1.65
      )
        continue;
      const t = (ice?.time ?? g.time) * speed;
      const spin = t * (a.i % 2 ? -1 : 1) * (a.phase ? 0.47 : 0.98);
      const hull = this.hulls.get(a.bolt ? "Bolt" : a.family)!;
      o.position.copy(a.world);
      o.rotation.set(
        0.37 * Math.sin(t * 1.65 + a.i),
        0.34 * Math.cos(t + a.i) - a.x * 0.49,
        a.i * 1.3 + spin,
      );
      if (a.bolt) o.rotation.set(0, 0, spin * 3);
      if (ice) {
        if (!motion && ice.shattered) continue;
        const shell = this.shells.get(a.bolt ? "Bolt" : a.family)!;
        if (shell.count >= shell.instanceMatrix.count) continue;
        g.space.at(a, a.depth, o.position);
        o.quaternion.premultiply(ice.inverse).premultiply(g.space.rotation);
        o.scale.setScalar((a.size * g.space.k) / ice.lens);
        o.updateMatrix();
        const age = (g.playTick - ice.until) / PPQ;
        const glow = flash ? Math.max(0, 1 - Math.abs(age) * 6) : 0;
        shell.setMatrixAt(shell.count, o.matrix);
        shell.setColorAt(shell.count++, this.tint.setRGB(Math.max(0, age / 0.75), glow, a.i + 1));
        continue;
      }
      o.scale.setScalar(a.size);
      o.updateMatrix();
      const locked = g.aim.locks.includes(a.id);
      const color = !a.valid ? 0x443b6a : locked ? 0x8cffff : a.phase ? 0xff7152 : 0xffffff;
      hull.setMatrixAt(hull.count, o.matrix);
      hull.setColorAt(hull.count++, this.tint.set(color));
      o.translateZ(a.size * (a.bolt ? 1.23 : 0.52));
      const coreX = o.position.x,
        coreY = o.position.y,
        coreZ = o.position.z;
      if (trails && !a.phase && !a.bolt) {
        o.position.copy(a.world);
        o.rotation.set(0, 0, spin * 0.18 + a.i);
        o.updateMatrix();
        this.tails.setMatrixAt(this.tails.count++, o.matrix);
      }
      o.rotation.set(t, spin, a.i + t);
      o.position.set(coreX, coreY, coreZ);
      o.scale.setScalar(a.size * (0.26 + 0.045 * beat + (locked ? 0.12 : 0)));
      o.updateMatrix();
      this.heart.setMatrixAt(this.heart.count, o.matrix);
      this.heart.setColorAt(
        this.heart.count++,
        this.tint.set(!a.valid ? 0x8491cb : locked ? 0x6fffff : a.bolt ? 0xffc5c5 : 0xffda6c),
      );
    }
    for (const m of this.children as T.InstancedMesh[]) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
