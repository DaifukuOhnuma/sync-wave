import * as T from "three";
import { BAR, clamp } from "../core/time";
import { scenes } from "../content/schema";
import type { Runner } from "../game/runner";
import type { Anchors } from "./resonance";
import { signal } from "./surfaces";

// Each entry is fixed to a point along the editable rail, in local bars.
// Approach it from afar, pass through its negative space, then leave it behind.
const sites: number[][] = [[6.7], [6, 14, 19], [10, 23], [6, 15, 24], [13, 20], [], [8, 14]];
const vertex =
  signal +
  `
uniform float form,part,open,stage,power;
varying vec3 ink;
varying vec2 cell;
varying float visibility,depth,cut;
const float TAU=6.2831853;
void main(){
  float s=uv.x*2.-1., v=uv.y, h=v*2.-1.;
  float t=clock*.19;
  float a=uv.x*TAU;
  float key=mod(floor(8.*uv.x),8.);
  vec4 sound=voices[int(key)];
  float reply=sound.y*(1.-.5*sound.x);
  float swell=reply*motion;
  float blades=form==5.?(stage==1.?6.:stage==2.?4.:1.):8.;
  float ridges=cos(blades*a);
  float petals=pow(.5+.5*ridges,1.8);
  float dir=part==1.?-1.:1.;
  vec3 p;
  cut=1.;
  cell=uv*vec2(96.,24.);
  if(form==0.) {
    // Eight pleated vanes, played from the inner rim to the tips.
    float r=15.+v*(13.+petals*26.)+2.*swell;
    a+=.44*v+t*.4;
    p=vec3(cos(a)*r,sin(a)*r,h*4.+(petals-.48)*17.*v-swell*8.);
    cut=mix(1.,smoothstep(-.85,.04,ridges),smoothstep(.17,.89,v));
  } else if(form==1.) {
    // Glass suspension bridges. Each end stands above the city on cables.
    float crest=pow(abs(s),1.65);
    float z=cos(s*3.14)*12.+v*6.;
    p=vec3(s*82.,12.+crest*53.+v*(5.+24.*crest)+sin(s*12.+t)*1.1+4.*swell,z);
    p.xy=mat2(.98,dir*.2,-dir*.2,.98)*p.xy;
    cell=uv*vec2(144.,12.);
  } else if(form==2.) {
    // Two turns in a twisted resonator. The exit is through the hollow bore.
    float b=a*2.+t*dir;
    float r=23.+h*9.*cos(a*3.+t)+swell*4.;
    p=vec3(r*cos(b),r*sin(b),s*60.+h*11.*sin(a*3.+t));
    cell=uv*vec2(152.,12.);
  } else if(form==3.) {
    // The concentric banks of fins counter-rotate with alternate phrases.
    float r=13.+v*(19.+13.*petals)+swell*3.;
    a+=dir*(t*1.65+v*.92);
    p=vec3(cos(a)*r,sin(a)*r,10.*sin(a*4.+t)+h*7.);
    cut=smoothstep(-.92,-.55,ridges);
  } else if(form==4.) {
    // A band passing both in front of and behind the planet.
    float r=part==0.?72.+v*44.:28.+v*21.;
    p=vec3(cos(a)*r,sin(a)*r*.34+h*1.6+6.*sin(2.*a+t)+5.*swell,sin(a)*r*.91);
    p.xy=mat2(.94,-.342,.342,.94)*p.xy;
    cell=uv*vec2(80.,42.);
  } else if(form==5.){
    float r=12.+v*(6.+9.*petals)+swell*2.+(3.-stage)*2.;
    a+=t*(stage==2.?-1.:1.)+v*.51;
    p=vec3(cos(a)*r,sin(a)*r,6.*ridges-5.*v);
    cut=smoothstep(-.61,.21,ridges);
  } else if(form==6.) {
    float wing=abs(s);
    float bend=sin(wing*4.+t+part);
    p=vec3(87.*s,12.+wing*(31.+21.*bend)+v*(2.+21.*wing),-27.*wing+17.*h);
    cell=uv*vec2(96.,18.);
  } else {
    // A folded throat between areas. Contract, split, fly through,
    // then let the surface pass behind the camera without a hard cut.
    float f=cos(a*(12.-stage));
    float r=mix(17.,5.2,open)+v*(10.+5.*f)+42.*pow(open,8.);
    a+=dir*(v*.33+open*.83)+.06*sin(t);
    p=vec3(r*cos(a),r*sin(a),v*22.+h*5.*f);
    cut=smoothstep(-1.,-.74,f);
    cell=uv*vec2(96.,22.);
  }
  vec4 eye=modelViewMatrix*vec4(p,1.);
  depth=-eye.z;
  visibility=power*smoothstep(2.,13.,depth)*(1.-smoothstep(134.,278.,depth));
  vec3 base=mix(tone,vec3(.72,.41,.99),.25+.19*sin(a*3.));
  if(form>=5.)base=mix(tone,vec3(1.,.75,.36),.35);
  if(form==7.)base=mix(tone,vec3(.72,.95,1.),v*.94);
  ink=base+swatches[int(key)]*reply*(.37+1.4*exp(-abs(sound.x-v)*5.));
  gl_Position=projectionMatrix*eye;
}`;
const fragment =
  signal +
  `
uniform float form,part;
varying vec3 ink;
varying vec2 cell;
varying float visibility,depth,cut;
float filament(float p){
  float w=max(.0001,fwidth(p));
  return (1.-smoothstep(.09*w,.83*w,abs(fract(p+.5)-.5)))*(1.-smoothstep(.33,1.5,w));
}
void main(){
  float lat=filament(cell.y);
  float rib=filament(cell.x);
  float spine=filament(cell.x*.25);
  float accent=filament(cell.y*.25);
  float pitch=.5+.5*cos(cell.x*.53+cell.y*.21+clock);
  float ray=pow(.5+.5*cos(cell.x*.19635+meter*1.57*motion),10.);
  float edge=filament(cell.y/(form==1.?12.:form==4.?42.:form==6.?18.:form==2.?12.:form==7.?22.:24.));
  float spar=lat*.45+rib*.28+spine*.5+accent*.33+edge*1.4;
  if(form==4.)spar=lat*.73+spine*.15+edge;
  float lit=(.23+pitch*.31+ray*.58+kick*.19);
  vec3 color=ink*(.065+spar*lit)+vec3(.65,.91,1.)*(rib*lat*.36+spine*accent*.49);
  float alpha=visibility*cut;
  if(form==4.)alpha*=.69;
  gl_FragColor=vec4(color,alpha*min(1.,.43+spar*.83));
}`;

