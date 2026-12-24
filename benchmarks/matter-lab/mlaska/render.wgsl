struct View{vp:mat4x4f,eye:vec4f,right:vec4f,up:vec4f,fwd:vec4f,opt:vec4f,sun:vec4f,met:vec4f,opts:vec4f,beam:vec4f,fill:vec4f,quality:vec4f,climate:vec4f,surf:vec4f}
@group(0) @binding(0) var<uniform> C:View;
@group(0) @binding(1) var tiles:texture_2d_array<f32>;
@group(0) @binding(5) var bed:texture_2d<f32>;
@group(0) @binding(6) var reflection:texture_2d<f32>;
@group(0) @binding(7) var clampSam:sampler;
@group(0) @binding(9) var wetSand:texture_2d<f32>;
@group(0) @binding(34) var rootBed:texture_2d<f32>;
@group(0) @binding(25) var pebbleRelief:texture_2d<f32>;
// First channel retains a damp footprint after the water has left.
// Green suppresses the independent wet-rock glaze under the swash.
fn shoreDamp(p:vec3f)->vec2f{
 let u=p.z+.008*sq(p.x);
 let uv=vec2f((u+4.82)/11.52,fract((p.x+12.3)/24.));
 let fade=(1.-smoothstep(12.25,16.2,abs(p.x)))*(1.-smoothstep(4.8,6.,u))*smoothstep(-4.8,-3.84,u);
 let wet=textureSampleLevel(wetSand,clampSam,uv,0.).rg;
 return vec2f(wet.x,smoothstep(.065,.86,wet.y))*fade;
}
fn gravelHeight(xz:vec2f)->f32{
 let uv=vec2f(xz.x/32.+.5,(xz.y+.008*xz.x*xz.x+3.)*.125);
 return .046789*textureSampleLevel(pebbleRelief,clampSam,uv,0.).r;
}
fn sat(x:f32)->f32{return clamp(x,0.,1.);}
fn sq(x:f32)->f32{return x*x;}
fn tex(p:vec2f,k:i32)->vec4f{return textureSample(tiles,sm,p,k);}
fn sunR()->vec3f{return normalize(cross(C.sun.xyz,vec3f(0.,1.,0.)));}
fn sunUp()->vec3f{return cross(sunR(),C.sun.xyz);}
fn shad(p:vec3f)->vec3f{
 let q=p-vec3f(0,3,-24);
 return vec3f(vec2f(dot(q,sunR()),-dot(q,sunUp()))/176.+.5,.5-dot(q,C.sun.xyz)/270.);
}
// A mirror pixel stores object radiance and coverage. The eye buffer
// keeps metric range for ray queries. Clear mirror pixels transmit sky.
fn rangeOrMask(distanceM:f32)->f32{return select(distanceM,1.,C.fwd.w>.5);}
fn project(p:vec3f)->vec4f{
 if(C.opt.w==0.){let s=shad(p);return vec4f(s.x*2.-1.,1.-s.y*2.,s.z,1.);}
 return C.vp*vec4f(p,1.);
}
fn lightAt(p:vec3f)->f32{
 let s=shad(p);
 let e=vec2f(.00019,.000058);
 let z=s.z-.00025;
 let lit=.25*(textureSampleCompareLevel(shadow,comp,s.xy+e,z)+textureSampleCompareLevel(shadow,comp,s.xy-e,z)
     +textureSampleCompareLevel(shadow,comp,s.xy+vec2f(e.y,-e.x),z)+textureSampleCompareLevel(shadow,comp,s.xy+vec2f(-e.y,e.x),z));
 return mix(lit,1.,smoothstep(.44,.49,max(abs(s.x-.5),abs(s.y-.5))))*sunTrans(p);
}
fn groundLight(p:vec3f,N:vec3f)->f32{
 let slope=vec2f(dot(N,sunR()),-dot(N,sunUp()))*(176./270.)/max(.16,dot(N,C.sun.xyz));
 return groundVisibility(shad(p),slope,.009/270.)*sunTrans(p);
}

struct SkyV{@builtin(position) clip:vec4f,@location(0) ray:vec3f}
@vertex fn skyVertex(@builtin(vertex_index)i:u32)->SkyV{
 let xy=vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.;
 return SkyV(vec4f(xy,.9999998,1.),C.fwd.xyz+C.up.xyz*xy.y*C.up.w+C.right.xyz*xy.x*C.right.w);
}
@fragment fn skyPixel(in:SkyV)->@location(0) vec4f{return vec4f(skyVisible(normalize(in.ray)),5000.);}
fn ggx(n:vec3f,v:vec3f,rough:f32,f0:vec3f)->vec3f{
 let l=C.sun.xyz;
 let h=safeN(v+l);let nh=sat(dot(n,h));let nl=sat(dot(n,l));let nv=sat(dot(n,v));
 let a=sq(max(.038,rough));let a2=a*a;
 let D=a2/max(.000000002,PI*sq(1.+nh*nh*(a2-1.)));
 let k=sq(rough+1.)*.125;
 let V=.25/max(.000001,(nv*(1.-k)+k)*(nl*(1.-k)+k));
 let F=f0+(1.-f0)*pow(1.-sat(dot(v,h)),5.);
 return F*D*V*nl;
}
fn rainNormal(p:vec2f)->vec2f{
 let grid=p*4.5;
 let seed=fract(sin(dot(floor(grid),vec2f(83.217,25.734)))*2389.41);
 let v=fract(grid)-.5+.22*vec2f(seed-.5,fract(17.*seed)-.5);
 let age=fract(C.beam.w*1.76+seed*9.);
 let dist=length(v);let r=dist-.42*age;
 return (v/max(.0001,dist))*sin(r*96.)*exp(-260.*r*r)*(1.-age)*(1.-smoothstep(.28,.38,dist))*C.met.x;
}
 
