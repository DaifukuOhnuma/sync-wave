import * as T from "three";
import type { still } from "./crossing";

// A low-cost, two-radius diffusion pass restricted to the scenery. Fine
// aiming marks, enemy fire and HUD text never enter the downsample chain.
export class Glow {
  buffer = new T.WebGLRenderTarget(1, 1, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  plane = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        frame: { value: this.buffer.texture },
        amount: { value: 0 },
        zoom: { value: 0 },
        lite: { value: 0 },
        split: { value: 0 },
        wake: { value: 0 },
        arrival: { value: new T.Color() },
        heat: { value: 0 },
        rest: { value: 0 },
        radius: { value: 0 },
      },
      vertexShader: `
    varying vec2 tex;
    void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
    varying vec2 tex;
    uniform sampler2D frame;
    uniform vec3 arrival;
    uniform float amount,radius,zoom,split,wake,heat,lite,rest;
    void main(){
      // The iris is just above centre. Retain a clear bore through the lens.
      vec2 p=tex-vec2(.5,.54);
      float r=length(p*vec2(1.77778,1.));
      float edge=smoothstep(.025,.54,r);
      float force=zoom*edge;
      // Unfold the destination's colour from the aperture. The annulus
      // crosses the top and bottom in a beat, then clears the corners.
      float front=r-1.62*sqrt(max(0.,1.-wake));
      float ring=exp(-abs(front)*23.)*wake;
      vec3 rim=arrival*ring*(.4+.6*edge)*heat;
      float k=force*(.075+.13*r*r-.031*ring);
      vec2 ray=p*(1.-k)+vec2(-p.y*.5625,p.x*1.77778)*force*(.055+.054*ring);
      vec2 q=tex+(ray-p)+p*ring*zoom*.095;
      vec3 c=textureLod(frame,q,0.).rgb;
      // Low renders only the final approach through this pass. A four-tap
      // zoom replaces bloom and uses the same vanishing point and controls.
      if(lite>.5){
        vec3 stretch=textureLod(frame,q-ray*force*.07,.7).rgb;
        stretch+=textureLod(frame,q-ray*force*.16,1.3).rgb;
        stretch+=textureLod(frame,q-ray*force*.29,1.8).rgb;
        stretch+=textureLod(frame,q-ray*force*.46,2.3).rgb;
        vec3 z=mix(c,stretch*.25,force*.76);
        gl_FragColor=vec4((z+(1.-z)*(heat*(.105*stretch+.27*exp(-r*7.))+.45*rim))*(1.-rest),1.);
        return;
      }
      vec3 soft=textureLod(frame,q,radius).rgb;
      vec3 haze=textureLod(frame,q,radius+2.3).rgb;
      if(zoom>.015) {
        // Stratified samples along the ray turn point lights into continuous
        // streaks. Mips reduce banding as the separation between taps grows.
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        vec3 sum=vec3(0.);
        float width=force*.65;
        for(int i=0;i<10;i++) {
          float t=(float(i)+jitter)*.1;
          vec2 s=q-ray*(width*t*t);
          float mip=min(radius+.43,force*t*5.);
          sum+=textureLod(frame,s,mip).rgb*(1.42-.84*t);
        }
        vec3 stretch=sum*.10;
        c=mix(c,stretch,force*.92)+stretch*force*.59;
        if(split>0.){
          vec2 delta=ray*force*.064;
          c.r=mix(c.r,textureLod(frame,q+delta,.65).r,force*.50);
          c.b=mix(c.b,textureLod(frame,q-delta,.65).b,force*.50);
        }
      }
      vec3 light=max(vec3(0.),soft-.115)*.78+max(vec3(0.),haze-.082)*.95;
      vec3 result=c+amount*(1.-c)*light;
      float focus=exp(-r*7.);
      result+=(1.-result)*(heat*(vec3(.53,.93,1.)*.46*focus+.27*haze)+.72*rim);
      gl_FragColor=vec4(result*(1.-.64*dot(p,p))*(1.-rest),1.);
    }`,
    }),
  );
  draw(
    gl: T.WebGLRenderer,
    world: T.Scene,
    camera: T.PerspectiveCamera,
    quality: number,
    options: { level: number; motion: boolean; flash: boolean; rgb: boolean; trails: boolean },
    cue: typeof still,
    tone: T.Color,
  ) {
    const samples = [0, 2, 4][quality];
    if (this.buffer.samples !== samples) {
      this.buffer.dispose();
      this.buffer.samples = samples;
    }
    const { width, height } = gl.domElement;
    // Under sustained pressure, scale only the environment pass once more.
    const scale = quality === 0 ? 0.82 : 1;
    this.buffer.setSize(Math.round(width * scale), Math.round(height * scale));
    this.plane.material.uniforms.radius.value = Math.max(1.65, Math.log2(height * 0.009));
    const u = this.plane.material.uniforms;
    u.lite.value = Number(options.level === 0);
    const pressure =
      cue.pressure * (options.level ? 1 : Math.min(1, Math.max(0, (cue.charge - 0.65) * 4)));
    u.heat.value = pressure * (options.flash ? 1 : 0.16);
    u.rest.value = options.flash ? 0.56 * cue.rest : 0;
    u.zoom.value = options.motion && options.trails ? pressure : 0;
    u.wake.value = options.motion ? cue.wake : 0;
    u.arrival.value.copy(tone);
    u.split.value = Number(options.rgb);
    u.amount.value = (options.flash ? 0.96 : 0.55) + u.heat.value * 0.88;
    gl.setRenderTarget(this.buffer);
    gl.clear();
    gl.render(world, camera);
    gl.setRenderTarget(null);
    gl.clear();
    gl.render(this.plane, this.camera);
  }
  dispose() {
    this.buffer.dispose();
    this.plane.material.dispose();
    this.plane.geometry.dispose();
  }
}
