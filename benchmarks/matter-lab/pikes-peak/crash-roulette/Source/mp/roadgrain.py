"""Anchor the fine road material on both ribbons and filter its pixel footprint."""


def apply(w: str) -> str:
    def patch(old, new):
        nonlocal w
        if w.count(old) != 1:
            raise ValueError("Unexpected road shader near " + old[:65])
        w = w.replace(old, new)

    patch("""// Interpolate station relative to an integer metre. At 20 km the absolute
// f32 coordinate loses millimetres, enough to break up the tread grooves.
fn roadOrigin()->f32{return floor(C.extra.x)*C.up.w;}""", """// Interpolate near the lens in both road meshes. At 20 km one f32
// station step is 1.95 mm, larger than a sealed aggregate texel.
fn roadOrigin()->f32{return floor(C.extra.x/128.+.5)*128.;}
// Translate each rotated sample by the phase of its absolute road
// station. Reduce one 128 m stride before multiplying by the block
// number so that the parallax taps never have to add tiny offsets to
// kilometre coordinates. The triangle keys stay in the global chart.
fn roadPhase(rate:vec2f)->vec2f{
 return fract(fract(rate*128.)*(roadOrigin()/128.));
}
fn grainFrame(r:vec4f,rate:vec2f)->vec4f{
 let step=mat2x2f(r.xy,vec2f(-r.y,r.x))*rate;
 return vec4f(r.xy,r.zw+roadPhase(step));
}
fn grainChart(cell:Seamless,rate:vec2f)->Seamless{
 return Seamless(grainFrame(cell.a,rate),grainFrame(cell.b,rate),grainFrame(cell.c,rate),cell.gain);
}""")
    patch(""" if(i.a.w==1.&&C.up.w>.5){
  v.a.y-=roadOrigin();
  v.a.z=spine[u32(round(i.a.y+24.))].x.y;
 }""", """ if(i.a.w==1.){
  v.a.y-=roadOrigin();
  if(C.up.w>.5){v.a.z=spine[u32(round(i.a.y+24.))].x.y;}
 }""")
    patch("""  let projected=max(length(pu),length(pv));
  // A low lens covers a long, narrow strip of road per pixel. Resolve
  // across that strip at the actual render resolution, then integrate
  // along it at the point where the eye ray meets the mineral surface.
  let major=select(pv,pu,dot(pu,pu)>dot(pv,pv));
  let minor=max(.00001,abs(pu.x*pv.y-pu.y*pv.x)/max(.00001,projected));""",
          """  // Principal axes of J*transpose(J) in road metres. An oblique
  // camera can have equal screen derivative lengths yet an elongated
  // footprint. Symmetric taps make the eigenvector sign immaterial.
  let diag=pu*pu+pv*pv;
  let pair=vec2f(diag.x-diag.y,2.*(pu.x*pu.y+pv.x*pv.y));
  let gap=length(pair);
  let projected=sqrt(.5*(diag.x+diag.y+gap));
  let minor=max(.00001,abs(pu.x*pv.y-pu.y*pv.x)/max(.00001,projected));
  let axis2=vec2f(abs(pair.x)+gap,pair.y);
  let major=select(axis2.yx,axis2,pair.x>=0.)*(projected*inverseSqrt(max(1.e-28,dot(axis2,axis2))));
  // Single-tap layers need their own full footprint. Only the central
  // three-tap aggregate can afford a narrower sample along the long axis.
  let oneTap=log2(max(.001,1024.*.8*projected));
  let blendTaps=select(0.,smoothstep(1.08,2.5,projected/minor)*(1.-smoothstep(18.,26.,dist)),minerals);""")
    patch("""  let blocks=mosaic(uv*.782+vec2f(.64,.73));""",
          """  let chart=mosaic(uv*.782+vec2f(.64,.73));
  let localRoad=v.a.xy;""")
    patch("""  let pebble=textureSampleLevel(material,sm,fract(uv*vec2f(.133,.109)+irregular*.046),1,max(0.,lod-2.7)).a;
  let salt=mixStone(sm,uv*.649,blocks,1,max(0.,lod-.4)).r;""",
          """  let pebbleUv=localRoad*vec2f(.133,.109)+roadPhase(vec2f(0.,.109))+irregular*.046;
  let pebble=textureSampleLevel(material,sm,fract(pebbleUv),1,max(oneTap+log2(.133),lod-2.7)).a;
  let salt=mixStone(sm,localRoad*.649,grainChart(chart,vec2f(0.,.649)),1,max(oneTap+log2(.649),lod-.4)).r;""")
    patch("""  if(minerals){
   // Cap anisotropy near the horizon. Keep a little of the original
   // minification to keep parallax stable under subpixel camera motion.
   let pixels=scale*1024.*max(minor*.63,projected*.165);
   let footprintLod=clamp(log2(max(1.,pixels)),0.,9.5);
   lod=mix(lod,footprintLod,.82*(1.-smoothstep(22.,75.,dist)));
  }""",
          """  let blocks=grainChart(chart,vec2f(0.,scale));
  let widthM=max(minor,mix(projected,projected/3.,blendTaps));
  let footprintLod=log2(max(1.,scale*1024.*.8*widthM));
  if(minerals){lod=mix(lod,footprintLod,.82*(1.-smoothstep(22.,75.,dist)));}
  lod=min(10.,max(lod,footprintLod));""")
    patch("var at=uv*scale+", "var at=localRoad*scale+")
    patch("let weight=smoothstep(1.08,3.,projected/minor)*(1.-smoothstep(18.,26.,dist));",
          "let weight=blendTaps;")
    patch("""  let mixUv=vec2f(uv.x*.51+uv.y*.27,uv.y*.51-uv.x*.27);
  let rock=mixStone(sm,mixUv*.484+irregular*.217,mosaic(uv*.296),1,max(0.,lod-1.6));
  let chips=textureSampleLevel(material,sm,fract(mixUv*3.36+irregular*.52),0,lod+.9);""",
          """  let alongMix=vec2f(.27,.51);
  let mixUv=vec2f(.51,-.27)*localRoad.x+alongMix*localRoad.y;
  let rockChart=grainChart(mosaic(uv*.296),alongMix*.484);
  let rock=mixStone(sm,mixUv*.484+irregular*.217,rockChart,1,max(oneTap+log2(.2793),lod-1.6));
  let chipUv=mixUv*3.36+roadPhase(alongMix*3.36)+irregular*.52;
  let chips=textureSampleLevel(material,sm,fract(chipUv),0,max(oneTap+log2(1.939),lod+.9));""")
    return w
