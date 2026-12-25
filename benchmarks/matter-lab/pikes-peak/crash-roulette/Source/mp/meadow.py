"""World-oriented folded grass, with identical geometry in both root caches."""


def apply(w):
    def change(old, new):
        nonlocal w
        if w.count(old) != 1:
            raise ValueError("Unexpected meadow shader near " + old[:72])
        w = w.replace(old, new)

    # Only the draw records carry the LOD envelope. Never write a view
    # dependent value into the nursery. Preserve every bit of the height.
    change('fn emitBlade(record:vec4u,boundary:bool,index:u32){',
           '''// A stationary seed selects a prefix of each plot. Ramp in the last
// member as distance changes. Soil Y is in [1024,5120) m before root
// burial. In [512,8192) its upper seven float bits are always 0x22.
// Use those bits in the draw stream only. No extra attribute or lookup.
fn emitBlade(record:vec4u,boundary:bool,index:u32,remaining:f32){''')
    change('if(j<arrayLength(&blades)){blades[j]=record;}',
           '''if(j<arrayLength(&blades)){
  let radius=sqrt(smoothstep(0.,.26,remaining));
  let y=(record.y&0x01ffffffu)|(u32(radius*127.+.5)<<25u);
  blades[j]=vec4u(record.x,y,record.zw);
 }''')
    change('boundary),boundary,first+i);',
           'boundary),boundary,first+i,site.density*a.population-a.u-f32(i));')
    change('emitBlade(meadowRoots[old+1u+i],holes,first+i);',
           'emitBlade(meadowRoots[old+1u+i],holes,first+i,density*a.population-a.u-f32(i));')
    change('emitBlade(rec,boundary,first+i);',
           'emitBlade(rec,boundary,first+i,site.density*a.population-a.u-f32(i));')
    change('''// Exactly one root/instance, three curved spans and a tapered tip. Density
// is reduced by retaining a prefix of each world sequence at longer ranges.''',
           '''// A root and shoulder each have two margins and a raised central
// rib. The last vertex is the tip. A folded cross section keeps a
// silhouette edge-on without turning the leaves to face the camera.''')
    change(''' let base=bitcast<vec3f>(blade.xyz);
 let traits=unpack4x8unorm(blade.w);
 let s=f32(v/2u)/3.;let h=s*(1.32-.32*s);
 let seed=traits.z;let arch=traits.w;let dry=traits.y;let plant=traits.x;''',
           ''' let base=bitcast<vec3f>(vec3u(blade.x,0x44000000u|(blade.y&0x01ffffffu),blade.z));
 let radius=f32(blade.y>>25u)*(1./127.);
 let traits=unpack4x8unorm(blade.w);
 let s=min(1.,f32(v/3u)*.56);let h=s*(1.32-.32*s);
 let seed=traits.z;let arch=traits.w;let dry=traits.y;let plant=traits.x*radius;''')
    change('var mid=base+vec3f(curve.x,y,curve.y);',
           '''var stem=vec3f(curve.x,y,curve.y);
 var side=vec2f(-dir.y,dir.x);''')
    start=w.index('  let flat=base+reach*vec3f(laid.x*h,rise,laid.y*h);')
    end=w.index(' // Derive the local tilt',start)
    w=w[:start]+'''  stem=mix(stem,reach*vec3f(laid.x*h,rise,laid.y*h),foldWeight);
  let across=vec2f(-laid.y,laid.x);
  side=normalize(mix(side,select(-across,across,dot(across,side)>=0.),foldWeight));
 }
 let distanceM=length(base-C.eye.xyz);
 let span=select(f32(v%3u)-1.,0.,v==6u);
 let habit=1.+(.29*habitat+.12*(seed-.5))*(1.-smoothstep(7.,31.,distanceM));
 let width=(.0024+.0045*arch+.0021*seed+min(.051,.00036*max(distanceM-6.,0.)))*(1.-.79*s*s)*habit;
 let head=select(1.,select(.49,1.39,v>=3u),seedHead);
 let w=select(1.16*width*head*radius,0.,v==6u);
 let rib=(abs(span)-.5)*(.91+.35*arch+.18*s);
 let chord=side*span+dir*(rib*(1.-foldWeight));
 let local=stem+w*vec3f(chord.x,rib*.36*foldWeight,chord.y);
 let pos=base+local;
''' +w[end:]
    change('4.37*arch+6.74*seed+9.17*plant','4.37*arch+6.74*seed+9.17*traits.x')
    change('9.1*seed+6.9*arch+.31*plant','9.1*seed+6.9*arch+.31*traits.x')
    change('let fold=span*(.23+.34*wax)','let fold=span*(.61+.43*wax)')
    change('if(seedHead&&v>=4u)','if(seedHead&&v>=3u)')
    change('return GrassV(worldClip(pos),pos,tint,normal,vec4f(h*',
           'return GrassV(relativeClip((base-C.eye.xyz)+local),pos,tint,normal,vec4f(h*')
    return w


def tune(html):
    # Keep flower/woody indices untouched. One extra triangle per blade,
    # no extra vertex invocations, roots, buffers or passes.
    def change(old, new):
        nonlocal html
        if html.count(old) != 1:
            raise ValueError("Unexpected grass index stream near " + old[:72])
        html = html.replace(old, new)
    change('const grassIndex=new Uint16Array(12*15);',
           '''const grassIndex=new Uint16Array(12*15+18);
 // Folded blade, two margins and a central rib at each of two levels.
 grassIndex.set([0,3,1,1,3,4,1,4,2,2,4,5,3,6,4,4,6,5],180);''')
    change('const initArgs=new Uint32Array([15,0,0,0,0,180,',
           'const initArgs=new Uint32Array([18,0,180,0,0,180,')
    return html
