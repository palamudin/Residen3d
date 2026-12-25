"""Keep camera depth, the traced sun ray and indirect light on the same receiver."""
def apply(w):
    def change(a,b):
        nonlocal w
        assert w.count(a)==1,a
        w=w.replace(a,b)

    first=w.index('fn linearDepth(')
    end=w.index('// AllWeatherJS',first)
    w=w[:first]+'''fn linearDepth(d:f32)->f32{
 return viewNear()*viewScale()/max(.000001,viewScale()-d);
}
// Kilometre world coordinates lose enough bits to break a millimetre
// contact test if clip.z and clip.w have separate rounded translations.
// Project an eye-relative offset and use the same w for both components.
fn relativeClip(offset:vec3f)->vec4f{
 var v=C.vp*vec4f(offset,0.);
 v.z=(v.w-viewNear())*viewScale();
 return v;
}
fn worldClip(point:vec3f)->vec4f{
 return relativeClip(point-C.eye.xyz);
}
'''+w[end:]
    change('''  var clip=C.vp*vec4f((C.body.xyz-C.eye.xyz)+local,0.);
  if(C.extra.z==9.){clip.z=(clip.w-viewNear())*viewScale();}
  else{clip.z-=.085*6900./(6900.-.085);}''','''  let clip=relativeClip((C.body.xyz-C.eye.xyz)+local);''')
    change(''' output.clip=C.vp*vec4f(proxy,0.);
 output.clip.z-=viewNear()*viewScale();''',''' output.clip=relativeClip(proxy);''')
    # Perspective depth is affine in raster coordinates on a triangle.
    # Compute this before divergent loops or distance/quality switches.
    change(' let center=linearDepth(dep);',''' let center=linearDepth(dep);
 let pixelDepth=vec2f(dpdxFine(dep),dpdyFine(dep));
 let cone=2.*C.aim.w*center*px.y;
 // Do not extend a silhouette's large depth jump into the background.
 let slopeLimit=min(.018*center,6.*cone);
 let slope=pixelDepth*(center*center/(viewNear()*viewScale()));
 let receiver=select(slope,vec2f(0.),abs(slope)>vec2f(slopeLimit));''')
    change('''  let z=linearDepth(textureLoad(depth,vec2i(loc/px),0));
  let delta=center-z;''','''  let tap=vec2i(loc/px);
  let z=linearDepth(textureLoad(depth,tap,0));
  // A tilted plane is not a contact. Subtract only its nearer slope.
  let rise=dot(receiver,vec2f(tap)+.5-v.clip.xy);
  let delta=center-z+min(0.,rise)*(z/center);''')
    change('''   let dz=rayZ-zView(sampleUV);''','''   let xy=sampleUV/px;
   let tap=vec2i(xy);
   let probe=linearDepth(textureLoad(depth,tap,0));
   // Test at the depth texel centre. A nearest tap on a tilted surface
   // can lie several millimetres closer than the projected ray itself.
   let shift=dot(receiver,vec2f(tap)+.5-xy);
   let dz=rayZ-probe+shift*(rayZ*probe/(center*center));''')
    change(''' var uv=v.uv;
 if(deep){
  let size=vec2f(textureDimensions(depth));
  uv=(floor(uv*size)+.5)/size;
 }''',''' // Both resolutions gather from discrete depth. Integer index math
 // avoids a 1-texel wobble at even ratios and odd window sizes.
 let size=vec2f(textureDimensions(depth));
 let dst=vec2f(textureDimensions(indirectMap));
 let uv=(floor(v.clip.xy*size/dst)+.5)/size;''')
    change('diffuseGather(v.uv,view,z)','diffuseGather(uv,view,z)')
    change('''  let other=zView(tap);
  let delta=view*(other-z)+vec3f(du*other*(2.*C.aim.w),0.);''','''  let ij=vec2i(tap*size);
  let other=linearDepth(textureLoad(depth,ij,0));
  let actual=(vec2f(ij)+.5-uv*size)/size.y;
  let delta=view*(other-z)+vec3f(actual*other*(2.*C.aim.w),0.);''')
    change('textureLoad(hdr,vec2i(tap*size),0).rgb','textureLoad(hdr,ij,0).rgb')
    change(''' let uv=(floor(v.uv*size)+.5)/size;''',''' let uv=(floor(v.clip.xy*size/ceil(size*.5))+.5)/size;''')
    return w
