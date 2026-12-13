import * as T from "three";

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
        radius: { value: 0 },
      },
      vertexShader: `
    varying vec2 tex;
    void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
    varying vec2 tex;
    uniform sampler2D frame;
    uniform float amount,radius;
    void main(){
      vec3 c=textureLod(frame,tex,0.).rgb;
      vec3 soft=textureLod(frame,tex,radius).rgb;
      vec3 haze=textureLod(frame,tex,radius+2.3).rgb;
      vec3 light=max(vec3(0.),soft-.115)*.78+max(vec3(0.),haze-.082)*.95;
      vec2 p=tex-.5;
      float mask=1.-.64*dot(p,p);
      vec3 result=c+amount*(1.-c)*light;
      gl_FragColor=vec4(result*mask,1.);
    }`,
    }),
  );
  draw(
    gl: T.WebGLRenderer,
    world: T.Scene,
    camera: T.PerspectiveCamera,
    quality: number,
    flash: boolean,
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
    this.plane.material.uniforms.amount.value = flash ? 0.96 : 0.55;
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
