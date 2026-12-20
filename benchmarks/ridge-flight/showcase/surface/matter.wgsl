// Rocky Coast. The two rock recipes replace both strata textures and the
// synthetic stone tiles. The four remaining Ridge maps keep their own mips.
@group(1) @binding(0) var sward: texture_2d<f32>;
@group(1) @binding(1) var silt: texture_2d<f32>;
@group(1) @binding(2) var scrub: texture_2d<f32>;
@group(1) @binding(3) var swardRelief: texture_2d<f32>;
@group(1) @binding(4) var directCloud: texture_2d<f32>;
@group(1) @binding(5) var geologyColour: texture_2d<f32>;
@group(1) @binding(6) var geologyData: texture_2d<f32>;
@group(1) @binding(7) var sandColour: texture_2d<f32>;
@group(1) @binding(8) var sandDetail: texture_2d<f32>;

struct Layer { pigment:vec3f, normal:vec2f, rough:f32, ao:f32 }
fn mineral(role:u32,uv:vec2f,span:f32)->Layer {
  // Mip 7 is the average of a single recipe. Mip 8 would mix all four.
  let level=clamp(log2(max(1.,span*128.)),0.,select(5.,7.,role<2u));
  let inset=.5*exp2(ceil(level))/128.;
  let tile=vec2f(f32(role%2u),f32(role/2u));
  let st=(tile+clamp(fract(uv),vec2f(inset),vec2f(1.-inset)))*.5;
  let c=textureSampleLevel(geologyColour,linearRepeat,st,level).rgb;
  let a=textureSampleLevel(geologyData,linearRepeat,st,level);
  return Layer(c,(a.xy-.5)*2.,a.z,a.w);
}

// SAND_FUNCTIONS
// Grass, horizontal scrub and soil use this exact world-space mask. Their
// UV scales differ, but the scale is applied after the blend lookup.
fn coverBlend(p:vec2f)->f32 {
  return smoothstep(.16,.82,field(p*.00231).g);
}
fn coverTex(tex:texture_2d<f32>,p:vec2f,dx:vec2f,dy:vec2f,s:f32,weight:f32)->vec3f {
  let rot=mat2x2f(vec2f(.809,.588),vec2f(-.588,.809));
  let a=textureSampleGrad(tex,linearRepeat,(p+vec2f(.174,.692))*s,dx*s,dy*s).rgb;
  let b=textureSampleGrad(tex,linearRepeat,(rot*p+vec2f(.123,.786))*s*.61,rot*dx*s*.61,rot*dy*s*.61).rgb;
  return mix(a,b,weight);
}