export class Landmarks extends T.Group {
  private fine = new T.PlaneGeometry(1, 1, 192, 40);
  private light = new T.PlaneGeometry(1, 1, 96, 20);
  readonly sheets: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>[] = [];
  constructor(uniforms: Record<string, T.IUniform>) {
    super();
    for (let i = 0; i < 4; i++) {
      const mesh = new T.Mesh(
        this.fine,
        new T.ShaderMaterial({
          uniforms: {
            ...uniforms,
            form: { value: 0 },
            part: { value: i },
            open: { value: 0 },
            stage: { value: 1 },
            power: { value: 1 },
          },
          vertexShader: vertex,
          fragmentShader: fragment,
          transparent: true,
          side: T.DoubleSide,
          depthWrite: false,
          forceSinglePass: true,
        }),
      );
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.sheets.push(mesh);
      this.add(mesh);
    }
  }
  update(
    g: Runner,
    anchors: Anchors,
    level: number,
    motion: boolean,
    flash: boolean,
    charge: number,
    rush: number,
    wake: number,
  ) {
    const sky = g.sky,
      form = scenes.indexOf(sky.scene),
      base = sky.tick / BAR;
    const t = g.railTick / BAR - base;
    const stops = sites[form];
    const entry = clamp(t * 1.55);
    for (const [i, m] of this.sheets.entries()) {
      m.visible = false;
      const u = m.material.uniforms;
      m.geometry = level ? this.fine : this.light;
      m.rotation.set(0, 0, 0);
      m.scale.setScalar(1);
      u.form.value = form;
      u.power.value = sky.intensity * (flash ? 1 : 0.62) * (0.25 + 0.75 * entry) * (1 - 0.86 * rush);
      if (i === 3) {
        // At the crossing the throat is already outside the frustum. Never
        // run its closing animation in reverse over the destination.
        if (!motion || wake > 0 || charge <= 0.15 || (!g.gate?.ready && !g.preview && !g.victory))
          continue;
        m.visible = true;
        u.form.value = 7;
        u.stage.value = form;
        u.open.value = rush;
        u.power.value = clamp((charge - 0.15) * 1.65) * (flash ? 0.93 : 0.44);
        g.space.at({ x: 0, y: 0.08 }, 38 - 21 * rush, m.position);
        m.quaternion.copy(g.space.rotation);
      } else if (form === 5 && !i && !g.victory) {
        m.visible = true;
        u.stage.value = g.phase?.phase ?? 1;
        m.position.copy(g.space.center);
        m.position.z -= 46;
        m.position.y += 1;
      } else if (i < stops.length) {
        const p = anchors.at(g, base + stops[i]);
        m.position.set(p.x, p.y, p.z);
        if (form === 4 && !i) {
          m.position.x -= 70;
          m.position.y += 28;
        }
        if (form === 4 && i === 1) {
          m.position.x += 35;
          m.position.y -= 13;
        }
        if (form === 2) m.rotation.z = i * 2.1;
        if (form === 0) u.power.value *= clamp((t + 0.25) / 2);
        if (form === 6) m.rotation.z = i ? 0.23 : -0.19;
        const d = g.space.center.z - p.z;
        m.visible = d < 291 && d > -(form === 4 ? 120 : form === 2 ? 80 : 28);
      }
    }
  }
}
