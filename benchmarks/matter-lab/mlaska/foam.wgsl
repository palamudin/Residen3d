// Surface optics for Mlaska. mlNearest and mlSpectral come directly from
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
 let d=pos-a.xy;
 let local=vec2f(dot(d,m.xy),dot(d,m.zw));
 let stretch=sqrt(max(1.,max(dot(m.xy,m.xy),dot(m.zw,m.zw))));
 let s=history.x;
 let age=history.y;
 let squeeze=history.z;
 // Additional curl is strongest inside a recirculating eddy. Rotation,
 // extension and the large-scale turn are integrated by the worker.
 let swirl=history.w*.38*(1.-dot(d,d)/sq(a.z));
 let st=(local+vec2f(-local.y,local.x)*swirl)*(.79+.48*s)+vec2f(47.3,19.7)*s;
 let flank=vec2f(mlNoise(st*6.3),mlNoise(st*5.6+18.))-.5;
 let fray=vec2f(mlNoise(st*24.7+flank),mlNoise(st*29.9-17.))-.5;
 let u=st+.078*flank+.015*fray;
 let pool=mlNoise(u*4.9+3.67);
 let clump=mlNoise(u*16.6-22.);
 let mottling=mlNoise(st*97.+fray);
 let young=1.-smoothstep(.08,.79,age);
 // Larger voids first. A subordinate population perforates the walls
 // unevenly. Vary the sizes and rupture rank in the material frame.
 let holes=mlNearest(u*7.56);
 let pores=mlNearest(vec2f(.8*u.x-.6*u.y,.6*u.x+.8*u.y)*32.63+fray*.19);
 let rank=holes.edge/(.62+.72*holes.seed);
 let sub=pores.edge/(.65+.82*pores.seed);
 let tuft=.48*(pool-.5)+.29*(clump-.5)+.155*(mottling-.5)+.071*squeeze;
 let air=stock+tuft+.055*young*wet;
 let large=rank/(.205+rank);
 let small=sub/(.127+sub);
 // Low joint ranks survive in ramified rims. Separate weak junctions
 // break first when the backwash dilates a patch.
 let threshold=.102+.51*large+.34*small+.085*holes.seed+.046*pores.seed;
 let junction=min((.052-sub)*2.1,(air-.42*large-.357)*.53);
 let reserve=max(air-threshold,junction);
 let density=.58+.27*pool+.19*(mottling-.5)+.094*fresh+.137*clump+.10*flank.y;
 var cap=vec4f(.12,.5,0.,0.);
 if(px*155.<.81){
   let bubble=mlNearest((st+.0047*fray)*155.);
   let radius=.203+.283*bubble.seed;
   let edge=mix(min(bubble.edge,radius-length(bubble.v)),bubble.edge,smoothstep(.22,.88,air));
   let rim=1.-smoothstep(.016,.082+.41*px*stretch*155.,abs(edge));
   let normal=bubble.v*(1.21+.41*fresh)+bubble.axis*.38*rim;
   cap=vec4f(edge,bubble.seed,dot(m.xz,normal),dot(m.yw,normal));
 }
 return FilmSample(vec4f(reserve,density,mottling,stretch),cap);
}
// Join the node supports as one implicit sheet. All positive supports
// at this position belong to the same connected component. Reconstruct
// one signed wall field *before* opening holes or shading bubble caps.
// No opacity stacking, per-node edges, winning ID or two-chart handover.
fn raftFilm(pos:vec2f,px:f32,wet:f32,drained:f32,eye:vec3f)->vec4f{
 if(wet+drained<.004){return vec4f(0.);}
 let mean=sat(wet*.92+drained*.183);
 let far=vec4f(mean,.94,0.,.183*drained);
 if(px>=.056){return far;}
 let tile=vec2i(floor((pos+vec2f(12.,7.))*4.));
 if(any(tile<vec2i(0))||any(tile>=vec2i(96,56))){return vec4f(0.);}
 let fresh=smoothstep(.028,.73,wet);
 let stock=sat(.604*drained+wet*(.73-.338*fresh)+.096*fresh);
 let start=2u*u32(tile.y*96+tile.x);
 var support=0.;
 var sum=0.;
 var moment=0.;
 var material=vec4f(0.);
 var cell=vec4f(0.);
 for(var j=0u;j<2u;j++){
   let groupIDs=raftData[start+j];
   if(groupIDs.x==0u){break;}
   for(var i=0u;i<8u;i++){
     let code=(groupIDs[i>>1u]>>((i&1u)*16u))&65535u;
     if(code==0u){break;}
     let addr=10752u+(code-1u)*3u;
     let a=bitcast<vec4f>(raftData[addr]);
     let v=pos-a.xy;
     let w=a.w*(1.-dot(v,v)/max(1e-6,a.z*a.z));
     if(w<=.0001){continue;}
     // The union is idempotent. Adding a coincident copy contributes
     // neither extra gas nor a wider outline. Internal edges disappear.
     support=max(support,w);
     let basis=sq(w*w*w);
     let node=filmSample(addr,pos,px,wet,stock,fresh);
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
 let aa=.039+min(.27,px*field.w*19.);
 let mask=smoothstep(-aa,aa,reserve)*smoothstep(.018,.31,wet+drained)*smoothstep(0.,.19,support);
 let size=px*field.w*155.;
 var shell=0.;
 var milk=field.y;
 var alpha=mask*(.87+.11*fresh);
 if(size<.81 && mask>.002){
   let rim=1.-smoothstep(.016,.082+.41*size,abs(bubble.x));
   let cap=smoothstep(-.03-.48*size,.041+.43*size,bubble.x);
   let resolve=1.-smoothstep(.14,.81,size);
   let n=safeN(vec3f(bubble.z,1.,bubble.w));
   let mu=sat(dot(eye,n));
   let light=mlSpectral(152.+281.*bubble.y,mu);
   let point=pow(sat(dot(reflect(-eye,n),C.sun.xyz)),86.);
   shell=resolve*(.29*rim+.24*pow(1.-mu,4.)+1.26*point)*(.87+.13*light.g);
   let clearCore=cap*(1.-rim)*bubble.y*(1.-.52*fresh);
   alpha*=mix(1.,(.32+.68*cap+.22*rim)-.53*clearCore,resolve);
   milk+=resolve*(.38*rim-.29*bubble.y+.105*dot(n,C.sun.xyz)+.14*(field.z-.5));
 }
 let film=vec4f(sat(alpha),milk,shell,sat(alpha)*drained/(.0001+drained+2.4*wet));
 return mix(film,far,distant);
}
