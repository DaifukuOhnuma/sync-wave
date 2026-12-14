import * as T from "three";
import { BAR, random } from "../core/time";
import type { Runner } from "../game/runner";
import type { Anchors } from "./resonance";
import { signal } from "./surfaces";

const rings = 48,
  sides = 64;
type Uniforms = Record<string, T.IUniform>;
const light = {
  transparent: true,
  blending: T.AdditiveBlending,
  depthWrite: false,
};

// Cross sections sampled along the same spline as the buildings. The shader
// expands each ring into a rippled surface. Grid coordinates are continuous
// in score space, including when the first ring rolls off the back.
export class Weave extends T.Mesh<T.PlaneGeometry, T.ShaderMaterial> {
  private first = NaN;
  private rail?: Runner["camera"];
  constructor(uniforms: Uniforms) {
    super(
      new T.PlaneGeometry(1, 1, sides, rings),
      new T.ShaderMaterial({
        ...light,
        side: T.DoubleSide,
        forceSinglePass: true,
        uniforms,
        vertexShader: skin,
        fragmentShader: thread,
      }),
    );
    this.frustumCulled = false;
    this.renderOrder = 3;
    (this.geometry.attributes.position as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
  }
  follow(g: Runner, anchors: Anchors, level: number) {
    const first = Math.floor(g.railTick / BAR) - 1;
    this.geometry.setDrawRange(0, sides * 6 * [25, 38, rings][level]);
    if (first === this.first && g.camera === this.rail) return;
    this.first = first;
    this.rail = g.camera;
    const vertices = this.geometry.attributes.position;
    for (let i = 0; i <= rings; i++) {
      const p = anchors.at(g, first + i / 4);
      for (let j = 0; j <= sides; j++) vertices.setXYZ(i * (sides + 1) + j, p.x, p.y, p.z);
    }
    vertices.needsUpdate = true;
  }
}

const skin =
  signal +
  `
varying vec2 cell;
varying float depth, aperture, axis;
varying vec3 playing;
void main(){
  float z=-position.z;
  float angle=uv.x*6.2831853;
  float t=clock*.51;
  float orbit=sin(z*.039+t*.42);
  float swirl=biome==2. ? .034 : biome==3. ? -.018 : .006;
  float a=angle+z*swirl+orbit*.38+charge*(.37*sin(z*.11+t)+.005*flow);
  float pleat=cos(angle*6.+z*.042+t)*.5+.5;
  float rib=sin(a*3.+z*.067+t*.93);
  float arch=cos(2.*a+.21*sin(z*.054)+.31*orbit);
  float spread=biome==1.?1.09:biome==4.?1.45:biome==0.?.79:1.;
  float r=spread*(16.5+5.3*orbit+rib*2.3+3.2*pleat);
  float sector=mod(floor(uv.x*32.),8.);
  vec4 voice=voices[int(sector)];
  float hit=exp(-.075*abs(z-travel-11.-90.*voice.x))*voice.y;
  r+=motion*(hit*4.8+touch.z*2.8*cos(a*2.+touch.x*3.));
  float neck=sin(.105*z-.061*flow+2.*angle);
  r=mix(r,9.1+2.1*neck+1.9*pleat,charge);
  vec2 p=vec2(cos(a),sin(a))*r;
  p.x*=1.15-.11*charge;
  vec4 eye=viewMatrix*vec4(position+vec3(p,0.),1.);
  depth=-eye.z;
  float weave=biome==0.?arch+.21*rib:biome==1.?-sin(a)+.22*orbit:
    biome==2.?sin(angle*3.+.049*z):biome==3.?cos(angle*4.+z*.027):
    biome==4.||biome==6.?-sin(a)+.35*rib:arch+.4*orbit;
  // Long overhead ridges alternate with open sky for the first eight bars.
  float crown=smoothstep(-.28,.67,sin(a))*smoothstep(-.65,.51,cos(z*.047+rib*.7));
  float ribs=smoothstep(-.19,.91,weave);
  aperture=mix(max(ribs,biome==0.?crown:0.),1.,charge);
  if(biome==0.)aperture*=smoothstep(.8,5.6,bar);
  if(biome==1.)aperture*=mix(1.,.15,smoothstep(4.,10.,bar)*(1.-smoothstep(15.,20.,bar)));
  if(biome==4.)aperture*=.26+.74*charge;
  axis=pleat;
  cell=vec2(uv.x*32.,(z-.23*flow)/4.6);
  playing=note(int(mod(floor(uv.x*32.),8.)),depth);
  gl_Position=projectionMatrix*eye;
}`;

const thread =
  signal +
  `
varying vec2 cell;
varying float depth,aperture,axis;
varying vec3 playing;
float stroke(float u,float weight){
  float w=max(.00001,fwidth(u));
  return (1.-smoothstep(0.,w*weight,abs(fract(u+.5)-.5)))*(1.-smoothstep(.29,1.,w));
}
void main(){
  float longitudinal=stroke(cell.x,1.05);
  float beam=stroke(cell.x*.25,1.65);
  float transverse=stroke(cell.y,.94);
  float cut=stroke(cell.x+cell.y,.76);
  float joint=stroke(cell.x,2.65)*stroke(cell.y,2.65);
  float depthFade=smoothstep(2.,12.,depth)*(1.-smoothstep(42.,117.,depth));
  float intensity=depthFade*aperture*strength*mix(biome==1.?1.27:1.86,.87,charge);
  float crest=pow(.5+.5*cos(cell.y*.87+clock*2.8),12.);
  vec3 dye=mix(tone,vec3(.59,.39,1.),.49*axis);
  vec3 cool=mix(dye,vec3(.51,1.,1.),.19+.4*charge);
  vec3 highlight=mix(vec3(.75,.95,1.),vec3(1.,.59,.26),axis*axis);
  float wire=.33*longitudinal+.25*transverse+.18*cut;
  float heat=.11+.28*charge+.47*crest;
  vec3 c=(cool+playing*.88)*wire*(.76+.47*charge);
  c+=beam*(cool+playing)*heat*.49+highlight*joint*(.46+.57*charge);
  c+=transverse*crest*(cool+highlight)*(.095+.24*charge);
  gl_FragColor=vec4(c*intensity,1.);
}`;

// Two projected endpoints per particle produce tapered trails with a finite
// width in pixels. They live in the flight volume, in front of the wall.
export function streaks(uniforms: Uniforms) {
  const rng = random(4309);
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  geo.setAttribute(
    "seed",
    new T.InstancedBufferAttribute(
      Float32Array.from({ length: 2304 * 4 }, () => rng()),
      4,
    ),
  );
  const particles = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      ...light,
      uniforms,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader:
        signal +
        `
    uniform float particles,tail,screen;
    attribute vec4 seed;
    varying vec3 color0;
    varying vec2 uv0;
    void main(){
      float z=mod(118.*seed.z-clock*11.-flow,118.);
      float a=seed.x*6.283185+seed.w*.06+.32*sin(clock*.87+seed.z*17.);
      float r=2.6+seed.y*seed.y*15.+sin(a*5.)*.62;
      vec2 spoke=vec2(cos(a),sin(a));
      float width=(1.16+3.2*seed.w)*max(screen,500.)/880.;
      float span=tail*(.12+charge*1.75+rush*(10.+21.*seed.y));
      float d=max(1.,z)+position.y*(span+.025*max(z,4.)/r);
      vec2 offset=vec2(-spoke.y,spoke.x)*width*(1.-position.y*.85)*d/screen;
      vec2 p=spoke*r+offset;
      float life=smoothstep(2.,7.,z)*(1.-smoothstep(32.,82.,z));
      float activeCount=smoothstep(seed.w*.86,seed.w*.86+.13,charge);
      vec3 hue=mix(tone,vec3(1.,.49,.21),step(.71,fract(seed.x*79.)));
      color0=mix(hue,vec3(.89,.99,1.),.44*seed.y)*strength*life*activeCount
        *min(1.,particles*3.6)*(.74+.87*charge);
      uv0=position.xy;
      gl_Position=projectionMatrix*vec4(p.x,p.y+.047*d,-d,1.);
    }`,
      fragmentShader: `
      varying vec3 color0;
      varying vec2 uv0;
      void main(){
        float fade=(1.-abs(uv0.x))*(1.-uv0.y);
        gl_FragColor=vec4(color0*fade,1.);
      }`,
    }),
  );
  particles.frustumCulled = false;
  particles.renderOrder = 4;
  return particles;
}
