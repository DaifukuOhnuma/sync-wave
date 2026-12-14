// Environment shaders output display-referred colours like the procedural sky.
// Pulse age comes from the Interactive bus's scheduled lead, never a wall timer.
export const signal = `
uniform float charge,rush,flow;
uniform float bar,meter;
uniform vec3 touch;
uniform float clock,kick,expression,strength,fade,travel,motion,resonance,biome;
uniform vec4 voices[8];
uniform vec3 swatches[8],tone;
vec3 note(int index, float depth) {
  vec4 n=voices[index];
  float front=depth-(11.+90.*n.x);
  float reach=exp(-abs(front)*.052);
  return swatches[index]*n.y*(1.-.5*n.x)*mix(.43,reach,motion);
}
vec3 dye(float key) {
  vec3 foil=biome==5.?vec3(1.,.17,.27):biome==6.?vec3(1.,.57,.23):vec3(.49,.27,1.);
  vec3 shade=mix(tone,foil,min(1.,key*1.25));
  return mix(shade,vec3(.93,1.,1.),smoothstep(.78,1.,key)*.78);
}
float mist(float depth){return 1.-smoothstep(fade*.19,fade,depth);}
`;

export const panelVertex =
  signal +
  `
attribute vec4 surface;
varying vec3 world,facet,light,ink;
varying vec4 info;
varying vec2 uv0,metres;
varying float depth;
void main() {
  vec3 scale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  vec4 p=instanceMatrix*vec4(position,1.);
  vec4 voice=voices[int(surface.y)];
  float w=abs(cameraPosition.z-p.z-(11.+90.*voice.x));
  float excitation=voice.y*exp(-w*.09)*motion;
  // Move each entire component on its own tangent. The tips on the wall
  // answer the centre notes and the outer keys answer the far columns.
  p.xyz+=normalize(instanceMatrix[1].xyz)*excitation*1.3;
  vec4 eye=viewMatrix*p;
  depth=-eye.z;
  world=p.xyz;
  facet=normalize(mat3(instanceMatrix)*normal);
  uv0=uv;
  metres=uv*vec2(abs(normal.x)>.5?scale.z:scale.x,abs(normal.y)>.5?scale.z:scale.y);
  info=surface;
  ink=dye(surface.z);
  light=note(int(surface.y),depth);
  gl_Position=projectionMatrix*eye;
}
`;
export const panelSurface =
  signal +
  `
varying vec3 world,facet,light,ink;
varying vec4 info;
varying vec2 uv0,metres;
varying float depth;
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
void main(){
  vec2 edge=min(uv0,1.-uv0);
  vec2 pixels=edge/max(fwidth(uv0),vec2(.00001));
  float rim=1.-smoothstep(.1,1.1,min(pixels.x,pixels.y));
  float slope=dot(facet,normalize(vec3(-.45,.72,.17)))*.5+.5;
  float fres=pow(1.-abs(dot(facet,normalize(cameraPosition-world))),3.);
  float clarity=mist(depth);
  float front=1.-smoothstep(.24,.9,abs(facet.z));
  float sheen=pow(.5+.5*cos(world.y*.31+world.z*.082+clock*.35),8.);
  float k=floor(info.x+.5);
  vec3 c=vec3(.009,.017,.057);
  vec3 wire=ink*(.95+.17*kick+.18*expression)+light*1.4;
  if(k==2.){
    c=wire*(.92+.07*slope+resonance*.15)+vec3(.065);
  }else{
    c+=ink*(.017+.068*slope+.09*fres+.15*sheen*front);
    c+=light*(.22+.4*rim);
    c+=wire*rim*(k==1.?.72:.34);
    // An electrical etch across large faces reveals the topology as the gate fills.
    vec2 g=metres*.39;
    vec2 w=max(vec2(.0001),fwidth(g));
    vec2 bars=1.-smoothstep(.08*w,w,abs(fract(g+.5)-.5));
    float mesh=max(bars.x,bars.y)*(1.-smoothstep(.23,.65,max(w.x,w.y)));
    c+=mesh*wire*(.09+charge*.48);
    vec2 pixel=abs(fwidth(metres));
    float lod=1.-smoothstep(.19,.72,max(pixel.x,pixel.y));
    if(k==3.) {
      vec2 st=metres*vec2(1.9,1.33);
      vec2 cell=floor(st);
      float rand=hash(cell+floor(info.yz*45.));
      vec2 cut=abs(fract(st)-.5);
      float hit=(1.-smoothstep(.28,.41,cut.x))*(1.-smoothstep(.08,.26,cut.y));
      float intensity=smoothstep(.53,.84,rand+.12*expression);
      c+=hit*intensity*lod*mix(wire,vec3(.71,.81,1.),step(.95,rand))*.72;
      c+=wire*.58*step(.977,fract(metres.y*.143))*lod;
    } else {
      float etch=step(.937,fract(metres.y*.52))*step(.38,fract(metres.x*.15));
      float dash=step(.87,fract(metres.y*1.63))*step(uv0.x,.24);
      float seam=exp(-edge.x*20.)*.14+exp(-edge.y*26.)*.07;
      c+=wire*(seam+lod*(.13*etch+.43*dash))*(.4+.6*slope);
    }
  }
  vec3 fog=vec3(.018,.028,.087)+tone*.13;
  c=mix(fog,c,clarity);
  c*=mix(.23,1.,info.w)*strength;
  gl_FragColor=vec4(c,1.);
}`;
export const riverVertex =
  signal +
  `
varying vec3 pos;
varying float depth,rise;
void main(){
  vec4 p=modelMatrix*vec4(position.x,0.,position.y,1.);
  float x=p.x-cameraPosition.x;
  float z=p.z;
  float edge=smoothstep(9.,56.,abs(x));
  float tide=sin(.19*x+.079*z+clock*.34)+sin(.23*z-.13*x-clock*.43)*.53;
  rise=edge*(tide*4.8+5.4)*(biome==6.?1.95:biome==4.?.32:1.);
  float range=cameraPosition.z-p.z;
  float intro=biome==0.?smoothstep(1.5,10.,bar*4.+range*.064):1.;
  rise*=intro;
  float phase=meter*1.5707963*motion;
  float crest=cos(.48*x+z*.086+phase)*.82+sin(x*.85-.14*z-phase*2.)*.38;
  float bed=(biome==0.?1.45:biome==4.?.78:.4)*intro;
  rise+=bed*crest*(.8+.66*kick)*smoothstep(4.,21.,range);
  float held=exp(-.048*abs(range-27.)-.27*abs(x-touch.x*17.));
  rise+=motion*held*touch.z*1.75;
  // Launch one packet from the actual played side. Delayed notes cannot
  // lift the grid early. Each ridge propagates out along world depth.
  for(int j=0;j<8;j++){
    vec4 v=voices[j];
    float t=max(0.,v.x);
    float dx=x-v.z*(14.+t*14.);
    float dz=range-(9.+42.*t);
    float radius=length(vec2(dx,dz*.7));
    rise+=motion*2.8*v.y*(1.-.5*t)*exp(-radius*.128)*cos(radius*.43);
  }
  p.y+=rise;
  pos=p.xyz;
  vec4 view=viewMatrix*p;
  depth=-view.z;
  gl_Position=projectionMatrix*view;
}`;
export const riverSurface =
  signal +
  `
varying vec3 pos;
varying float depth,rise;
float grid(float x) {
  float w=max(.0001,fwidth(x));
  float d=abs(fract(x+.5)-.5);
  return (1.-smoothstep(.12*w,.9*w,d))*(1.-smoothstep(.32,1.1,w));
}
void main(){
  float x=pos.x,z=-pos.z;
  float fi=mist(depth);
  float pulse=exp(-mod(z-clock*11.73,44.)*.35);
  float ridge=grid(x*.19)+grid(z*.1818);
  float code=grid(z*1.47)*step(.67,fract(x*.42));
  float keys=clamp(floor(x*.4+4.),0.,7.);
  float dx=abs(x-(keys-3.5)*2.5);
  float track=1.-smoothstep(.017,.045+fwidth(x),dx);
  float glint=exp(-dx*3.);
  float stud=(1.-smoothstep(.0,.17,abs(fract(z*.38+keys*.12)-.5)));
  float rail=abs(abs(x)-10.8);
  float line=1.-smoothstep(.038,.12+fwidth(x),rail);
  float reflected=pow(.5+.5*sin(x*3.5+sin(z*6.)*.22),9.);
  vec3 playing=note(int(keys),depth);
  float spread=.36+.64*exp(-dx*2.);
  vec3 vein=dye(keys/8.);
  vec3 c=vec3(.008,.016,.055);
  c+=tone*(.016+.047*reflected+.25*ridge+.09*code*ridge+.032*rise);
  c+=vein*((.41+.24*stud+.23*pulse)*track+glint*.072)*(.85+.35*expression);
  c+=playing*(.84*spread+.95*track+.45*glint);
  c+=tone*(.81*line+.31*exp(-rail*1.7))*(1.+kick*.48+resonance*.35);
  c+=vein*grid(z*.04545)*(.12+.22*step(.5,fract(x*.83)));
  c+=tone*exp(-abs(depth-27.)*.156)*.11*(kick+expression);
  if(biome==0. || biome==4. || biome==6.){
    float traces=grid(z*.239);
    float envelope=smoothstep(0.,1.,rise*.5+.52);
    float rolling=pow(.5+.5*cos(z*.21+meter*1.570796*motion),6.);
    float keyboard=exp(-abs(x-cameraPosition.x-touch.x*17.)*.26)*touch.z;
    vec3 ink=mix(tone,vec3(.94,.44,.87),envelope*.63);
    if(biome==6.)ink=mix(tone,vec3(1.,.43,.23),envelope);
    float lead=biome==0.?1.-smoothstep(1.5,6.,bar):0.;
    c=mix(c,vec3(.011,.018,.061)+playing*.45,lead*.92);
    c+=traces*(ink*(.65+.6*envelope+.52*rolling+keyboard)+playing*2.4)*
      (.57+lead*1.14+.41*kick);
    c+=ink*keyboard*.35*exp(-abs(depth-27.)*.067);
  }
  if(biome==4.)c*=.55;
  if(biome==6.)c+=tone*exp(-abs(x)*.19)*(.12+.64*reflected);
  c=mix(tone*.14+vec3(.014,.024,.06),c,fi);
  gl_FragColor=vec4(c*strength,1.);
}`;

