import * as T from "three";
import { random, PPQ } from "../core/time";
import { scenes } from "../content/schema";
import type { Runner } from "../game/runner";
import { quality } from "./view";

const halo = `
 varying vec2 vUv;
 uniform float clock,level,mode,beat,rgb;
 uniform vec3 tint;
 float hash(vec2 p){return fract(sin(dot(p,vec2(13.361,71.47)))*43758.5453);}
 void main(){
 vec2 p=(vUv-.5)*vec2(1.77778,1.);
 bool title=mode<0.;
 if(title)p-=vec2(.36,.014);
 float d=length(p);
 vec3 c=vec3(.009,.018,.052);
 vec3 color=title?vec3(.08,.38,1.):tint;
 float lobe=p.y+.16*p.x+.047*sin(6.*p.x+clock*.15);
 c+=color*(.23+.14*beat)*exp(-3.6*d);
 c+=vec3(.27,.045,.55)*exp(-4.*length(p+vec2(-.23,.25)));
 c+=color*(title? .065:.12)*exp(-abs(lobe)*15.)*exp(-abs(p.x)*2.);
 if(title){
 c+=vec3(.03,.42,.68)*exp(-7.*length(p+vec2(.26,-.2)));
 c+=vec3(.32,.055,.72)*exp(-12.*abs(d-.292))*(1.-smoothstep(-.4,.1,p.y));
 c*=.17+.83*smoothstep(-.89,-.18,p.x);
 }else{
 c+=color*exp(-d*14.)*.54;
 if(mode==4.) c+=vec3(.16,.19,.23)*smoothstep(-.15,.42,p.y);
 if(mode>5.5)c+=vec3(.8,.34,.13)*exp(-abs(p.y+.014)*10.);
 }
 c+=vec3(.015)*hash(gl_FragCoord.xy);
 c*=1.-.5*smoothstep(.42,1.2,d);
 c.r+=rgb*.012*sin(24.*p.x+clock);
 gl_FragColor=vec4(c*level,1.);
 }`;
const orbVertex = `
 uniform float clock,beat;
 varying float energy;
 varying vec3 dye;
 void main(){
 vec3 p=position;
 float a=atan(p.z,p.x),y=p.y;
 float fold=sin(a*4.+y*6.+clock*.48)+.46*sin(a*9.-y*11.+clock*.32);
 float ripple=sin(y*24.+a*3.-clock*.46);
 float band=sin(y*11.+a*2.+clock*.26);
 float weight=1.-y*y;
 float amp=weight*(.099*fold+.043*ripple+.048*band);
 p*=1.+amp+.014*beat;
 p.y+=weight*(.077*fold+.058*band);
 vec4 mv=modelViewMatrix*vec4(p,1.);
 vec3 norm=normalize(normalMatrix*p);
 float rim=pow(1.-abs(norm.z),1.42);
 energy=(.24+rim*.92+smoothstep(.015,.17,amp)*.76)*(.52+.48*step(-.05,norm.z));
 dye=mix(vec3(.13,.21,1.),vec3(.08,1.,.99),smoothstep(-.25,.57,y+.27*fold));
 dye=mix(dye,vec3(.86,.18,1.),smoothstep(.18,.81,-y+.16*fold));
 gl_Position=projectionMatrix*mv;
 gl_PointSize=1.65+1.8*rim;
 }`;
const orbFragment = `varying vec3 dye;varying float energy;uniform float alpha;
 void main(){gl_FragColor=vec4(dye*energy,alpha);}`;
