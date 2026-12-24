// Surface optics for Mlaska. mlNearest and mlNoise come directly from
// Matter Lab's aeration/src/cells.wgsl. The two populations in the mesh
// limit the amount of each film. No cells are stored per screen pixel.
fn rainHit(p:vec2f,clock:f32)->vec3f{
 let cell=floor(p);
 let shift=mlRand(cell);
 let cycle=clock+shift.z;
 let seed=mlRand(cell+vec2f(11.,29.)*floor(cycle));
 let age=fract(cycle);
 let delta=fract(p)-.5-(seed.xy-.5)*.50;
 let len=length(delta);
 let radius=.235*sqrt(age);
 let edge=len-radius;
 let mask=(1.-smoothstep(.19,.25,len))*smoothstep(.0,.025,age)*(1.-age);
 let ring=mask*sin(185.*edge)*exp(-1220.*edge*edge);
 let splash=mask*(1.-smoothstep(.02,.16,age))*(1.-smoothstep(.0,.045,len));
 return vec3f(ring*delta/max(.001,len),splash);
}
fn shower(p:vec2f,px:f32,t:f32)->vec3f{
 let rain=C.met.x;
 if(rain<.001||px>.036){return vec3f(0.);}
 let a=rainHit(p*3.17,t*2.6);
 let b=rainHit(vec2f(.8*p.x-.6*p.y,.6*p.x+.8*p.y)*5.79+71.,t*3.53);
 let slope=a.xy+.82*rain*vec2f(.8*b.x+.6*b.y,.8*b.y-.6*b.x);
 return vec3f(slope,a.z+b.z*rain)*rain*(1.-smoothstep(.002,.036,px));
}
// Surface patches store inverse material gradients. No global time, UV
// wrap, frame numbers or camera-dependent placement in the foam history.
@group(0) @binding(32) var<storage,read> raftData:array<vec4u>;
// A node supplies samples to a single implicit surface. It has no
// opacity, pigment, specular lobe or separate rendered layer of its own.
struct FilmSample {
  field:vec4f, // signed wall reserve, base density, unresolved grain, strain
  cap:vec4f    // signed bubble border, thickness seed, tangent gradient
}
fn filmSample(id:u32,pos:vec2f,px:f32,wet:f32,stock:f32,fresh:f32)->FilmSample{
 let a=bitcast<vec4f>(raftData[id]);
 let m=bitcast<vec4f>(raftData[id+1u]);
 let history=bitcast<vec4f>(raftData[id+2u]);
 // The first 10,752 vec4s hold tile IDs, then 3*3,072 carrier
 // records and finally 2*3,072 vectors of local deformation history.
 let addr=19968u+2u*((id-10752u)/3u);
 let bend=bitcast<vec4f>(raftData[addr]);
 let response=bitcast<vec4f>(raftData[addr+1u]);
 let d=pos-a.xy;
 let local=vec2f(dot(d,m.xy),dot(d,m.zw));
 let stretch=max(1.,.5*(length(vec2f(m.x+m.w,m.z-m.y))+length(vec2f(m.x-m.w,m.z+m.y))));
 let s=history.x;
 let squeeze=history.z;
 let churn=response.z;
 let damage=response.y;
 let cohesion=response.w;
 // Zero twist in a rigid rotation. Inside a differential vortex let
 // the outer material trail the centre using Foam 0.13's finite core.
 let r2=dot(local,local)/sq(.40*a.z);
 let angle=response.x*r2/(1.+r2);
 let dir=vec2f(cos(angle),sin(angle));
 let radial=local*dir.x+vec2f(-local.y,local.x)*dir.y;
 let sqCoord=local*local/sq(.155*a.z);
 let basis=sqCoord/(1.+.44*sqCoord);
 let curved=radial+.88*(bend.xy*basis.x+bend.zw*basis.y);
 // Strip stretch from microstructure by taking only the polar rotation
 // of the inverse map. Patches stretch. Newly exposed caps keep a metric
 // footprint and move around the same carrier as the larger filaments.
 let polar=normalize(vec2f(m.x+m.w,m.z-m.y));
 let fine=vec2f(dot(polar,vec2f(d.x,-d.y)),dot(polar,d.yx))+vec2f(15.1,28.2)*s;
 let st=curved*(.77+.48*s)+vec2f(47.3,19.7)*s;

 // The two gas thicknesses limit visible area. Newly stirred, cohesive
 // patches support broad films. Where they drain, expose irregular
 // contour lines cut from the same material and torn at weak necks.
 let wetness=max(fresh,.77*churn);
 let fading=(1.-wetness)*(1.-.76*cohesion);
 let tear=fading*(.46+.54*damage);
 let flank=vec2f(mlNoise(st*6.3),mlNoise(st*5.6+18.))-.5;
 let fray=vec2f(mlNoise(st*24.7+flank),mlNoise(st*29.9-17.))-.5;
 let u=st+.077*flank+.012*fray;
 let pool=mlNoise(u*4.9+3.67);
 let clump=mlNoise(u*16.6-22.);
 let mottling=mlNoise(fine*124.);
 let lace=.73*mlNoise(u*8.24-11.)+.27*clump;
 let tissue=mlNoise(u*28.6+fray*.23);
 let weak=mlNoise(st*13.4+9.7);
 let strand=abs(lace-.51+.095*(pool-.5)+.068*tear);
 let threads=abs(tissue-.50+.18*(weak-.5));
 let islands=.64*(pool-.50)+.34*(clump-.5)+.13*(mottling-.5)+.068*squeeze;
 let rank=.51*strand/(strand+.066)+.26*threads/(threads+.068);
 let neck=tear*smoothstep(.17,.75,weak+.27*(tissue-.5));
 let cover=stock+islands+.054*churn+.055*cohesion-.065*damage*(1.-wetness);
 let sheet=cover-.203-rank-.12*neck;
 let thread=cover-.268-.94*strand-2.1*threads-.29*neck;
 let cable=cover-.224-2.85*strand-.20*threads-.38*neck;
 let reserve=max(sheet,max(thread,cable));
 let density=.57+.25*pool+.28*(mottling-.5)+.11*wetness+.127*clump+.12*flank.y;
 // Use Matter Lab's round wet caps and adjoining drained borders only
 // at bubble scale. Larger voids come from the wounded sheet above.
 var cap=vec4f(.12,.5,0.,0.);
 if(px*222.<.81){
   let bubble=mlNearest(fine*222.);
   let radius=.145+.294*sq(bubble.seed);
   let l=length(bubble.v);
   let rounded=.42+.58*smoothstep(.28,.92,wetness);
   let edge=mix(bubble.edge,radius-l,rounded);
   let axis=mix(bubble.axis,bubble.v/max(.001,l),rounded);
   let rim=exp(-11.*abs(edge));
   let normal=bubble.v*(1.21+.51*fresh)+axis*.52*rim;
   cap=vec4f(edge,bubble.seed,dot(polar,normal),dot(polar,vec2f(normal.y,-normal.x)));
 }
 return FilmSample(vec4f(reserve,density,mottling,stretch),cap);
}
// Join the node supports as one implicit sheet. All positive supports
// at this position belong to the same connected component. Reconstruct
// one signed wall field *before* opening holes or shading bubble caps.
// No opacity stacking, per-node edges, winning ID or two-chart handover.
fn raftSurface(pos:vec2f,uv:vec2f,px:f32,wet:f32,drained:f32,eye:vec3f)->vec4f{
 if(wet+drained<.004){return vec4f(0.);}
 let mean=sat(wet*.48+drained*.195);
 let far=vec4f(mean,.94,0.,.183*drained);
 if(px>=.056){return far;}
 let tile=vec2i(floor((pos+vec2f(12.,7.))*4.));
 if(any(tile<vec2i(0))||any(tile>=vec2i(96,56))){return vec4f(0.);}
 let fresh=smoothstep(.028,.73,wet);
 // The two populations share one optical area. Uncorrelated patches
 // overlap less and less as the gas inventory saturates.
 let stock=sat(.53*drained+(.79-.53*drained)*wet+.018*fresh);
 let start=2u*u32(tile.y*96+tile.x);
 var support=0.;
 var sum=0.;
 var moment=0.;
 var material=vec4f(0.);
 var cell=vec4f(0.);
 var group=start;
 var count=2u;
 for(var j=0u;j<count;j++){
   let groupIDs=raftData[group];
   group++;
   if(groupIDs.x==0u){break;}
   for(var i=0u;i<8u;i++){
     let code=(groupIDs[i>>1u]>>((i&1u)*16u))&65535u;
     if(code==0u){break;}
     if(code>=32768u){
       // A 17th contributor moves the last ID to a sparse extension.
       group=26112u+2u*(code-32768u);
       count=4u;
       break;
     }
     let addr=10752u+(code-1u)*3u;
     let a=bitcast<vec4f>(raftData[addr]);
     let v=pos-a.xy;
     let w=a.w*(1.-dot(v,v)/max(1e-6,a.z*a.z));
     if(w<=.0001){continue;}
     // The union is idempotent. Adding a coincident copy contributes
     // neither extra gas nor a wider outline. Internal edges disappear.
     support=max(support,w);
     let basis=sq(w*w*w);
     let node=filmSample(addr,uv,px,wet,stock,fresh);
     material+=basis*node.field;
     moment+=basis*node.field.x*node.field.x;
     cell+=basis*node.cap;
     sum+=basis;
   }
 }
 let distant=smoothstep(.018,.056,px);
 if(support<=.0001){return far*distant;}
 let field=material/sum;
 let bubble=cell/sum;
 // A bounded smooth union pulls neighbouring walls into a common neck.
 // It vanishes for identical samples. Drainage perforates the joined
 // film once, and the same local gas inventory limits the whole shape.
 let variance=max(0.,moment/sum-field.x*field.x);
 let reserve=field.x+.85*variance*inverseSqrt(.0144+variance);
 let aa=.031+min(.23,px*field.w*14.);
 let mask=smoothstep(-aa,aa,reserve)*smoothstep(.018,.31,wet+drained)*smoothstep(0.,.19,support);
 let size=px*222.;
 var shell=0.;
 var milk=field.y;
 var alpha=mask*(.73+.22*fresh);
 if(size<.81 && mask>.002){
   let rim=1.-smoothstep(.016,.082+.41*size,abs(bubble.x));
   let cap=smoothstep(-.03-.48*size,.041+.43*size,bubble.x);
   let resolve=1.-smoothstep(.14,.81,size);
   let n=safeN(vec3f(bubble.z,1.,bubble.w));
   let mu=sat(dot(eye,n));
   let point=pow(sat(dot(reflect(-eye,n),C.sun.xyz)),86.);
   shell=resolve*(.17*rim+.18*pow(1.-mu,4.)+1.26*point);
   let clearCore=cap*(1.-rim)*bubble.y*(1.-.52*fresh);
   alpha*=mix(1.,(.32+.68*cap+.22*rim)-.53*clearCore,resolve);
   milk+=resolve*(.26*rim-.27*bubble.y+.105*dot(n,C.sun.xyz)+.14*(field.z-.5));
 }
 let film=vec4f(sat(alpha),milk,shell,sat(alpha)*drained/(.0001+drained+2.4*wet));
 return mix(film,far,distant);
}

// Tangential test harness for a flat interface.
fn raftFilm(pos:vec2f,px:f32,wet:f32,drained:f32,eye:vec3f)->vec4f{
 return raftSurface(pos,pos,px,wet,drained,eye);
}