// Each family of particles lives on a different stave. The brighter stream
// starts at the played enemy's centre and falls into its pitched rail.
export const dustVertex =
  signal +
  `
uniform float lane,particles,tail;
varying vec3 pigment;
void main(){
  int index=gl_VertexID%8;
  float key=float(index);
  vec4 v=voices[index];
  vec3 seed=position;
  float angle=key*.785398;
  float side=key<4.?-1.:1.;
  float z=mod(seed.z*179.-travel-clock*5.,179.);
  float direction=z*.044+key*.79+clock*.34;
  float warp=sin(.071*z+seed.y*.54+clock*.92);
  float field=14.+seed.y*17.+5.*sin(z*.065+angle+clock*.23);
  vec2 p;
  if(biome==2. || biome==3. || biome==5.) {
    float spin=direction+seed.x*.34;
    p=vec2(cos(spin),sin(spin))*field;
  }else if(biome==4. || biome==6.) {
    float a=key*.024+.27+clock*.054;
    mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));
    p=rot*vec2((seed.x-.5)*140.,(key-3.5)*1.3+sin(z*.078+clock*.46)*8.+2.*seed.y);
  }else{
    p=vec2(side*(9.+seed.y*8.+7.*seed.x+sin(z*.084+angle)*2.),warp*4.+seed.x*13.-5.);
  }
  vec3 player=cameraPosition+vec3(p,-z);
  vec4 eye=viewMatrix*vec4(player,1.);
  float fade0=smoothstep(4.,20.,z)*mist(z);
  float activeNote=gl_VertexID%3==0 && v.y>0. && tail>.5 ? 1.:0.;
  float radius=(.93+2.85*pow(seed.x,5.))*(1.+kick*.36);
  vec3 tint=dye(key*.099);
  pigment=(tint*(.62+expression*.24)+note(index,z)*1.05)*fade0*particles;
  if(activeNote>0.){
    float time=clamp(v.x-seed.z*.43,0.,2.);
    float t=smoothstep(0.,.63,time);
    z=17.+time*62.;
    vec2 captured=v.zw*vec2(1.77778,1.)*lane*17.;
    vec2 wire=vec2((key-3.5)*2.5,-7.6+sin(z*.135+clock*3.15)*1.3);
    if(biome>1. && biome<6.)wire=vec2(cos(angle),sin(angle))*(16.+sin(direction)*4.);
    vec2 arc=vec2(side*7.,5.+seed.x)*sin(t*3.14159);
    eye=vec4(mix(captured,wire,t)+arc+(seed.xy-.5)*(.2+time*2.),-z,1.);
    radius=1.9+seed.y*2.;
    pigment=swatches[index]*v.y*(1.-.5*v.x)*smoothstep(0.,.04,time);
  }
  gl_PointSize=clamp(radius*42./max(z,8.),1.1,6.);
  gl_Position=projectionMatrix*eye;
}
`;
export const dustSurface = `
varying vec3 pigment;
void main(){
 vec2 p=gl_PointCoord-.5;
 gl_FragColor=vec4(pigment*max(0.,1.-4.*dot(p,p)),1.);
}
`;
