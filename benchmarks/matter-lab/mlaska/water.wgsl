// Anchors are encoded on the boat and float vertices only. The long waves
// carry the hull. A much shorter waterline lets a float follow local chop.
@vertex fn mooring(@location(0) p:vec3f,@location(1)n:vec3f,@location(2)c:vec3f,@location(3)d:vec3f)->V{
 if(abs(d.x-4.)<.01){
   let pos=p+breezeAt(p)*smoothstep(.22,7.5,p.y-d.y);
   return V(project(pos),pos,n,c,d,vec4f(p,n.y));
 }
 if(abs(d.x-3.2)<.01){
  let e=sin(2.4*C.eye.w+.3*d.z)+.32*sin(3.6*C.eye.w+p.z);
  let w=p+vec3f(.087*e,-.028*abs(e),.054*e)*sq(d.y);
  return V(project(w),w,n,c,d,vec4f(p,n.y));
 }
 if(abs(d.x-3.3)<.01){
  let time=C.eye.w;
  let phase=.269*time+.073*d.z;
  let fin=sin(14.1*time+19.6*d.y+d.z)*sq(.16-d.y)*.24;
  let axis=safeN(vec3f(2.04*cos(phase),0.,-.78*sin(phase)));
  let arm=(axis-vec3f(1.,0.,0.))*d.y;
  let w=p+arm+vec3f(2.04*sin(phase),.136*sin(1.19*time+d.z),.78*cos(phase)+fin+.26*sin(.84*time+d.z));
  return V(project(w),w,vec3f(n.x*axis.x-n.z*axis.z,n.y,n.z*axis.x+n.x*axis.z),c,d,vec4f(p,n.y));
 }
 if(d.z==0.){return V(project(p),p,n,c,d,vec4f(p,n.y));}
 let a=band(d.yz,600.,0);
 let b=band(d.yz,85.,1);
 let marker=abs(d.x-2.1)<.01;
 let h=a.x*.34+b.x*.59+select(.0,.36*band(d.yz,12.,2).x,marker);
 let slope=clamp(.28*a.yz+.117*b.yz,vec2f(-.049),vec2f(.049));
 let arm=p.xz-d.yz;
 let w=p+vec3f(-p.y*slope.x,h+dot(arm,slope),-p.y*slope.y);
 let normal=safeN(n+vec3f(-n.y*slope.x,dot(n.xz,slope),-n.y*slope.y));
 return V(project(w),w,normal,c,d,vec4f(p,n.y));
}
@vertex fn sea(@location(0) a:vec4f)->W{
 let arrival=baySwell(a.xz,-a.y);
 let p=vec3f(a.x,arrival,a.z)+detailedSea(a.xz,-a.y);
 return W(project(p),p,vec4f(p.y-a.y,0.,0.,0.),vec2f(0.),0.,vec3f(0.),p.z,a.xz,arrival);
}
struct ShorePair {a:vec4f,b:vec4f}
struct Strike {u:f32,y:f32,speed:f32,work:f32,width:f32,lateral:f32}
@group(0) @binding(35) var<storage,read> shoreMesh:array<ShorePair>;
@group(0) @binding(36) var<storage,read> strikes:array<Strike>;
fn surfaceStock(s:f32)->vec2f{
 let code=u32(s+.5);
 return vec2f(f32(code&255u),f32(code>>8u))/255.;
}
// Signed distance on the displaced surface. The high-energy edge stays
// coherent while the region behind it opens into streaks and then film.
fn atContact(lane:u32,u:f32)->vec4f{
 // Use only strikes that reach this vertex. A distant toe appearing or
 // dying must not move the rest of the wave. Overlaps share one centre.
 var moment=0.;
 var weight=0.;
 var value=vec2f(0.);
 var lift=0.;
 let toe=strikes[4u*(lane%40u)];
 for(var j=0u;j<4u;j++){
   let site=strikes[4u*(lane%40u)+j];
   if(site.work<.001){continue;}
   let behind=site.u-u;
   let head=1.-smoothstep(.002,select(.039+.29*site.width,.034,j==0u),-behind);
   let distance=behind/site.width;
   // A compression travelling just behind a fast toe is part of its
   // roller. Keep the transported gas, but do not lift a second wall.
   // A detached or opposing bore still makes an independent strike.
   let gap=toe.u-site.u;
   let joined=smoothstep(.014,.125,gap)*(1.-smoothstep(.36,.74,gap));
   let sameRush=toe.work*joined*smoothstep(.42,1.55,toe.speed)
                *(1.-smoothstep(.45,1.35,abs(site.speed-toe.speed)));
   let power=site.work*head*(1.-smoothstep(.12,1.,distance));
   lift=max(lift,power*(1.-.91*sameRush));
   moment+=behind*power*power;
   weight+=power*power;
   value=max(value,vec2f(power,power*(1.-smoothstep(.06,.76,distance))));
 }
 return vec4f(value,u+moment/max(.0001,weight),lift);
}
// The same knots belong to both adjoining tiles. U follows the material
// profile through the trough, crest, underside and receiving film.
@group(0) @binding(37) var<storage,read> knots:array<u32>;
fn limited(a:vec2f,b:vec2f)->vec2f{
 return .5*(sign(a)+sign(b))*min(abs(a+b)*.5,1.5*min(abs(a),abs(b)));
}
fn curve2(a:vec2f,b:vec2f,c:vec2f,d:vec2f,t:f32)->vec2f{
 let slope=c-b;
 let left=limited(b-a,slope);
 let right=limited(slope,d-c);
 return mix(b,c,t)+t*(1.-t)*mix(left-slope,slope-right,t);
}
fn shoreRow(lane:u32,cell:u32,t:f32)->ShorePair{
 let k=513u*lane+cell;
 let l=shoreMesh[k];
 if(t==0.){return ShorePair(l.a,vec4f(l.b.x,surfaceStock(l.b.y).x,l.b.zw));}
 let r=shoreMesh[k+1u];
 let prev=shoreMesh[513u*lane+max(1u,cell)-1u].a.yz;
 let next=shoreMesh[513u*lane+min(512u,cell+2u)].a.yz;
 let p=curve2(prev,l.a.yz,r.a.yz,next,t);
 let a=mix(l.a,r.a,t);
 let b=mix(l.b,r.b,t);
 return ShorePair(vec4f(a.x,p,a.w),vec4f(b.x,mix(surfaceStock(l.b.y).x,surfaceStock(r.b.y).x,t),b.zw));
}
fn rowLace(lane:u32,cell:u32,t:f32)->f32{
 let k=513u*lane+cell;
 return mix(surfaceStock(shoreMesh[k].b.y).y,surfaceStock(shoreMesh[k+1u].b.y).y,t);
}
@vertex fn breaker(@builtin(vertex_index) id:u32,@builtin(instance_index) panel:u32)->W{
 // One 16 × 8 panel, with neighbour pitch at the two outer edges.
 // Snapping removes unmatched fine edge vertices on a coarser neighbour.
 let tile=knots[2052u+panel];
 let col=id%17u;
 let u=knots[2u+(tile&127u)*16u+col];
 let stepY=(tile>>18u)&7u;
 let row=((tile>>7u)&2047u)+(id/17u)*stepY;
 let edgeY=select(select(stepY,(tile>>21u)&7u,col==0u),tile>>24u,col==16u);
 let v=((row+edgeY/2u)/edgeY)*edgeY;
 let cell=min(511u,u/4u);
 let t=f32(u-4u*cell)*.25;
 // The end row shares the rest profile and wet stocks of the first.
 let lane=(v/24u+33u)%40u;
 let f=f32(v%24u)/24.;
 let l=shoreRow(lane,cell,t);
 let r=shoreRow(lane+1u,cell,t);
 var a=mix(l.a,r.a,f);
 let b=mix(l.b,r.b,f);
 if(f>0.&&f<1.&&max(a.w,b.w)>.04){
   let prev=shoreRow(max(1u,lane)-1u,cell,t).a.yz;
   let next=shoreRow(min(40u,lane+2u),cell,t).a.yz;
   let rounded=curve2(prev,l.a.yz,r.a.yz,next,f);
   let yz=mix(a.yz,rounded,smoothstep(.04,.23,max(a.w,b.w)));
   a=vec4f(a.x,yz,a.w);
 }
 let touch=mix(atContact(lane,l.a.z),atContact(lane+1u,r.a.z),f);
 let x=f32(v)*.025-16.2;
 let q=vec2f(x,a.z-.008*sq(x));
 let k=(1.-smoothstep(12.25,16.2,abs(x)))*smoothstep(-4.8,-3.84,a.z);
 var d=vec3f(0.);
 var arrival=0.;
 if(k<1.){
  let depth=max(0.,b.x-a.y);
  d=swell(q,depth)*(1.-k);
  // Near the sides the worker is already weighted by the side taper.
  // Crossfade only in the direction of travel, without applying it twice.
  arrival=baySwell(q,depth)*(1.-smoothstep(-4.8,-3.84,a.z));
 }
 let arc=a.x-.008*sq(x);
 let breeze=band(q,12.,2);
 let chop=band(vec2f(x,arc),2.1,3);
 let lip=k*smoothstep(.026,.165,b.x)*(.22+.78*sat(a.w+b.w));
 let shear=clamp(.264*breeze.y+.077*chop.z,-.052,.052)*lip;
 let lift=clamp(.57*breeze.x+.85*chop.x,-.019,.019)*lip;
 let foam=vec2f(b.y,mix(rowLace(lane,cell,t),rowLace(lane+1u,cell,t),f))*k;
 // A rolled face can outrun the planar toe. Its transported impact
 // signal is co-located on the displaced knots. Geometry uses only the
 // shared lift, while bubbles retain the full union of wet contacts.
 let contact=max(touch.xy,vec2f(.86,.52)*b.w)*k*smoothstep(.0019,.0055,b.x);
 // The pinned edge and the fluid behind it share this surface. Deflect
 // around exposed packing, including on the way back down the beach.
 let stream=smoothstep(.05,1.25,abs(b.z))*smoothstep(.0019,.014,b.x);
 let bank=k*stream*(1.-smoothstep(.028,.115,b.x));
 var grit=0.;var divert=vec2f(0.);
 if(bank>.001){
   let radius=.019;
   let front=gravelHeight(q+vec2f(.0,sign(b.z)*radius));
   let left=gravelHeight(q-vec2f(radius,0.));
   let right=gravelHeight(q+vec2f(radius,0.));
   grit=smoothstep(.004,.048,front+.21*(left+right)-.33*b.x);
   divert=vec2f(clamp((left-right)*.31,-.007,.007),-.012*grit*sign(b.z))*bank;
 }
 // The x coordinate alone cannot identify a branch inside a curl.
 // Pin turbulent lift to the part of the face reached by the strike.
 let fold=touch.w*k*smoothstep(.0019,.024,b.x)*smoothstep(.0,.16,b.w);
 var clump=.5;
 if(fold>.001){
   let local=vec2f(q.x,arc-.73*touch.z);
   clump=.68*mlNoise(local*vec2f(3.6,4.3))+.32*mlNoise(local*vec2f(13.3,9.8));
 }
 let kick=fold*clamp(.14*chop.y+.04*breeze.z+.064*(clump-.5),-.029,.029);
 // Fraction of incident velocity head converted to a turbulent roller.
 // The roughness is linked to the strength and phase of this contact.
 let head=min(.066,.034*b.z*b.z);
 let cap=fold*(.005+head*(.095+1.18*clump*clump+.16*contact.y)+.005*clamp(chop.z*6.,-1.,1.))+.012*bank*grit;
 // The lifted tongue sees the short chop along its own surface.
 // Keep relief continuous through contact, then let it vanish as
 // the last millimetres of wash drain away.
 var ripple=vec2f(0.);
 if(lip>.001){
   let local=vec2f(x,arc-.64*contact.x*(touch.z-a.z));
   let heave=mlNoise(local*vec2f(5.9,3.1)+.075*b.z)-.5;
   let choplet=mlNoise(local*vec2f(14.6,8.1)-heave*.34)-.5;
   ripple=lip*vec2f(.027*heave+.014*choplet,.043*heave-.011*choplet);
 }
 let p=vec3f(q.x+divert.x,a.y*k+arrival+lift+cap+ripple.x,q.y+divert.y+shear+kick+ripple.y)+d;
 return W(project(p),p,vec4f(max(.0,b.x-a.y+p.y),a.w*k,foam.x,b.w*k),vec2f(k,b.z),foam.y,vec3f(contact,touch.z),arc,vec2f(p.x,arc),arrival);
}
// Only the direct depth buffer ends at the viewport. The mirrored camera
// sees past all four sides, so valid shore colours survive up to the edge.
fn probeConfidence(q:vec2f)->f32{return 1.-smoothstep(.442,.499,max(abs(q.x-.5),abs(q.y-.5)));}
fn mirrorCoord(q:vec2f)->vec2f{
 let size=vec2f(textureDimensions(reflection));
 let interior=C.opt.xy*.5;
 let pixel=(q-.5)*interior;
 // Start compressing extreme displacements halfway through the guard.
 // The derivative is one at the join. Approach the last texel centre
 // smoothly so a steep breaker cannot smear one column across the water.
 let reserve=(size-interior)*.25;
 let knee=size*.5-.5-reserve;
 let excess=pixel-clamp(pixel,-knee,knee);
 let safe=pixel-excess*abs(excess)/(reserve+abs(excess));
 return .5+safe/size;
}
// Only completed sky, sun and probe images use temporal blending. No
// previous scene colour or motion history is mixed into a moving boat.
@fragment fn cacheBlend(in:SkyV)->@location(0) vec4f{
 return textureLoad(reflection,vec2i(in.clip.xy),0);
}
@fragment fn mirrorReduce(in:SkyV)->@location(0) vec4f{
 // Views restrict input to one mip. Normalized centres also handle odd sizes.
 let extent=max(vec2u(1u),textureDimensions(reflection)/2u);
 return textureSampleLevel(reflection,clampSam,in.clip.xy/vec2f(extent),0.);
}
// A three-tap anisotropic footprint across the unresolved slope lobe.
// Only the coverage of a hull determines how much of the sky it blocks.
fn planar(q:vec2f,sky:vec3f,rough:f32,foot:f32,dist:f32)->vec3f{
 let uv=mirrorCoord(q);
 let size=vec2f(textureDimensions(reflection));
 let radius=clamp(rough*(4.2+2.5*smoothstep(5.,36.,dist))+.32*smoothstep(.01,.24,foot),0.,1.65);
 let width=radius*clamp(size.y/640.,.55,1.85);
 let lod=clamp(log2(1.+.68*width),0.,1.85);
 let delta=vec2f(.18,.95)*width/size;
 let a=textureSampleLevel(reflection,clampSam,uv,lod);
 let b=textureSampleLevel(reflection,clampSam,uv-delta,lod);
 let c=textureSampleLevel(reflection,clampSam,uv+delta,lod);
 let colour=.5*a+.25*(b+c);
 return colour.rgb+(1.-sat(colour.a))*sky;
}
fn rayUV(p:vec3f)->vec2f{
 let clip=C.vp*vec4f(p,1.);
 return select(vec2f(-1.),.5+vec2f(.5,-.5)*clip.xy/max(.001,clip.w),clip.w>.01);
}
// Pikes Peak's depth crossing, adapted to Mlaska's radial range buffer.
// Never interpolate the range of a hull with the 5000 m sky sentinel.
fn reflectedScreen(p:vec3f,r:vec3f,dist:f32,rough:f32,mirrorUV:vec2f)->vec4f{
 let count=select(3,10,C.opts.x>.5);
 var lo=0.;
 for(var k=1;k<=count;k++){
   let u=f32(k)/f32(count);
   let t=34.*u*u;
   let hit=p+r*t;
   let uv=rayUV(hit);
   if(any(abs(uv-.5)>=vec2f(.499))){break;}
   let z=textureLoad(bed,vec2i(uv*C.opt.xy),0).a;
   let depth=distance(hit,C.eye.xyz);
   if(depth<z){lo=t;continue;}
   if(z<dist-.005){break;}
   var hi=t;
   for(var j=0;j<4;j++){
     let mid=.5*(hi+lo);
     let at=p+r*mid;
     let q=rayUV(at);
     let range=textureLoad(bed,vec2i(q*C.opt.xy),0).a;
     if(distance(at,C.eye.xyz)>=range){hi=mid;}else{lo=mid;}
   }
   let at=p+r*hi;
   let q=rayUV(at);
   let sampleHit=textureSampleLevel(bed,clampSam,q,0.);
   let error=abs(distance(at,C.eye.xyz)-sampleHit.a);
   let tolerance=.045+.021*hi;
   var certainty=probeConfidence(q)*(1.-smoothstep(tolerance*.19,tolerance,error))
     *smoothstep(.06,.62,hi)*(1.-smoothstep(23.,34.,hi))
     *smoothstep(-.005,.12,sampleHit.a-dist);
   // The reflected hit must fit the footprint of this wave facet in
   // the same mirror. Otherwise a cabin light can split into two images.
   if(C.eye.y>=0.){
     let reprojected=rayUV(vec3f(at.x,-at.y,at.z));
     let delta=length((reprojected-mirrorUV)*C.opt.xy*.5);
     let allowance=1.+rough*C.opt.y*.006;
     certainty*=1.-smoothstep(.45*allowance,2.2*allowance,delta);
   }
   if(certainty<=.001){return vec4f(0.);}
   // Keep fine lighting on the same surface. Suppress cross-hull taps and
   // background leakage in proportion to the discrepancy in metres.
   let radius=clamp(rough*hi*C.opt.y/(max(.1,sampleHit.a)*C.up.w)*.087,.45,2.8);
   var color=sampleHit.rgb;
   var weight=1.;
   for(var j=0;j<4;j++){
     let offset=array<vec2f,4>(vec2f(.87,.50),vec2f(-.87,-.50),vec2f(-.50,.87),vec2f(.50,-.87))[j];
     let neighbor=textureSampleLevel(bed,clampSam,q+offset*radius/C.opt.xy,0.);
     let dz=abs(neighbor.a-sampleHit.a);
     let w=.44*(1.-smoothstep(.36*tolerance,2.2*tolerance,dz));
     color+=w*neighbor.rgb;
     weight+=w;
   }
   return vec4f(color/weight,certainty);
 }
 return vec4f(0.);
}
fn throughWater(p:vec3f,r:vec3f,uv:vec2f,path:f32,dist:f32)->vec4f{
 let count=select(3,10,C.opts.x>.5);
 let back=textureSampleLevel(bed,clampSam,uv,0.);
 var last=-100.;var before=0.;
 var fallback=back.rgb;
 var confidence=0.;
 for(var k=1;k<=count;k++){
  let u=f32(k)/f32(count);
  let t=path*1.18*u;
  let hit=p+r*t;
  let proj=C.vp*vec4f(hit,1.);
  let q=vec2f(.5,-.5)*proj.xy/max(.00001,proj.w)+.5;
  if(proj.w<=.01||any(abs(q-.5)>vec2f(.499))){break;}
  let b=textureSampleLevel(bed,clampSam,q,0.);
  let gap=length(hit-C.eye.xyz)-b.a;
  if(b.a>dist-.005&&b.a<2700.){
    let conf=probeConfidence(q);
    if(gap<max(.16,.45*path)&&conf>confidence){
      fallback=mix(back.rgb,b.rgb,conf);confidence=conf;
    }
    if(gap>=-.01&&gap<max(.105,1.52*t/f32(k))&&last<0.){
      let dt=select(1.,clamp(-last/max(.001,gap-last),0.,1.),k>1);
      let len=mix(before,t,dt);
      let point=C.vp*vec4f(p+r*len,1.);
      let uvHit=point.xy/max(.0001,point.w)*vec2f(.5,-.5)+.5;
      let accurateHit=textureSampleLevel(bed,clampSam,uvHit,0.);
      let refined=select(b.rgb,accurateHit.rgb,abs(accurateHit.a-length(p+r*len-C.eye.xyz))<.09+.07*len);
      return vec4f(mix(back.rgb,refined,conf),mix(path,len,conf));
    }
  }
  last=gap;before=t;
 }
 return vec4f(fallback,-1.);
}
// The old FRT data now describes the slopes and pores of an *active*
// breaker only. Use one slope cross-section and vary hole coverage by compression.
// No sequence player or sliding flow map is involved in film transport.
@group(0) @binding(24) var frothBlock:texture_2d_array<f32>;
fn crestWhite(p:vec2f,compression:f32,foot:f32)->vec2f{
 let lod=log2(max(.03,foot*80.));
 let grain=textureSampleLevel(frothBlock,sm,p*.31,0,lod);
 let curl=textureSampleLevel(frothBlock,sm,p*.294+.122*grain.xy,7,lod);
 let edge=textureSampleLevel(frothBlock,sm,p*1.37+.09*curl.zw,0,lod+2.);
 let holes=.55*grain.x+.36*edge.r+.09*(1.-curl.x);
 let span=.059+.12*smoothstep(.002,.052,foot);
 let froth=smoothstep(-span,span,compression*.87-holes);
 let normal=safeN(vec3f(1.-2.*curl.z,1.,1.-2.*curl.w));
 let milk=(.55+.53*curl.y+.21*edge.w)*(.68+.34*sat(dot(normal,C.sun.xyz)));
 return vec2f(froth*sat(compression*2.),milk);
}
// An active rim and a porous wake share one coverage. Keep holes small
// where the front meets water or sand. Use a second power-cell scale only
// where a pixel can resolve millimetres. The mature film stays advected.
fn whiteFront(uv:vec2f,px:f32,eye:vec3f,hit:vec3f,gas:f32,wet:f32)->vec3f{
 let stock=smoothstep(.012,.29,wet+.56*gas);
 let drive=sat(hit.x)*stock;
 if(drive<.003){return vec3f(0.);}
 // Part of the cap travels with the strike. The rest shears across
 // the shingle instead of sliding as a single sheet with the crest.
 let chart=uv-vec2f(0.,.61*hit.z);
 let q=vec2f(chart.x+.27*chart.y,chart.y-.27*chart.x);
 let ripple=vec2f(mlNoise(q*12.7),mlNoise(q*17.3+41.))-.5;
 let flow=q+.036*ripple;
 let plume=.61*mlNoise(flow*4.3)+.39*mlNoise(flow*9.1+23.);
 let rough=mlNoise(flow*38.4)+.32*mlNoise(q*83.);
 let head=sat(hit.y);
 let holes=1.-smoothstep(.23,.92,head);
 let ridge=smoothstep(.19,.84,plume+.37*(rough-.65));
 let coherence=drive*(.78+.22*head);
 var cover=smoothstep(.04,.78,coherence+(.52+.62*holes)*(ridge-.54)+.34*(rough-.65));
 var shade=.59+.48*ridge+.29*rough+.14*ripple.x;
 var spark=0.;
 if(px<.019){
   // Open only scattered caps. Leave opaque clusters, clear windows and
   // intermediate froth instead of outlining every bubble in the field.
   let flecks=mlNearest(flow*61.);
   let blend=1.-smoothstep(.003,.019,px);
   let sparse=smoothstep(.14,.81,.69*(1.-ridge)+.45*flecks.seed);
   let radial=length(flecks.v);
   let size=.10+.39*flecks.seed;
   let hollow=1.-smoothstep(.03,size+.54*px*42.,radial);
   cover*=1.-blend*(.14+.63*holes)*hollow*sparse;
   let rim=1.-smoothstep(.014,.086+px*37.,abs(radial-size));
   shade+=blend*(sparse*(.16*rim-.165*hollow)+.12*(flecks.seed-.5));
   if(px<.0055){
     let cap=mlNearest((q+.002*ripple)*228.);
     let shell=mix(cap.edge,.135+.31*cap.seed-length(cap.v),.64);
     let edge=1.-smoothstep(.014,.087+px*52.,abs(shell));
     let n=safeN(vec3f(cap.v.x*1.32,1.,cap.v.y*1.32));
     let detail=1.-smoothstep(.00085,.0035,px);
     shade+=detail*(.12*edge-.22*cap.seed+.079*dot(n,C.sun.xyz));
     spark=detail*(.064*edge+.64*pow(sat(dot(reflect(-eye,n),C.sun.xyz)),76.));
   }
 }
 // Dense overlapping bubbles at the advancing edge should not go
 // transparent if one of the larger holes crosses the contact line.
 let dense=stock*smoothstep(.11,.75,hit.x)*(.36+.36*head+.14*ridge);
 return vec3f(max(dense,sat(cover)*smoothstep(.003,.34,drive)),shade,spark);
}
@fragment fn water(in:W)->@location(0) vec4f{
 let p=in.p;let t=C.eye.w;let q=p.xz;let screen=in.clip.xy/C.opt.xy;
 let v=C.eye.xyz-p;let dist=max(.0001,length(v));let eye=v/dist;
 let h=max(0.,in.wash.x);
 let face=safeN(cross(dpdx(p),dpdy(p)));
 // Physical pixel footprint includes vertical travel. The profile UV
 // uses the measured arc rather than dropping the vertical component.
 let foot=max(length(dpdx(p)),length(dpdy(p)));
 let matCoord=in.chart;
 let qx=dpdx(matCoord);let qy=dpdy(matCoord);
 let px=dpdx(p.xz);let py=dpdy(p.xz);
 let matPixel=max(length(dpdx(matCoord)),length(dpdy(matCoord)));
 // Isolate the added swell slope so the optical normal follows the
 // long face without counting FFT gradients twice.
 let sx=dpdx(in.setHeight);let sy=dpdy(in.setHeight);
 let geom=face*select(-1.,1.,dot(face,eye)>.0);
 if(h<.0019){discard;}
 let floorHit=textureLoad(bed,vec2i(in.clip.xy),0);
 if(dist>floorHit.w+.00016*dist){discard;}
 // Collapse frequencies below pixel scale into the unresolved specular lobe.
 let spectra=shoalSpectrum(matCoord,h,max(foot,matPixel),in.motion.x);
 let a=spectra.a;let b=spectra.b;let c=spectra.c;let d=spectra.d;let e=spectra.e;
 let local=in.motion.x;let flow=in.motion.y;
 let surge=sat((a.w+b.w+c.w*.65)*.98);
 // Suppress capillary slope variance in aerated water. Leave the long
 // surface intact. The density term also damps thin film during reversal.
 let frothLoad=local*sat(.68*in.wash.z+.34*in.film+.43*in.wash.y);
 let roughFlow=exp(-.82*frothLoad)*(.055+.945*smoothstep(.002,.154,h));
 let ripple=(.49+.07*surge)*c.yz+.52*d.yz+.61*e.yz;
 let raw=(a.yz+b.yz)*.835*(1.-local)+ripple*roughFlow;
 // The FFT gradient lives in rest coordinates. Solve (dX)^T n = (dq)^T grad H
 // for the physical slope. Reject grazing, collapsed or reversed mappings.
 let area=px.x*py.y-px.y*py.x;
 let baseArea=qx.x*qy.y-qx.y*qy.x;
 let valid=smoothstep(.14,.48,area*sign(baseArea)/max(1e-12,abs(baseArea)));
 let transported=(vec2f(py.y,-py.x)*dot(raw,qx)+vec2f(-px.y,px.x)*dot(raw,qy))
                   *sign(area)/max(1e-12,abs(area));
 let normalWave=mix(raw,transported,.81*valid*(1.-local));
 let showerHit=shower(matCoord,foot,t);
 let bore=rockBore(q,h,flow,t);
 let slope=bore.xy+normalWave*(1.+.41*local*sat(in.wash.y))-.245*showerHit.xy;
 let bump=vec3f(slope.x,.0,slope.y);
 let gradient=(vec2f(py.y,-py.x)*sx+vec2f(-px.y,px.x)*sy)*sign(area)/max(abs(area),1e-10);
 let arrivalNormal=safeN(vec3f(-gradient.x,1.,-gradient.y));
 let baseNormal=safeN(mix(arrivalNormal,geom,.115+.885*local));
 if(C.climate.w>.0&&eye.y<.0){
  let inward=safeN(vec3f(.0,-1.,.0)+bump);
  let exit=refract(-eye,inward,1.333);
  let ray=reflect(-eye,inward);
  let valid=dot(exit,exit)>.05;
  let air=environment(select(vec3f(0.,1.,0.),exit,valid));
  let bounce=reflectedScreen(p,ray,dist,spectra.rough,screen);
  let teal=vec3f(.021,.264,.287)*(C.fill.rgb+.38*C.beam.rgb);
  let back=mix(teal,bounce.xyz,sat(bounce.w)*.73);
  let interfaceF=select(1.,.0204+.9796*pow(1.-sat(dot(-inward,exit)),5.),valid);
  return vec4f(mix(air,back,interfaceF)+C.fill.rgb*in.wash.y*.46,dist);
 }
 let n0=safeN(baseNormal-bump+dot(bump,baseNormal)*baseNormal);
 let n=safeN(n0+eye*max(.0,.021-dot(n0,eye)));
 let cosine=sat(dot(n,eye));
 let fres=.0204+.9796*pow(1.-cosine,5.);
 let transmitted=refract(-eye,n,.750188);
 let reflectedDir=reflect(-eye,n);
 // A protruding pebble may be much nearer than the mean solver bed.
 // Shorten the refracted ray itself, avoiding a double image of the rock.
 let clearance=max(.0,floorHit.w-dist);
 let shallow=local*(1.-smoothstep(.019,.132,h));
 let thickness=max(.0001,h+bore.w);
 let column=mix(thickness,min(thickness,clearance*max(.19,abs(eye.y)+.10)),shallow);
 let path=column/max(.24,-transmitted.y);
 let l=lightAt(p);
 var through=vec4f(floorHit.rgb,path);
 if(path>.0008){through=throughWater(p,transmitted,screen,path,dist);}
 let optical=mix(path,through.a,select(.0,.73,through.a>.0));
 let grains=suspended(q+transmitted.xz*min(2.2,.54*optical)+.038*slope);
 let trans=exp(-optical*(vec3f(.94,.282,.22)+grains*vec3f(.46,.426,.61)));
 // A level surface already projects onto the reflected camera at screen.
 // Pitch by itself must not displace the reflected horizon.
 let offset=vec2f(dot(n.xz,C.right.xz),-dot(n.xz,C.fwd.xz))*.149;
 let mirrorUV=screen+offset*min(1.,.37+h)+vec2f(0,p.y*.64/max(1.,dist));
 let sky=environment(reflectedDir);
 let mirror=planar(mirrorUV,sky,spectra.rough,foot,dist);
 var reflected=mix(mirror,sky,.26*smoothstep(76.,194.,dist));
 if(C.opts.x>.5&&fres>.026){
   let strength=smoothstep(.026,.085,fres);
   let ssr=reflectedScreen(p,reflectedDir,dist,spectra.rough,mirrorUV);
   // Fade out the field before a trusted screen hit takes over. At zero
   // confidence the result is identical to the miss path.
   let field=(1.-smoothstep(38.,58.,dist))*smoothstep(-.06,.032,reflectedDir.y)
              *(1.-smoothstep(.0,.82,ssr.a))*strength;
   if(field>0.){
     reflected=mix(reflected,reflectedField(p,reflectedDir,reflected),field);
   }
   // Bound a one-frame HDR outlier relative to the current mirror.
   // This has no memory to drag highlights across the moving hull.
   let difference=length(ssr.rgb-reflected)/(.035+length(reflected));
   let agreement=1.-smoothstep(.55,2.4,difference);
   reflected=mix(reflected,ssr.rgb,.64*ssr.a*strength*agreement);
 }
 let clear=mix(vec3f(.009,.386,.451),vec3f(.002,.061,.149),smoothstep(1.9,9.5,h));
 let lagoon=mix(mix(clear,vec3f(.146,.352,.292),sat(.76*grains)),vec3f(.128,.24,.309),.53*max(C.climate.x,C.met.x));
 let ambient=diffuseGI(p,vec3f(0.,1.,0.));
 let lighting=C.fill.rgb*(.86+.48*ambient.w)+ambient.rgb*.46+C.beam.rgb*(l*.57+.093);
 let variance=spectra.rough;
 let gleam=min(vec3f(25.),ggx(n,eye,.104+.004*C.met.y+variance,vec3f(.0204)))*l*C.beam.rgb;
 let focusing=1.+clamp(.63*(c.w+b.w)+.22*d.w,-.18,.19)*l*smoothstep(.02,.38,h);
 // Shadowed slopes receive less direct radiance. Filter the low bands
 // independently so the loss of light wraps across the whole face.
 let faceSlope=a.yz+b.yz+.47*c.yz;
 let sunward=sat(.52-2.9*dot(faceSlope,C.sun.xz)+.72*(a.w+b.w));
 let openPath=(1.-local)*smoothstep(.62,2.8,h);
 let selfLight=1.+openPath*(mix(.56,1.16,sunward)-1.);
 let waterLight=lagoon*(1.-trans)*lighting;
 let refraction=(through.rgb*trans*focusing+waterLight)*selfLight;
 // Water 04 transport order: bubble scattering affects transmitted radiance
 // before the Fresnel split. STING gas and gas production remain distinct.
 let cap=surfaceCap(matCoord,h,local,max(foot,matPixel),surge,b.yz*.4+c.yz*.73);
 let subAir=in.wash.y+.76*cap.z;
 let wet=in.wash.z;let drained=in.film;
 let gas=subAir+bore.z*.77*sat(subAir*7.);
 let work=(in.wash.w+.57*bore.z)*sat(5.*(wet+in.wash.y));
 // Carrier centres use physical x,z. Keep the arc correction local to
 // overturns, never transfer a changing crest length to a draining sheet.
 let bend=local*smoothstep(.22,.87,1.-abs(geom.y));
 let filmUV=mix(q,matCoord,bend);
 let wrapX=24.*floor((q.x+12.)/24.);
 let chartShift=vec2f(wrapX,-.008*wrapX*(2.*q.x-wrapX));
 let old=raftSurface(q-chartShift,filmUV-chartShift,mix(foot,max(foot,matPixel),bend),wet,drained,eye);
 let fresh=whiteFront(matCoord,max(foot,matPixel),eye,in.hit,in.wash.y,wet);
 // Union at the interface. A newly impacted pixel replaces an older
 // lattice there without adding a second white layer or duplicate rims.
 let join=smoothstep(.0,.50,fresh.x);
 let shoreFilm=vec4f(max(old.x,.982*fresh.x),mix(old.yz,fresh.yz,join),old.w*(1.-join));
 let capCover=cap.x+cap.y;
 let film=select(shoreFilm,vec4f(capCover,cap.w,0.,cap.y),capCover>shoreFilm.x);
 if(C.surf.x>.5){
  let waterDark=mix(vec3f(.002,.013,.024),refraction,.11);
  let field=select(select(film.w,film.x-film.w,C.surf.x<2.5),subAir,C.surf.x<1.5);
  let dye=select(select(vec3f(.55,.95,.87),vec3f(1.,.59,.16),C.surf.x<2.5),vec3f(.03,.67,1.),C.surf.x<1.5);
  return vec4f(mix(waterDark,dye,sqrt(sat(field))),dist);
 }
 let aeration=sat(.69*gas+.36*work);
 let tau=aeration*(1.-exp(-10.*optical))*mix(1.38,.92,local)+.42*fresh.x;
 let bubbleLight=vec3f(.44,.76,.78)*lighting*exp(-optical*.71);
 let body=mix(bubbleLight,refraction,exp(-tau));
 let thin=(1.-cosine)*smoothstep(.035,.23,p.y);
 let rim=pow(sat(dot(-eye,C.sun.xyz)),3.)*thin;
 let forward=pow(sat(.48+.52*dot(-eye,C.sun.xyz)),6.);
 let rimLight=rim+.62*forward*sat(.92-cosine)*smoothstep(.014,.12,p.y+gas*.09);
 let scatter=vec3f(.058,.61,.514)*C.beam.rgb*rimLight*l*(1.-exp(-optical*7.))*exp(-.56*optical);
 // Light across the actual shore face, including the sheltered side of
 // the overturned lip. The ocean's spectral crest is a different limit.
 let curlFace=local*smoothstep(.045,.24,h)*sat(.21+1.52*(1.-abs(geom.y))+.31*work);
 let faceLight=sat(.45+.55*dot(geom,C.sun.xyz));
 let wrap=vec3f(.032,.265,.215)*lighting*curlFace*(.32+forward)*(.47+rimLight);
 var col=mix((body+scatter)*(1.-.41*curlFace*(1.-faceLight))+wrap,reflected,fres)+gleam;
 // Narrow crowns transmit more light, even when they never entrain air.
 let crown=smoothstep(.072,.29,surge)*(1.-local)*smoothstep(.04,1.1,h);
 col+=vec3f(.018,.235,.186)*lighting*crown*(.14+.62*forward)*(1.-fres);
 let splash=showerHit.z*(1.-sat(wet+drained));
 let whiteLight=(1.12*C.fill.rgb+.46*C.beam.rgb*l)*(.71+.29*sat(n.y));
 col+=whiteLight*splash*.86;
 let breaking=sat(work*.88)*(1.-join);
 if(breaking>.008){
   let f=crestWhite(matCoord+.24*slope,breaking,matPixel);
   let white=vec3f(.91,.978,1.)*whiteLight*f.y;
   col=mix(col,white,sat(f.x*.85+.135*breaking));
 }
 // A single coverage controls reflection, refraction and both foam
 // phases. The ray path above, not an opacity ramp, makes shallow water clear.
 let cover=smoothstep(.0019,mix(.023,.0055,local),h);
 var result=hazePath(col,dist,-eye);
 if(film.x>.0001){
   // Bubbly caps scatter into many directions. A folded triangle's
   // individual orientation matters less as the cap gets more opaque.
   let foamLight=mix(whiteLight,1.26*C.fill.rgb+.345*C.beam.rgb*l,join*.81);
   let relief=mix(1.,.64+.43*faceLight,local);
   let light=vec3f(.88,.965,.99)*foamLight*film.y*relief;
   let sparkle=film.z*(C.fill.rgb+.57*l*C.beam.rgb);
   result=mix(result,hazePath(light+sparkle,dist,-eye),film.x);
 }
 return vec4f(mix(floorHit.rgb,result,cover),dist);
}
// A finite jet of fluid. The tip leaves first, then progressively
// slower material at its root. Drag shortens the throw of fine droplets.
struct Drop{@builtin(position) clip:vec4f,@location(0) uv:vec2f,@location(1) life:f32,@location(2) distance:f32,@location(3) shape:vec2f,@location(4) world:vec3f}
fn filament(a:vec3f,v:vec3f,s:f32,age:f32,duration:f32,drag:f32)->vec3f{
 let t=max(0.,age-duration*s);
 let flight=t/(1.+drag*t);
 return a+v*(flight*(1.-.61*s))-vec3f(0.,4.905*t*t,0.);
}
@vertex fn spray(@location(0)a:vec4f,@location(1)b:vec4f,@builtin(vertex_index)i:u32)->Drop{
 let age=C.eye.w-a.w;
 let uv=corner(i)*2.-1.;
 let id=i/4u;
 let seed=mlRand(floor(a.xz*161.)+vec2f(floor(a.w*200.),f32(id)));
 let duration=.035+min(.104,10.*b.w);
 let drag=min(3.4,.004/max(.0005,b.w));
 let s=f32(id)*.2;
 let start=filament(a.xyz,b.xyz,s,age,duration,drag);
 let end=filament(a.xyz,b.xyz,s+.20,age,duration,drag);
 let life=age-duration*s;
 let radius=b.w*(.61+.56*s)*inverseSqrt(1.+5.*max(0.,life));
 // Rayleigh capillary time with a small spread in neck failure times.
 let rupture=1.5*sqrt(1000.*radius*radius*radius/.0727)+.018+.039*seed.y;
 let split=smoothstep(rupture*.7,rupture+.016,life);
 let rel=start-end;
 let plane=vec2f(dot(rel,C.right.xyz),dot(rel,C.up.xyz));
 let len=length(plane);
 let axis=select(vec2f(1.,0.),plane/max(.000001,len),len>.000001);
 let along=axis.x*C.right.xyz+axis.y*C.up.xyz;
 let crossAxis=axis.y*C.right.xyz-axis.x*C.up.xyz;
 let centre=(start+end)*.5+split*max(.0,life)*.21*(seed-.5);
 let dist=length(C.eye.xyz-centre);
 let physical=radius*mix(1.,.84,split);
 let r=max(physical,.91*C.up.w*dist/C.opt.y);
 let halfLine=.5*len*(1.-split);
 let p=centre+uv.x*crossAxis*r+uv.y*along*(r+halfLine);
 return Drop(project(p),uv,life,length(p-C.eye.xyz),vec2f(halfLine/r,sat(physical/r)),centre);
}
@fragment fn mist(in:Drop)->@location(0) vec4f{
 let uv=vec2f(in.uv.x,max(0.,abs(in.uv.y)*(1.+in.shape.x)-in.shape.x));
 let radial=dot(uv,uv);
 if(in.life<0.||radial>=1.||in.distance>textureLoad(bed,vec2i(in.clip.xy),0).w){discard;}
 let fade=(1.-smoothstep(.28,.58,in.life))*smoothstep(.0,.007,in.life);
 let alpha=fade*in.shape.y*(1.-smoothstep(.52,1.,radial));
 let glint=pow(max(0.,1.-distance(in.uv,vec2f(-.29,.28))),9.);
 let sun=lightAt(in.world);
 let skyRim=.58+1.19*radial+1.54*glint;
 let milk=C.fill.rgb*(.48+skyRim)+C.beam.rgb*(.109*skyRim+sun*(.31+.16*in.uv.y+1.55*glint));
 return vec4f(milk,alpha*(.72+.23*radial));
}