struct V{@builtin(position) clip:vec4f,@location(0) p:vec3f,@location(1) n:vec3f,@location(2) color:vec3f,@location(3) @interpolate(flat) d:vec3f,@location(4) rest:vec4f}
@vertex fn ground(@location(0) p:vec3f,@location(1)n:vec3f,@location(2)c:vec3f,@location(3)d:vec3f)->V{
 return V(project(p),p,n,c,d,vec4f(p.xz,d.yz));
}
fn turn(p:vec3f,t:f32)->vec3f{return vec3f(p.x*cos(t)-p.z*sin(t),p.y,p.z*cos(t)+p.x*sin(t));}
@vertex fn stone(@location(0) q:vec3f,@location(1)n:vec3f,@location(2)a:vec4f,@location(3)b:vec4f)->V{
 let scale=vec3f(1.,b.y,b.x);
 // Move a material index as one flat instance value all the way to the
 // fragment. Subtracting a distant world origin in the fragment loses detail.
 let relative=a.w*turn(q*scale,b.z);
 let p=a.xyz+relative;
 return V(project(p),p,turn(n/scale,b.z),vec3f(0.),vec3f(7.,b.w,a.w),vec4f(relative,n.y));
}
// Weighted rock projections stay attached to this stone. Project gradients
// on the same axes as the material so a steep face cannot streak downwards.
fn limestone(r:vec3f,n:vec3f,gx:vec3f,gy:vec3f,layer:i32)->vec4f{
 let a=n*n;
 let b=a*a;
 let w=b/max(.001,dot(b,vec3f(1.)));
 let side=textureSampleGrad(tiles,sm,r.zy,layer,gx.zy,gy.zy);
 let top=textureSampleGrad(tiles,sm,r.xz+vec2f(.524,.146),layer,gx.xz,gy.xz);
 let edge=textureSampleGrad(tiles,sm,r.xy+vec2f(.723,.438),layer,gx.xy,gy.xy);
 return w.x*side+w.y*top+w.z*edge;
}
fn corner(i:u32)->vec2f{return vec2f(f32(i&1u),f32((i>>1u)&1u));}
// Shielded, warm pools of light around the terrace and shaded pitches.
fn bulb(p:vec3f,q:vec3f)->f32{
 let d=p-q;let rr=dot(d,d);
 return sq(1.-smoothstep(20.,128.,rr))/(1.+rr);
}
fn campLamp(p:vec3f)->vec3f{
 if(C.climate.y<=.001||p.y>16.||abs(p.x)>67.){return vec3f(0.);}
 let lamps=bulb(p,vec3f(-35.,3.5,-34.))*2.4+bulb(p,vec3f(-51.,2.6,-24.))+bulb(p,vec3f(-31.,2.,-18.))
  +bulb(p,vec3f(-25.,2.,1.))+bulb(p,vec3f(17.,2.,8.))+bulb(p,vec3f(37.,2.,-16.))+bulb(p,vec3f(31.,2.,-7.));
 return vec3f(2.92,1.36,.42)*C.climate.y*lamps;
}
// Quarry finishes. The basis is built from the unflipped rest normal, so
// the texture stays fixed in a mirror pass and on both sides of a pier.
struct QuaySurface{tint:vec3f,normal:vec3f,roughness:f32,occlusion:f32,damp:f32}
fn quayFinish(kind:i32,base:vec3f,p:vec3f,restN:vec3f,n:vec3f,v:vec3f,gx:vec3f,gy:vec3f)->QuaySurface{
 let plaster=kind==17;
 let deck=kind==20;
 let up=vec3f(0.,1.,0.);
 let face=safeN(restN);
 let horizontal=abs(face.y)>.7;
 let tangent=safeN(cross(select(up,vec3f(.271,0.,.963),horizontal),face));
 let bitangent=cross(face,tangent);
 let chart=transpose(mat2x3f(tangent,bitangent));
 let p0=chart*p;
 let dx=chart*gx;let dy=chart*gy;
 let foot=max(length(dx),length(dy));
 let near=1.-smoothstep(.047,.192,foot);
 let detail=1.-smoothstep(.0035,.023,foot);
 let incidence=max(.28,dot(v,n));
 // Small amplitude on cut paving and skim coats. The raw Matter Lab karst
 // relief is scaled for fieldstone. Filter using the original plane gradients.
 let amount=select(select(.009,.0046,deck),.00075,plaster);
 let pom=(chart*v)*(amount*detail/incidence);
 let scale=select(select(1.44,1.91,deck),2.93,plaster);
 // A different cut through the parent stone for each colour-sorted slab.
 // Only mineral inclusions shift. Runoff still crosses the joints.
 let cutOrigin=vec2f(43.52,-34.38)*(base.rb-.64);
 let stone=matterGround(p0*scale+cutOrigin,dx*scale,dy*scale,pom,1.,near);
 let h=stone.shape;
 let pores=textureSampleGrad(tiles,sm,p0*1.63,0,dx*1.63,dy*1.63);
 let run=select(vec2f(.61,.092),vec2f(.136,.211),horizontal);
 let stain=textureSampleGrad(tiles,sm,p0*run,0,dx*run,dy*run);
 let level=p.y+.138*(stain.r-.5)+.063*(pores.r-.5)+.077*(h.z-.43);
 let salt=(1.-smoothstep(.037,.124,abs(level-.238)))*smoothstep(.17,.64,stain.g);
 let damp=1.-smoothstep(.065,.36,level+.132*(h.w-.916));
 let tide=(1.-smoothstep(.019,.203,level))*(.54+.46*smoothstep(.22,.65,stain.r));
 let mineral=stone.attr.rgb-vec3f(.609,.584,.526);
 let trough=1.-smoothstep(.16,.44,h.z);
 let cavity=smoothstep(.18,.64,.98-h.w+.33*trough);
 let staining=stain.r-.5;
 var tint=base;
 var relief=.425;
 var ao=mix(1.,h.w,.63);
 var gloss=clamp(.45+.432*stone.attr.w,.48,.87);
 if(plaster){
  // The limewash bridges open pores. Only isolated losses in the skim
  // expose aggregate, concentrated under damp streaks and at the waterline.
  let bare=cavity*smoothstep(.65,.89,.36*stain.r+.41*pores.r+.5*trough+.22*damp);
  tint=base*(1.+.042*staining+.035*(pores.g-.5))+.045*mineral;
  tint=mix(tint,stone.attr.rgb*vec3f(.96,.924,.878),.59*bare);
  ao=mix(1.,h.w,.056+.42*bare);
  relief=.036+.181*bare;
  gloss=.861+.032*(pores.r-.5)-.084*bare;
 }else if(deck){
  // Honed top, fossil pits and angular shell fragments. Height, occlusion
  // and gloss share the pore mask instead of overlaying a colour decal.
  let pit=smoothstep(.48,.79,.49*trough+.29*pores.g+.63*(1.-h.w));
  let spot=smoothstep(.72,.86,pores.g+.18*staining+.15*(pores.a-.5));
  let shell=smoothstep(.68,.87,pores.b+.42*(stone.attr.r-.6));
  let cut=.154*staining+.089*(pores.a-.5)+.052*(pores.g-.5);
  tint=base*(1.+cut-.178*pit-.21*spot+.084*shell)+.341*mineral;
  tint*=mix(vec3f(1.),vec3f(.87,.811,.723),.31*trough);
  relief=.19+.25*pit;
  ao=mix(1.,h.w,.37)*(1.-.17*pit);
  gloss=clamp(.388+.295*stone.attr.w+.208*pit+.097*spot-.095*shell,.41,.84);
 }else{
  // Pale door and sill dressings are dressed finer than the revetment.
  let facing=smoothstep(.51,.825,base.r);
  tint=base*(1.+.092*staining)+mix(.195,.091,facing)*mineral;
  tint*=1.-(.079-.043*facing)*cavity;
  relief=mix(.31,.077,facing);
  ao=mix(ao,1.,.18+.51*facing);
 }
 tint=mix(tint,tint*vec3f(.78,.817,.838),damp);
 tint=mix(tint,tint*vec3f(.516,.633,.486),tide);
 tint=mix(tint,vec3f(.805,.764,.677),salt*.292);
 let perturb=h.xy*relief+(pores.ga-.5)*select(.105,.033,plaster)*detail;
 let normal=safeN(n+(tangent*perturb.x+bitangent*perturb.y)*smoothstep(.014,.26,dot(n,v)));
 return QuaySurface(max(tint,vec3f(.04)),normal,gloss,ao,damp);
}
// Separable [1,3,4,3,1] shadow filter. Pairing adjacent samples gives nine
// bilinear comparisons. Offset each receiver on its own projected plane.
fn meadowLight(p:vec3f,N:vec3f)->f32{
 let s=shad(p);
 let size=f32(textureDimensions(shadow).x);
 let f=fract(s.xy*size-.5);
 let a=4.-3.*f;let b=1.+3.*f;
 let weights=array<vec2f,3>(a,vec2f(7.),b);
 let step=array<vec2f,3>(-2.+(3.-2.*f)/a,(3.+f)/7.,2.+f/b);
 let slope=vec2f(dot(N,sunR()),-dot(N,sunUp()))*(176./270.)/max(.16,dot(N,C.sun.xyz));
 let z=s.z-.009/270.-1.035*(abs(slope.x)+abs(slope.y))/size;
 var light=0.;
 for(var y=0;y<3;y++){
  for(var x=0;x<3;x++){
   let delta=(vec2f(step[x].x,step[y].y)-f)/size;
   light+=weights[x].x*weights[y].y*textureSampleCompareLevel(shadow,comp,s.xy+delta,z+dot(slope,delta));
  }
 }
 return mix(light/144.,1.,smoothstep(.44,.49,max(abs(s.x-.5),abs(s.y-.5))))*sunTrans(p);
}
// Two-sided thin foliage. Measure both legs inside the cuticle, then
// separate single forward transmission from diffuse tissue scattering.
// Paths are in thickness units. This is a local optical model, with no
// history or displaced background lookup at a moving leaf silhouette.
fn leafTransport(n:vec3f,V:vec3f,pigment:vec3f,depth:f32,dry:f32,wax:f32,focus:f32)->vec3f{
 let L=C.sun.xyz;
 let nl=dot(n,L);let nv=dot(n,V);
 let front=select(-n,n,nv>=0.);
 let entry=select(-n,n,nl>=0.);
 let eta=mix(.708,.749,C.met.w);
 let rayIn=refract(-L,entry,eta);
 let rayOut=-refract(-V,front,eta);
 let inLength=1./max(.6,abs(dot(n,rayIn)));
 let outLength=1./max(.6,abs(dot(n,rayOut)));
 let extinction=mix(vec3f(1.91,1.21,2.96),vec3f(1.07,1.34,2.53),dry);
 let survival=exp(-.5*depth*(inLength+outLength)*extinction);
 let opposite=1.-smoothstep(-.16,.16,nl*nv);
 let forward=sat(dot(rayIn,rayOut));
 let phase=.23+.32*sq(forward)+.53*pow(forward,10.);
 let f0=sq((1.-eta)/(1.+eta));
 let fv=f0+(1.-f0)*pow(1.-sat(abs(nv)),5.);
 let fl=f0+(1.-f0)*pow(1.-sat(abs(nl)),5.);
 let tissue=sqrt(clamp(pigment,vec3f(.004),vec3f(.86)));
 let through=survival*mix(tissue,vec3f(.39,.54,.35),.31)*phase;
 let scatter=(1.-survival)*tissue*sqrt(survival)*(.10+.15*opposite);
 let back=.06+.94*opposite;
 let transport=(through*back+scatter)*(.13+.87*abs(nl))*(1.-fl)*(1.-fv);
 let gloss=pow(sat(dot(reflect(-V,n),L)),10.+focus*(12.+41.*wax));
 let sheen=gloss*min(.21,fv)*(.26+focus*(.43+1.13*wax+.65*C.met.w));
 return transport+sheen*(1.-opposite);
}
// Folds, veins and dry margins are parameterised along the growing blade.
fn meadowShade(v:BladeV,view:vec3f,dst:f32,span:f32)->vec3f{
 let L=C.sun.xyz;let basis=safeN(v.n);
 let blade=v.d.y<1.5;let litter=v.d.y>2.5;
 let dry=sat(v.rest.z);
 let tiny=smoothstep(.38,1.8,span);
 let resolved=select(0.,1.-tiny,blade);
 let x=clamp(2.*v.rest.x-1.,-1.,1.);
 let rim=abs(x);
 let f=sat(v.rest.y);
 let rib=resolved*(1.-smoothstep(.014,.14+.24*span,rim));
 let edge=resolved*smoothstep(.73-.12*span,1.,rim);
 let broad=v.d.y>.5;
 let fine=resolved*v.d.x*(1.-smoothstep(.09,.32,span));
 let strand=select(18.*x+v.d.z*2.1,37.*f-6.*rim+.7*sin(f*18.),broad);
 let vein=fine*pow(.5+.5*cos(strand),4.)*(1.-rim);
 let ridge=.191*rib+.125*edge+.129*vein;
 let across=safeN(vec3f(-basis.z,0.,basis.x));
 let crease=(.36*x*rib+.08*vein*sign(x)+.064*fine*sin(strand));
 let n=safeN(basis+across*crease);
 let h=select(mix(f,.62,tiny),.48,litter);
 let cover=smoothstep(.02,.93,h);
 let ao=select(.34+.66*cover,.84,!blade);
 let pigment=v.color*v.color*(.71+.35*h+ridge)*(1.-.16*C.met.w);
 let normal=safeN(vec3f(n.x*.56,.42+abs(n.y),n.z*.56));
 let gi=diffuseGI(v.p,normal);
 let sky=(C.fill.rgb*(.72+.28*normal.y)*(.38+.62*gi.w)+gi.rgb)*ao;
 let vis=meadowLight(v.p,vec3f(0,1,0));
 let near=mix(vec3f(.067,.121,.031),vec3f(.19,.131,.052),dry);
 let bleed=near*ao*(1.-.78*h)*(.19+vis*sat(L.y))*C.beam.rgb;
 let direct=C.beam.rgb*vis*ao*(.58+.42*cover);
 let nl=dot(n,L);let nv=dot(n,view);
 let face=mix(max(0.,-nl),max(0.,nl),smoothstep(-.32,.32,nv));
 let diffuse=mix(face,.31+.13*L.y,tiny*.66);
 var c=pigment*(sky+bleed+direct*(.096+1.22*diffuse)+campLamp(v.p));
 if(!litter){
   let depth=1.20-.41*h+.27*rib+.13*vein-.23*edge;
   let transport=leafTransport(n,view,pigment,depth,dry,v.rest.w*(1.-dry),resolved);
   c+=direct*transport*(1.-.87*C.climate.x);
 }
 return hazePath(c,dst,-view);
}
@fragment fn bladePixel(v:BladeV)->@location(0) vec4f{
 let dir=C.eye.xyz-v.p;
 let dst=max(.0001,length(dir));
 let span=2.*fwidth(v.widthCoord);
 return vec4f(meadowShade(v,dir/dst,dst,span),dst);
}
@fragment fn shadeDepth(in:V){}
@fragment fn land(in:V)->Solid{return surface(in,true);}
@fragment fn prop(in:V)->@location(0) vec4f{return surface(in,false).color;}
fn surface(in:V,substrate:bool)->Solid{
 let d=in.d.x;let t=C.eye.w;
 let projDx=dpdx(in.p.y);let projDy=dpdy(in.p.y);
 let footprint0=max(length(dpdx(in.p)),length(dpdy(in.p)));
 let geo=safeN(cross(dpdx(in.p),dpdy(in.p)));
 let view=safeN(C.eye.xyz-in.p);
 var n=safeN(in.n);var col=in.color;var amb=1.;
 var p=in.p;
 var depth=in.clip.z;
 var dst=length(C.eye.xyz-p);
 let L=C.sun.xyz;
 var moisture=C.met.w;var covered=0.;
 var rough=.77;
 var f0=vec3f(.035);
 var transmission=vec3f(0.);
 let g=tex(p.xz*.049,0);
 // Rest space for the boathouse finishes, moving hulls and wind-blown props.
 let bindPos=in.rest.xyz;
 let gradX=dpdx(bindPos);let gradY=dpdy(bindPos);
 let axis=vec2f(bindPos.x+bindPos.z*.72,bindPos.y);
 let uv=select(bindPos.xz,vec2f(bindPos.x+bindPos.z,bindPos.y),abs(in.rest.w)<.61);
 let dp=vec2f(length(dpdx(in.p)),length(dpdy(in.p)));
 let lod=log2(max(.0001,max(dp.x,dp.y)*512.));
 let u0=dpdx(in.p.xz);let v0=dpdy(in.p.xz);
 let ux=dpdx(uv);let vx=dpdy(uv);
 let ba=axis*vec2f(1.3,.53);let bx=dpdx(ba);let by=dpdy(ba);
 let micro=textureSampleGrad(tiles,sm,p.xz*.49,0,u0*.49,v0*.49);

 if(C.fwd.w>.5&&p.y<.013){discard;}
 var light=1.;
 if(substrate){
   let receiver=geo*sign(geo.y);
   if(in.color.x>2.5&&abs(p.x)<65.&&abs(p.z)<55.){light=meadowLight(in.p,receiver);}
   else{light=groundLight(in.p,receiver);}
 }else{light=lightAt(p);}
 if(substrate){
  // Transition across the dry wrack line. Pebble beaches on the flanks
  // expose carbonate outcrops while the basin remains mostly sand.
  let shore=in.color.x;let stony=in.color.y;
  let grain=textureSampleGrad(tiles,sm,p.xz*1.82,0,u0*1.82,v0*1.82);
  let district=textureSampleGrad(tiles,sm,(p.xz+vec2f(.73,-.41)*p.y)*.00933,0,u0*.00933,v0*.00933);
  let rubble=textureSampleGrad(tiles,sm,p.xz*.124+vec2f(.137,.412),0,u0*.124,v0*.124);
  let boundary=shore+3.1*(g.r-.5)+1.2*(micro.r-.5)+.32*(grain.a-.5);
  let bank=smoothstep(3.,5.83,boundary);
  let field=.51*(g.r-.5)+.39*(district.r-.5)+.29*(rubble.r-.5)+.16*(micro.r-.5);
  let sandPocket=.59*smoothstep(.117,.251,field+.029*(grain.g-.5))*(1.-smoothstep(6.,14.,shore));
  let pressed=smoothstep(.0004,.015,-in.color.z);
  let bluff=smoothstep(.09,.38,1.-abs(geo.y))*(1.-pressed);
  let ledge=stony*(1.-smoothstep(2.,8.,abs(shore)))*(.65+.35*g.y);
  let inland=bank*stony*smoothstep(.04,.23,field+.25*bluff+.12*(g.g-.5));
  let carbonate=sat(max(ledge,inland)+.96*bluff*smoothstep(-.02,.31,p.y));
  let cover=mix(bank*(1.-sandPocket),1.,carbonate)*(1.-.46*pressed);
  let sheet=1.-cover;
  let dx=projDx*BED_AXIS+u0;
  let dy=projDy*BED_AXIS+v0;
  let hit=resolveBed(p,view,geo*sign(geo.y),L,dx,dy,footprint0,dst,carbonate,cover);
  p=hit.p;n=hit.n;
  light*=hit.sun;
  // Use the same intersection for depth testing, atmospheric path and GI.
  let clip=C.vp*vec4f(p,1.);
  depth=sat(clip.z/clip.w);
  dst=length(C.eye.xyz-p);
  let washPoint=vec2f((p.z+.008*p.x*p.x+4.82)/11.52,(p.x+12.3)/24.);
  let dampMap=shoreDamp(p);
  let lastWash=dampMap.x;
  covered=dampMap.y;
  let wet=max(lastWash,1.-smoothstep(.04,.47,p.y+.092*(micro.r-.5)));
  moisture=max(moisture,wet);
  let sand=mix(vec3f(.71,.60,.45),vec3f(.864,.82,.721),g.r)*(.86+.25*micro.r+.33*(grain.z-.5)+.35*(grain.a-.5));
  col=sand*mix(vec3f(1.),vec3f(.75,.731,.696),wet)*(.88+.22*micro.g+.23*(grain.z-.5));
  // Sand waves and coarse ripples beneath the visible wash. Distal seagrass
  // beds grow out from the rocky margins, leaving the inner basin bright.
  let depth=smoothstep(.27,1.62,-p.y);
  let fringe=smoothstep(48.,82.,-p.z)+stony*.38;
  let weed=smoothstep(.45,.635,g.r+.23*(micro.r-.5)+.15*min(1.,fringe)-.192)*depth;
  let wavelet=sin(dot(p.xz,vec2f(9.4,21.7))+7.*micro.r+g.y*11.);
  let sandLine=depth*(1.-weed)*(1.-smoothstep(.026,.15,max(dp.x,dp.y)));
  n=safeN(n+vec3f(.019,0.,.090)*wavelet*sandLine);
  col*=1.+.074*wavelet*sandLine;
  col=mix(col,vec3f(.261,.32,.17)*(.65+micro.b*.52),weed*.83);
  col*=1.-.24*weed;
  rough=.86;
  if(sheet>.0001){
   // Keep the original Matter Lab grain/aggregate response. Break alignment
   // of mineral and shell maps without feeding derivatives of the parallax.
   let uvSand=p.xz+.075*(g.rg-.5)+.048*(rubble.rb-.5);
   let reliefSand=textureSampleGrad(tiles,sm,uvSand/.96,14,u0/.96,v0/.96);
   let grit=textureSampleGrad(tiles,sm,uvSand/.96,15,u0/.96,v0/.96);
   let fine=textureSampleGrad(tiles,sm,(p.xz+.13*g.rg)/1.33,16,u0/1.33,v0/1.33);
   let loose=smoothstep(.08,.25,p.y)*smoothstep(.31,.67,g.r+.24*(micro.b-.5));
   let shingle=loose*smoothstep(.09,.46,fine.a);
   let bedHue=mix(vec3f(.39,.33,.27),vec3f(.963,.94,.85),smoothstep(.12,.86,fine.b));
   col=mix(col,bedHue,shingle*.81);
   col*=mix(.84,1.09,smoothstep(.06,.5,fine.b))*(.92+.12*reliefSand.a);
   col*=1.+.47*(reliefSand.b-.5)+.19*(grit.b-.5);
   let slope=mix((reliefSand.rg-.5)*.58,(grit.rg-.5)*.86,loose)+shingle*(fine.rg-.5)*1.4;
   n=normalize(n+sheet*vec3f(slope.x+.18*(micro.g-.5),0.,slope.y+.18*(grain.a-.5)));
   rough=mix(.86,.62,shingle);
   amb=clamp(.68+.34*reliefSand.a+.16*(fine.b-.48),.5,1.);
  }
  if(cover>.0001){
   let footprint=max(dp.x,dp.y);
   let withinRange=1.-smoothstep(.093,.35,footprint);
   let floorSample=matterGround(hit.uv,dx,dy,vec2f(0.),carbonate,withinRange);
   let attr=floorSample.attr;let shape=floorSample.shape;let crust=floorSample.crust;
   // Loose dry silt turns ochre. Wet fines darken preferentially in the
   // hollows. Roughness then feeds the common rain and frost BRDF.
   let dust=smoothstep(-.13,.17,field+.13*(micro.g-.5));
   let tone=mix(vec3f(.914,.885,.87),vec3f(1.092,1.116,1.13),dust);
   let mineral=attr.rgb*mix(tone,vec3f(.89+.22*g.r),crust);
   let pits=1.-shape.w;
   let damp=sat(max(wet,C.met.w)*(1.+1.31*pits+.54*(.5-shape.z)));
   let diffuse=mineral*(.957+.106*micro.r+.19*(grain.b-.5))*(1.-damp*(.19-.095*crust));
   col=mix(col,diffuse,cover);
   amb=mix(amb,shape.w,cover);
   rough=mix(rough,attr.w,cover);
   moisture=mix(moisture,damp,cover);
   let relief=shape.xy*(1.17-.3*damp);
   let perturb=vec3f(relief.x,dot(relief,vec2f(.53,-.47)),relief.y);
   n=safeN(n+cover*(perturb-n*dot(n,perturb)));
   // Preserve mineral and carbonate detail under the plants. Humus follows
   // the actual tufts and duff, including gaps in each colony.
   let roots=in.rest.z;let duff=in.rest.w;
   let bed=cover*(1.-crust)*(1.-pressed);
   let pocket=sat(1.12-shape.z+.42*(grain.r-.5));
   let organic=sat(.57*roots+.78*duff)*bed;
   let litter=mix(vec3f(.294,.181,.098),vec3f(.574,.411,.226),grain.a);
   col=mix(col,litter,organic*(.24+.47*pocket));
   amb*=1.-.27*organic;
   light*=1.-bed*(.36*roots+.12*duff)*(.73+.27*pocket);
  }
  // Short, fixed deposits of root shelter on both soil and sand. Trace
  // only the base towards the sun. Tips above it are free to move.
  let rootUV=(in.p.xz+vec2f(32.,8.))/vec2f(64.,32.);
  let fade=(1.-smoothstep(.454,.49,max(abs(rootUV.x-.5),abs(rootUV.y-.5))))*
            (1.-smoothstep(.009,.026,footprint0));
  if(fade>0.&&shore>2.){
   let sunStep=L.xz/max(.35,L.y)*.026/vec2f(64.,32.);
   let base=textureSampleLevel(rootBed,clampSam,rootUV,0.).r;
   let low=textureSampleLevel(rootBed,clampSam,rootUV+sunStep,0.).r;
   let high=textureSampleLevel(rootBed,clampSam,rootUV+2.3*sunStep,0.).r;
   amb*=1.-.42*fade*base;
   light*=1.-fade*(.21*base+.32*low+.18*high);
  }
  amb*=hit.ao;
  // The sub-millimetre fraction is filtered in its own frequency band.
  // The large grains above control actual depth. These chips only change
  // the facets and pigment at distances where a pixel resolves the chip.
  let resolved=1.-smoothstep(.0013,.0055,footprint0);
  if(resolved>.001){
   let grainUV=p.xz+.31*p.y*vec2f(.62,-.3);
   let M=mat2x2f(vec2f(3.74,2.51),vec2f(-2.51,3.74));
   let coarse=textureSampleGrad(tiles,sm,M*grainUV+.081*micro.rg,15,M*u0,M*v0);
   let fines=textureSampleGrad(tiles,sm,grainUV*7.139+.032*grain.rb,0,7.139*u0,7.139*v0);
   let reliefSlope=.49*(coarse.rg-.5)+.24*(fines.gb-.5);
   let tangent=vec3f(reliefSlope.x,0.,reliefSlope.y);
   n=safeN(n+(tangent-n*dot(n,tangent))*resolved);
   col*=1.+resolved*(.53*(fines.a-.5)+.26*(coarse.b-.5));
  }
  // Compacted fines darken in depressed areas and scatter less light.
  col*=1.-.125*pressed;
  amb*=1.-.22*pressed;
  rough=mix(rough,.52,.72*pressed);
  if(abs(p.x)<15.61&&washPoint.x>.17&&washPoint.x<.84&&dst<17.){
   let near=1.-smoothstep(9.,17.,dst);
   let g0=gravelHeight(p.xz);
   let shadowDir=L.xz/max(.33,L.y);
   let s1=gravelHeight(p.xz+shadowDir*.007);
   let s2=gravelHeight(p.xz+shadowDir*.017);
   light*=1.-.81*near*smoothstep(-.003,.005,max(s1-.006,s2-.017));
   amb*=1.-.47*near*sat(g0*82.);
  }

 }else if(d>6.5){
   let mat=floor(in.d.y);let bright=fract(in.d.y);
   let scale=.78+.74*bright;
   let anchor=vec3f(.237,.639,.843)*bright*6.15;
   let mineral=limestone(bindPos*scale+anchor,n,gradX*scale,gradY*scale,2+clamp(i32(mat),0,2));
   col=mix(mineral.rgb,vec3f(.78,.75,.695),select(.28,.55,mat<.5))*(.62+.52*bright);
   if(mat>2.5&&mat<3.5){col=vec3f(.96,.86,.53);}
   if(mat>3.5){
    let surfaceUV=vec2f(p.x+p.z*.53,p.y-.41*p.z);
    let stoneSkin=limestone(bindPos*.68+anchor,n,gradX*.68,gradY*.68,3);
    let pockets=limestone(bindPos*3.18+anchor,n,gradX*3.18,gradY*3.18,0);
    let tide=textureSampleLevel(tiles,sm,vec2f(p.y-.18*p.x,p.z+.35*p.x)*.727,18,lod-.46);
    let patinaField=.27*tide.w+.19*pockets.r+.32*stoneSkin.b+.22*pockets.a;
    let crust=smoothstep(.39,.61,patinaField+.052*(n.y-.44));
    let fossils=textureSampleLevel(tiles,sm,surfaceUV*1.3,18,lod+.12);
    col=mix(vec3f(.81,.726,.613),vec3f(.353,.427,.244),crust)*(.69+.73*stoneSkin.r);
    col*=.651+.79*fossils.w;
    let fossil=smoothstep(.42,.52,fossils.w+stoneSkin.a*.18-.121)*(1.-smoothstep(.46,.55,fossils.w));
    col=mix(col,vec3f(.854,.753,.613),.62*fossil);
    let sponges=smoothstep(.644,.752,.38*tide.w+.32*pockets.y+.30*fossils.a+(.4-n.y)*.081);
    col=mix(col,mix(vec3f(.538,.205,.148),vec3f(.791,.463,.122),bright),sponges);
    col*=.74+.52*pockets.g;
    n=safeN(n+.54*(pockets.gbr-.5)+.56*(stoneSkin.gbr-.5));
   }
   // Small fractured calcite and darker cavities use the same mineral frame.
   let crystal=limestone(bindPos*2.43+anchor,n,2.43*gradX,2.43*gradY,0);
   let grains=smoothstep(.034,.15,in.d.z);
   let seam=1.-smoothstep(.009,.038,abs(dot(bindPos,vec3f(.39,.72,-.24))+.089*(crystal.g-.5)+.44*(bright-.5)));
   col*=1.+(.4*(crystal.a-.5)+.14*(crystal.b-.5))*grains;
   col=mix(col,vec3f(.93,.906,.823),.39*grains*seam*crystal.r);
   n=normalize(n+.18*(crystal.rgb-.5)+vec3f(1.,.2,-1.)*(micro.a-.5)*.073);
   col*=.78+.22*smoothstep(-.03,.35,p.y);
   amb=.59+.41*sat(n.y);rough=.58;
   let wash=shoreDamp(p);
   moisture=max(moisture,max(wash.x,1.-smoothstep(.06,.52,p.y)));
   covered=wash.y;
 }else if(d>5.5){
  let uvRock=vec2f(p.x-.39*p.y+.23*p.z,p.y+.3*p.z);
  let veins=textureSampleLevel(tiles,sm,uvRock*.005,0,lod-7.77);
  let fine=textureSampleLevel(tiles,sm,uvRock*.022,0,lod-5.65);
  let cliff=smoothstep(.47,.80,.46*veins.r+.33*col.x+.18*fine.g+.19*col.z);
  let scree=textureSampleLevel(tiles,sm,uvRock*.134,18,lod-3.21);
  let scrub=smoothstep(.31,.79,scree.a+.49*(fine.r-.5))*(1.-smoothstep(.23,.82,col.x));
  let m=mix(vec3f(.018,.036,.048),vec3f(.19,.204,.214),cliff)*(.63+.67*scree.a)*(1.-.41*scrub);
  let aspect=safeN(mix(vec3f(.0,.59,.86),geo*sign(geo.z),.58)+.51*(fine.rgb-.5));
  let sun=sat(dot(aspect,L));
  let local=m*(sun*C.beam.rgb+C.fill.rgb*(.69+.48*veins.g))*(.71+.39*col.z);
  let haze=mix(vec3f(.276,.419,.585),C.fill.rgb*.82+C.beam.rgb*.15,.29+.58*(1.-smoothstep(.12,.46,L.y)));
  let fog=1.-exp(-dst*(.00028+.00029*C.met.z+.0014*C.met.x));
  let weather=mix(vec3f(1.),vec3f(.23,.28,.35),max(C.met.x,.63*C.climate.x))*mix(vec3f(1.),vec3f(.058,.092,.17),C.climate.y);
  let tone=mix(local,haze*weather,fog);
  return Solid(vec4f(tone,rangeOrMask(dst)),depth);}
 else if(d>4.5){
   // The midrib and parallel veins follow the blade when its tip bends.
   if(dst<6.&&in.d.y<1.5){
    let leafUV=in.rest.xy;
    let centre=leafUV.x-.5;
    let vein=exp(-abs(centre)*31.);
    let density=1.-smoothstep(1.2,6.,dst);
    let streak=sin(leafUV.x*45.+leafUV.y*1.5+in.d.z*8.);
    let fold=(.105*streak+.31*vein)*density;
    col*=1.+fold+.24*smoothstep(.82,1.,leafUV.y);
    n=safeN(n+cross(n,vec3f(0,1,0))*fold);
   }
   transmission=vec3f(.86,1.,.27)*(.16+.67*pow(sat(dot(-view,L)),4.));
 }
 else if(d>3.5){
  // The near tapered distance volumes overlap this fallback by two metres.
  if(in.d.z>.5&&dst<25.){discard;}
  let bark=textureSampleGrad(tiles,sm,ba,17,bx,by);
  let crack=smoothstep(.23,.65,bark.b);
  col=mix(vec3f(.137,.118,.088),vec3f(.508,.386,.263),crack)*(.65+.6*bark.a);
  col=mix(col,vec3f(.384,.385,.293),.48*smoothstep(.62,.87,bark.a));
  let tangent=safeN(cross(n,vec3f(0.,1.,0.)));
  n=safeN(n+tangent*(bark.x-.5)*1.7+vec3f(0.,bark.y-.5,0.)*.84);
  rough=.87;amb=.63+.37*crack;
 }else {
  n=select(-n,n,dot(n,view)>=0.);
  let paint=textureSampleGrad(tiles,sm,uv*.83,0,ux*.83,vx*.83);
  let patina=textureSampleGrad(tiles,sm,uv*2.73,0,ux*2.73,vx*2.73);
  let kind=i32(round(d*10.));
  let dust=paint.x*.52+patina.w*.29+.19*paint.y;
  let worn=1.-smoothstep(.035,.82,p.y+.38*(paint.y-.5));
  let m=patina.xyz-.5;
  col*=.922+.15*paint.r;
  switch(kind){
   case 11:{rough=.119;f0=vec3f(.071);col*=.72;n=safeN(n+.012*m);}
   case 12:{rough=.259;f0=col*col*.77;col*=.38;n=safeN(n+.039*m);}
   case 13:{rough=.276;col*=.88+.18*dust;n=safeN(n+.013*m);}
   case 14:{let bark=textureSampleGrad(tiles,sm,ba,17,bx,by);rough=.58;col*=.60+.56*bark.b+.14*patina.g;n=safeN(n+.155*(bark.xyz-.5));}
   case 15:{rough=.84;col*=.90+.15*patina.r;transmission=vec3f(.78,.67,.49)*sat(-dot(n,L))*.4;}
   case 16:{rough=.695;col*=.68+.58*dust;n=safeN(n+.114*m);}
   case 17,18,20:{
    let finish=quayFinish(kind,in.color,bindPos,in.n,n,view,gradX,gradY);
    col=finish.tint;n=finish.normal;
    rough=finish.roughness;amb=finish.occlusion;
    moisture=max(moisture,finish.damp);
   }
   case 21:{rough=.29;col*=1.04;f0=vec3f(.056);}
   case 31:{
    n=safeN(n+.24*m);col*=.62+.73*dust;
    transmission=vec3f(.43,.163,.074)*(.23+sat(dot(view,-L)));
   }
   case 32:{col*=.85+.34*m.y;transmission=vec3f(.26,.55,.075)*sat(-dot(n,L));amb=.79;}
   case 33:{rough=.306;f0=vec3f(.103);col*=.93+.08*m.y;}
   case 19:{rough=.73;f0=vec3f(.012);}
   default:{col*=.87+.23*dust;if(col.b>col.r*1.58){rough=.18;f0=vec3f(.084);}}
  }
 }
 let frost=smoothstep(.23,.84,C.climate.x)*smoothstep(.18,.68,p.y)*smoothstep(.56,.84,n.y+.23*(micro.y-.5));
 col=mix(col,vec3f(.862,.913,.951)*(.86+.24*micro.r),frost*.77);
 let wet=sat(moisture*(.6+.4*n.y)+.16*(g.y-.5));
 let nr=rainNormal(p.xz);
 n=safeN(n+vec3f(nr.x,0.,nr.y)*.057*wet);
 rough=mix(rough,.158,wet*.89*(1.-covered));
 if(p.y<-.16){rough=max(rough,.56);f0*=.124;}
 let albedo=col*col*(1.-.24*wet);
 let diffuse=sat(dot(n,L));
 let indirectLight=diffuseGI(p,n);
 let skyFill=(C.fill.rgb*(.72+.28*n.y)*(.38+.62*indirectLight.w)+indirectLight.rgb)*amb;
 let bounce=select(1.,.30,C.quality.z>.5)*vec3f(.139,.101,.062)*(1.-n.y*.72)*L.y*C.beam.rgb*(.47+.53*light);
 let dirLight=C.beam.rgb*light;
 let glint=min(vec3f(9.),ggx(n,view,rough,f0));
 var lit=albedo*(skyFill+bounce+dirLight*(diffuse+transmission))+dirLight*glint;
 let coat=(1.-covered)*sat(wet*wet+select(0.,.92,rough<.21)+select(0.,.54,abs(d-1.2)<.04));
 let fres=.024+.976*pow(1.-sat(dot(n,view)),5.);
 let reflected=reflect(-view,n);
 var glossy=environment(reflected);
 if(C.opts.x>.5&&coat>.38&&dst<26.&&p.y>.02&&fres>.07){
   glossy=reflectedField(p+n*.19,reflected,glossy);
 }
 let window=abs(d-1.1)<.035;
 let response=select(fres*smoothstep(-.07,.19,reflected.y)*.68,(.084+.85*fres)*(.47+.53*smoothstep(-.12,.23,reflected.y)),window);
 lit=mix(lit,glossy,coat*response*smoothstep(-.15,.038,p.y));
 if(C.climate.y>.001){
  lit+=albedo*campLamp(p);
  if(window&&p.y>.62&&p.y<7.8&&(abs(p.x)>12.||p.z>3.)){
    lit+=vec3f(1.6,.796,.242)*C.climate.y*(.54+.68*micro.y)*(.32+.68*sat(abs(n.y)-.44)+.38*sat(n.z));
  }
 }
 let subsurf=sat((.35-dot(n,L))*1.3)*sat(.63-dot(n,view))*pow(sat(dot(-view,L)),2.);
 lit+=albedo*vec3f(1.,.61,.37)*subsurf*light*C.beam.rgb*select(.04,.37,d>4.5||substrate);
 if(p.y<-.018){
  let dep=max(.0,-p.y);
  let underwater=smoothstep(.018,.45,dep);
  let grains=suspended(p.xz);
  let caustL=focusedSun(p.xz,dep,lod)*light*sat(L.y*2.)*exp(-.68*grains*dep);
  let ink=1.-smoothstep(1.,13.,dep);
  lit*=vec3f(.91,1.01,1.08)*(.95+.19*ink);
  lit*=mix(vec3f(1.),exp(-dep*vec3f(.221,.091,.068))*(.91+caustL),underwater);
  lit+=albedo*vec3f(.009,.073,.083)*underwater*(.85+.49*sat(n.y))*(1.-.91*C.climate.y);
 }
 return Solid(vec4f(hazePath(lit,dst,-view),rangeOrMask(dst)),depth);
}