const vertex = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}`;
const neon = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
export class Field {
  uniforms = {
    clock: { value: 0 },
    level: { value: 1 },
    mode: { value: -1 },
    beat: { value: 0 },
    rgb: { value: 1 },
    tint: { value: new T.Color() },
  };
  orb = new T.Group();
  rings = new T.Group();
  array = new T.Group();
  stars: T.Points;
  gates: T.InstancedMesh;
  pillars: T.InstancedMesh;
  terrain: T.LineSegments;
  scratch = new T.Object3D();
  constructor(scene: T.Scene, rig: T.Group) {
    const sky = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: halo,
        uniforms: this.uniforms,
        depthTest: false,
        depthWrite: false,
      }),
    );
    sky.renderOrder = -100;
    sky.frustumCulled = false;
    scene.add(sky);
    const rng = random(97431);
    const geometry = (pts: number[]) =>
      new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    const pts: number[] = [];
    for (let i = 0; i < 6400; i++) pts.push((rng() - 0.5) * 370, (rng() - 0.5) * 230, -rng() * 232);
    this.stars = new T.Points(
      geometry(pts),
      new T.PointsMaterial({ color: 0xaacedf, size: 0.21, opacity: 0.78, ...neon }),
    );
    rig.add(this.stars);
    // The title carrier is a deformed sphere sampled along magnetic latitude lines.
    const waves: number[] = [],
      dust: number[] = [];
    for (let i = 1; i < 164; i++) {
      const phi = (Math.PI * i) / 164;
      for (let j = 0; j < 256; j++) {
        for (const n of [j, j + 1]) {
          const a = (n * Math.PI) / 128;
          const p = [Math.sin(phi) * Math.cos(a), Math.cos(phi), Math.sin(phi) * Math.sin(a)];
          if (i % 13 !== 0) waves.push(...p);
          if (n === j && rng() > 0.62) dust.push(...p.map((v) => v * (1.016 + rng() * 0.076)));
        }
      }
    }
    const shader = (alpha: number) =>
      new T.ShaderMaterial({
        vertexShader: orbVertex,
        fragmentShader: orbFragment,
        uniforms: { ...this.uniforms, alpha: { value: alpha } },
        ...neon,
      });
    this.orb.add(
      new T.LineSegments(geometry(waves), shader(0.68)),
      new T.Points(geometry(dust), shader(0.49)),
    );
    const dark = new T.Mesh(
      new T.SphereGeometry(0.872, 64, 48),
      new T.MeshBasicMaterial({ color: 0x010518, fog: false }),
    );
    this.orb.add(dark);
    for (const [i, r] of [1.16, 1.21, 1.26, 1.42, 1.58, 1.66].entries()) {
      const lines: number[] = [];
      for (let j = 0; j < 760; j++) {
        if (i % 3 === 0 && j % 3 !== 0) continue;
        if (i === 1 && Math.sin(j * 0.023) < -0.7) continue;
        for (const k of [j, j + 1]) {
          const a = (k * Math.PI) / 380,
            rad = r + (i === 3 && k % 5 === 0 ? 0.018 : 0);
          lines.push(Math.cos(a) * rad, Math.sin(a) * rad, 0);
        }
      }
      const ring = new T.LineSegments(
        geometry(lines),
        new T.LineBasicMaterial({
          color: i % 2 ? 0x6aaaff : 0x49ecff,
          opacity: i === 1 ? 0.65 : 0.29,
          ...neon,
        }),
      );
      ring.rotation.x = i < 4 ? 1.18 + i * 0.06 : 0.2 + i * 0.035;
      ring.rotation.y = i < 4 ? 0.04 : 0.75;
      this.rings.add(ring);
    }
    rig.add(this.orb, this.rings, this.array);
    for (let i = 0; i < 6; i++) {
      const shell =
        i % 2 === 0
          ? new T.IcosahedronGeometry(1 + i * 0.16, i === 0 ? 0 : 1)
          : new T.TorusGeometry(1 + i * 0.17, 0.018, 4, 72);
      const m = new T.Mesh(
        shell,
        new T.MeshBasicMaterial({
          wireframe: i % 2 === 0,
          color: i % 2 ? 0xffb286 : 0xf55255,
          opacity: i % 2 ? 0.65 : 0.42,
          ...neon,
        }),
      );
      this.array.add(m);
    }
    const core = new T.Mesh(
      new T.IcosahedronGeometry(0.98),
      new T.MeshPhongMaterial({ color: 0x351532, emissive: 0x270f22, flatShading: true }),
    );
    this.array.add(core);
    this.gates = new T.InstancedMesh(
      new T.TorusGeometry(1, 0.003, 4, 40),
      new T.MeshBasicMaterial({ ...neon }),
      28,
    );
    this.pillars = new T.InstancedMesh(
      new T.BoxGeometry(1, 1, 1),
      new T.MeshPhongMaterial({ color: 0x0c1330, emissive: 0x050a21, flatShading: true }),
      320,
    );
    // Background towers must never conceal an eligible lock.
    this.pillars.renderOrder = -20;
    (this.pillars.material as T.Material).depthWrite = false;
    for (const m of [this.gates, this.pillars]) {
      m.frustumCulled = false;
      scene.add(m);
    }
    const lines: number[] = [];
    const height = (i: number, j: number) =>
      -15 +
      Math.min(1, Math.max(0, (Math.abs(i) - 3) * 0.14)) *
        (14 + 7 * Math.sin(i * 0.54 + j * 0.34) + 5 * Math.cos(j * 0.87 - i * 0.17));
    for (let j = 0; j < 104; j++)
      for (let i = -36; i < 36; i++) {
        const pt = (i: number, j: number) => [i * 3, height(i, j), -j * 3];
        lines.push(...pt(i, j), ...pt(i + 1, j), ...pt(i, j), ...pt(i, j + 1));
      }
    this.terrain = new T.LineSegments(
      geometry(lines),
      new T.LineBasicMaterial({ ...neon, color: 0x2050a1, opacity: 0.42 }),
    );
    scene.add(this.terrain);
  }
  update(g: Runner, camera: T.PerspectiveCamera, title = false, level = 0) {
    const u = this.uniforms,
      sky = g.sky,
      mode = title ? -1 : scenes.indexOf(sky.scene),
      t = title ? performance.now() / 1000 : g.time;
    const beat = title ? 0 : (1 - (g.tick % PPQ) / PPQ) ** 4 * sky.pulse * (quality.flash ? 1 : 0.18);
    u.clock.value = t;
    u.mode.value = mode;
    u.beat.value = beat;
    u.tint.value.set(sky.color);
    u.level.value = title ? 1 : sky.intensity;
    u.rgb.value = quality.rgb ? 1 : 0;
    const zoom = Math.tan((camera.fov * Math.PI) / 360);
    this.orb.visible = this.rings.visible = title || mode === 4 || mode === 6;
    this.orb.position.set(title ? 7.36 * zoom : 0, title ? 0.1 : 1, -10);
    this.orb.scale.setScalar((title ? 5.5 : mode === 4 ? 2.7 : 3.4) * zoom);
    this.orb.rotation.set(0.27, t * (quality.motion ? 0.105 : 0.024), -0.42);
    this.rings.position.copy(this.orb.position);
    this.rings.scale.copy(this.orb.scale);
    this.rings.rotation.z = 0.34 + Math.sin(t * 0.24) * 0.12;
    if (!title) {
      this.orb.position.multiplyScalar(14);
      this.rings.position.copy(this.orb.position);
      this.orb.scale.multiplyScalar(14);
      this.rings.scale.copy(this.orb.scale);
    }
    this.stars.position.z = (t * (title ? 0.13 : 1.2)) % 12;
    this.stars.geometry.setDrawRange(
      0,
      ((title ? 1 : sky.particles) * [1800, 4100, 6400][quality.level]) | 0,
    );
    this.array.visible = !title && !g.victory && (mode === 5 || !!g.phase);
    for (const m of this.orb.children) {
      if (m instanceof T.Points) m.visible = quality.level !== 0;
    }
    if (this.array.visible) {
      this.array.position.set(0, 1, -48);
      this.array.scale.setScalar((10 + beat * 0.96) * (g.phase?.phase === 3 ? 0.79 : 1));
      for (const [i, m] of this.array.children.entries()) {
        m.rotation.set(t * (i % 2 ? 0.15 : 0.25), t * (i % 2 ? 0.34 : -0.13), i + t * 0.1);
        m.visible = i >= (g.phase?.phase ?? 1) - 1;
      }
    }
    this.gates.visible = !title && [0, 1, 2, 3, 5].includes(mode);
    this.pillars.visible = !title && [1, 2, 3, 5].includes(mode);
    this.terrain.visible = !title && [0, 2, 4, 6].includes(mode);
    if (title) return;
    const m = this.scratch,
      z = camera.position.z,
      tint = u.tint.value;
    // Wrap only after crossing the mesh; avoid a one-cell jump at each rail step.
    this.terrain.position.z = 18 + Math.ceil(z / 192) * 192;
    this.terrain.geometry.setDrawRange(
      0,
      quality.level === 0 ? 72 * 4 * (Math.floor((this.terrain.position.z - z) / 3) + 30) : Infinity,
    );
    this.terrain.position.y = camera.position.y;
    const mat = this.terrain.material as T.LineBasicMaterial;
    mat.color.copy(tint).multiplyScalar(0.5 + beat * 0.16);
    this.gates.count = [11, 19, 28][quality.level];
    const gate = this.gates.material as T.MeshBasicMaterial;
    gate.color.copy(tint);
    gate.opacity = 0.26 + beat * 0.16;
    for (let i = 0; i < this.gates.count; i++) {
      const n = Math.floor(-z / 12) + i;
      m.position.set(8 * Math.sin(n * 0.35), camera.position.y - 2, -n * 12);
      m.rotation.set(0.08 * Math.sin(n), 0.15 * Math.cos(n), n * 0.27 + t * 0.08);
      const r = (mode === 3 ? 19 : 31) + Math.sin(n * 0.33 + t) * 3 + beat * 1.6 + level * 3;
      m.scale.set(r, r * (mode === 2 ? 0.61 : 1), 1);
      m.updateMatrix();
      this.gates.setMatrixAt(i, m.matrix);
    }
    this.gates.instanceMatrix.needsUpdate = true;
    this.pillars.count = [86, 190, 320][quality.level];
    for (let i = 0; i < this.pillars.count; i++) {
      const n = Math.floor(-z / 2.2) + i,
        sign = n % 2 ? 1 : -1;
      const a = n * 0.51 + t * 0.06,
        r = 38 + 11 * Math.sin(n * 7);
      m.position.set(
        mode === 3 ? Math.cos(a) * r : sign * r,
        mode === 3 ? Math.sin(a) * r : -13 + Math.sin(n * 4) * 10,
        -n * 2.2,
      );
      m.rotation.set(mode === 2 ? 0.45 : 0, n, mode === 3 ? a : 0);
      m.scale.set(0.7 + 4 * (1 + Math.sin(n)), mode === 3 ? 2 : 16 + 14 * (1 + Math.cos(n)), 3);
      m.updateMatrix();
      this.pillars.setMatrixAt(i, m.matrix);
    }
    this.pillars.instanceMatrix.needsUpdate = true;
  }
}