@fragment fn pixel(s:RegionVertex)->ContactColor {
  let p=s.p;
  let n=normalize(s.n);
  let opticsDistance=distance(p,frame.eye);
  let groundMacro=field(p.xz*.00063);
  let grain=field(p.xz*.0063);
  let slope=smoothstep(.74,.965,n.y+.10*(groundMacro.b-.5));
  let cover=slope*(1.-.64*s.t.z);
  let woods=smoothstep(.16,.5,s.e.x);
  let green=smoothstep(.11,.72,s.t.x+s.e.x);
  let coast=s.t.y*(.78+.22*groundMacro.r);
  let land=smoothstep(-.4,2.3,p.y);
  let sediment=max(s.features.x,.47*s.features.z);
  let road=smoothstep(.15,.72,s.features.y);
  let water=smoothstep(.012,.15,s.features.w);
  let dry=1.-water;
  let nearTone=1.-smoothstep(180.,650.,opticsDistance);
  let dx=dpdx(p);
  let dy=dpdy(p);
  let span=max(length(dx.xz),length(dy.xz));
  // Use two different oblique cuts. A cliff parallel to one projection
  // still receives detail from the other. Derive both footprints in metres.
  let tiltA=p.xz+p.y*vec2f(.193,.382);
  let tiltB=p.xz+p.y*vec2f(-.431,.159);
  let spanA=max(length(dpdx(tiltA)),length(dpdy(tiltA)));
  let spanB=max(length(dpdx(tiltB)),length(dpdy(tiltB)));

  // The mirrored camera is below mean sea level. Reject the bed before
  // material evaluation so it cannot cover the reflected sky.
  if frame.eye.y<0. && p.y<0. { discard; }

  // Walk the colour mix backwards. No epsilon: MSAA pixel centres may
  // extrapolate outside a covered triangle. Normals, AO and roughness
  // have different paths below, so these masks govern only cover pigment.
  let beach=clamp(s.t.y,0.,1.)*smoothstep(.69,.93,n.y)*smoothstep(-4.,-.56,p.y)*
    (1.-smoothstep(6.,18.,p.y))*dry*(1.-road)*(1.-clamp(sediment,0.,1.));
  var sand=Sand(vec3f(0.),vec2f(0.),.76,.96,0.);
  if !adaptiveLayers || beach!=0. {sand=shoreSand(p,dx.xz,dy.xz,span,adaptiveLayers);}
  let baseVisible=water!=1. && road!=1. && sediment!=1. && beach!=1.;
  let seeCover=baseVisible && land!=0. && coast!=1. && cover!=0.;
  let useGrass=!adaptiveLayers || (seeCover && green!=0. && woods!=1.);
  let useForest=!adaptiveLayers || (seeCover && green!=0. && woods!=0.);
  let useSoil=!adaptiveLayers || (baseVisible && (land!=1. || coast!=0. || (cover!=0. && green!=1.)));
  let useRelief=!adaptiveLayers || (water!=1. && cover!=0. && opticsDistance<280. && beach!=1.);
  var blendXZ=0.;
  if useGrass || useForest || useSoil { blendXZ=coverBlend(p.xz); }
  var grass=vec3f(0.);
  var forest=vec3f(0.);
  var soil=vec3f(0.);
  if useGrass {
    grass=coverTex(sward,p.xz,dx.xz,dy.xz,1.03,blendXZ)*mix(vec3f(.87,.94,.76),vec3f(1.17,1.09,.89),s.e.y);
  }
  if useForest {
    let wp=pow(abs(n)+.0001,vec3f(4.));
    let w=wp/dot(wp,vec3f(1.));
    forest=(coverTex(scrub,p.zy,dx.zy,dy.zy,.094,coverBlend(p.zy))*w.x+
      coverTex(scrub,p.xz,dx.xz,dy.xz,.094,blendXZ)*w.y+
      coverTex(scrub,p.xy,dx.xy,dy.xy,.094,coverBlend(p.xy))*w.z)*vec3f(.67,.88,.67);
  }
  if useSoil {
    soil=coverTex(silt,p.xz,dx.xz,dy.xz,.82,blendXZ)*mix(vec3f(.69,.55,.43),vec3f(.99,.91,.75),groundMacro.r);
  }
  var stone=Layer(vec3f(0.),vec2f(0.),.88,1.);
  if !adaptiveLayers || (cover!=1. && beach!=1.) {
    // Weathering follows two existing world fields at independent scales.
    let bed=.52*groundMacro.g+.31*grain.g+.17*grain.b;
    let t=.12+.44*smoothstep(.26,.74,bed);
    let a=mineral(0u,tiltA*.277,spanA*.277);
    let b=mineral(1u,tiltB*.353,spanB*.353);
    // Keep the large bedding visible when individual grains fall below
    // a pixel. Airborne, a footprint can cover many entire crystal faces.
    let pigment=mix(a.pigment,b.pigment,t);
    let weathered=mix(vec3f(.42,.445,.45),pigment,.62)*(.80+.26*groundMacro.r+.22*grain.b);
    stone=Layer(weathered,
      mix(a.normal,b.normal,t),mix(a.rough,b.rough,t),mix(a.ao,b.ao,t));
  }
  var bank=Layer(vec3f(0.),vec2f(0.),.72,1.);
  var asphalt=Layer(vec3f(0.),vec2f(0.),.91,1.);
  // Water consumes roughness even at full coverage. Bank roughness is
  // never used, while both the rock and asphalt samples can affect gloss.
  if !adaptiveLayers || (water!=1. && sediment!=0.) {bank=mineral(2u,p.xz*.95,span*.95);}
  if !adaptiveLayers || road!=0. {asphalt=mineral(3u,p.xz*.83,span*.83);}
  let groundCover=mix(soil,mix(grass,forest,woods),green);
  let shore=mix(mix(stone.pigment,groundCover,cover),soil,coast);
  let exposed=mix(vec3f(.56,.54,.43)*soil,shore,land);
  let albedo=mix(mix(exposed,bank.pigment,sediment),asphalt.pigment,road);
  let rough=mix(mix(stone.rough,.88,cover),asphalt.rough,road);
  let cavity=mix(mix(mix(stone.ao,1.,cover),bank.ao,sediment),sand.cavity,beach);
  let emboss=mix(mix(stone.normal*(1.-cover),bank.normal,sediment),asphalt.normal,road)*nearTone*dry;
  var bump=vec2f(0.);
  if useRelief {
    let turf=textureSampleGrad(swardRelief,linearRepeat,p.xz*1.03,dx.xz*1.03,dy.xz*1.03).rg-.5;
    bump=turf*cover*(1.-smoothstep(50.,280.,opticsDistance));
  }
  // Shared water, sky, radiosity, direct shadows and contact output follow.
