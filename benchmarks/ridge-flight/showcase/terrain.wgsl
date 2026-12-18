// Shared by the JS/C render schedulers. Author Ridge ground colour/relief
// textures, new world-scale material transitions. No global Ridge probe lookup.
@group(1) @binding(0) var sward: texture_2d<f32>;
@group(1) @binding(1) var strata: texture_2d<f32>;
@group(1) @binding(2) var silt: texture_2d<f32>;
@group(1) @binding(3) var scrub: texture_2d<f32>;
@group(1) @binding(4) var swardRelief: texture_2d<f32>;
@group(1) @binding(5) var strataRelief: texture_2d<f32>;
@group(1) @binding(6) var directCloud: texture_2d<f32>;

struct RegionVertex {
  @builtin(position) position: vec4f,
  @location(0) p: vec3f,
  @location(1) n: vec3f,
  @location(2) t: vec3f,
  @location(3) e: vec3f,
}
@vertex fn vertex(@location(0) p: vec3f, @location(1) n: vec3f,
    @location(2) t: vec3f, @location(3) e: vec3f) -> RegionVertex {
  return RegionVertex(frame.clip*vec4f(p,1.0),p,n,t,e);
}
fn surfaceTex(tex: texture_2d<f32>, p:vec2f, s:f32)->vec3f {
  let a=textureSample(tex,linearRepeat,(p+vec2f(.174,.692))*s).rgb;
  let q=mat2x2f(vec2f(.809,.588),vec2f(-.588,.809))*p;
  let b=textureSample(tex,linearRepeat,(q+vec2f(.123,.786))*s*.61).rgb;
  let weight=field(p*.00231).g;
  return mix(a,b,smoothstep(.16,.82,weight));
}
fn triTex(tex:texture_2d<f32>, p:vec3f, n:vec3f, s:f32) -> vec3f {
  let wp=pow(abs(n)+.0001,vec3f(4.));
  let w=wp/dot(wp,vec3f(1.));
  return surfaceTex(tex,p.zy,s)*w.x+surfaceTex(tex,p.xz,s)*w.y+surfaceTex(tex,p.xy,s)*w.z;
}
fn surfaceLinear(c:vec3f)->vec3f {
  return select(pow((max(vec3f(0.),c)+.055)/1.055,vec3f(2.4)),c/12.92,c<=vec3f(.04045));
}
@fragment fn pixel(s:RegionVertex)->ContactColor {
  let p=s.p;
  let n=normalize(s.n);
  let opticsDistance=distance(p,frame.eye);
  let groundMacro=field(p.xz*.00063);
  let grain=field(p.xz*.0063);
  let grass=surfaceTex(sward,p.xz,1.03)*mix(vec3f(.87,.94,.76),vec3f(1.17,1.09,.89),s.e.y);
  let forest=triTex(scrub,p,n,.094)*vec3f(.67,.88,.67);
  let soil=surfaceTex(silt,p.xz,.82)*mix(vec3f(.69,.55,.43),vec3f(.99,.91,.75),groundMacro.r);
  let rock=triTex(strata,p,n,.093)*vec3f(1.05,1.0,.94);
  let groundCover=mix(soil,mix(grass,forest,smoothstep(.16,.5,s.e.x)),smoothstep(.11,.72,s.t.x+s.e.x));
  let slope=smoothstep(.74,.965,n.y+.10*(groundMacro.b-.5));
  let inland=mix(rock,groundCover,slope*(1.-.64*s.t.z));
  let shallows=vec3f(.56,.54,.43)*soil;
  let shore=mix(inland,soil,s.t.y*(.78+.22*groundMacro.r));
  let albedo=mix(shore,shallows,1.-smoothstep(-.4,2.3,p.y));
  let turfN=textureSample(swardRelief,linearRepeat,p.xz*1.03).rg-.5;
  let rockN=textureSample(strataRelief,linearRepeat,p.xz*.17).rg-.5;
  let bump=(1.-smoothstep(50.,280.,opticsDistance))*mix(rockN,turfN,slope);
  let surface=normalize(n+vec3f(bump.x,0.,bump.y)*.4);
  let sun=normalize(vec3f(.49010709,.45404007,-.74407168));
  let domainUV=clamp((p.xz+10000.)/20000.,vec2f(.00196),vec2f(.99804));
  let direct=textureSampleLevel(directCloud,linearRepeat,domainUV,0.).x;
  let local=worldLight(p);
  let sky=vec3f(.43,.51,.63)*(.63+.37*n.y)*local.sky;
  let light=sky+local.bounce+
    vec3f(1.18,1.073,.895)*max(0.,dot(sun,surface))*direct*sampledSun(p,surface,local.direct);
  let base=surfaceLinear(albedo)*(.90+.16*grain.r);
  return contactColor(base*light,base*sky);
}
