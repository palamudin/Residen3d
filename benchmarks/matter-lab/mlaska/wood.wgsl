// Near wood. Each projected quad bounds two wind-deformed endpoint
// spheres. The depth buffer receives a hit on their tapered convex hull.
// Keep the same endpoint positions at every joint, including root flares.
@group(0) @binding(31) var rind:texture_2d<f32>;
struct WoodRay {
 @builtin(position) clip:vec4f,
 @location(0) plane:vec2f,
 @location(1) @interpolate(flat) a:vec4f,
 @location(2) @interpolate(flat) b:vec4f,
 @location(3) @interpolate(flat) shiftA:vec3f,
 @location(4) @interpolate(flat) shiftB:vec3f,
 @location(5) @interpolate(flat) main:f32,
}
fn woodProject(x:vec3f,r:f32)->vec3f{
 let q=x-C.eye.xyz;
 let z=dot(q,C.fwd.xyz);
 let uv=vec2f(dot(q,C.right.xyz),dot(q,C.up.xyz))/max(.038,z);
 return vec3f(uv,r*sqrt(1.+dot(uv,uv))/max(.038,z-r));
}
@vertex fn woodVertex(@location(0)a:vec4f,@location(1)b:vec4f,@location(2)stem:vec4f,@builtin(vertex_index)id:u32)->WoodRay{
 var out:WoodRay;
 let span=distance(a.xyz,b.xyz);
 let mid=.5*(a.xyz+b.xyz)-C.eye.xyz;
 let bound=.5*span+max(a.w,b.w)+.83;
 // Reject whole segments before doing wind or building the oriented proxy.
 let extent=vec2f(C.right.w,C.up.w);
 let lateral=abs(vec2f(dot(mid,C.right.xyz),dot(mid,C.up.xyz)));
 let depth=dot(mid,C.fwd.xyz);
 let bounds=sqrt(1.+extent*extent);
 if(dot(mid,mid)>sq(27.+bound)||depth< -bound||any(lateral>depth*extent+bound*bounds)){
  out.clip=vec4f(2.,2.,2.,1.);
  return out;
 }
 out.main=stem.y;
 out.shiftA=breezeAt(a.xyz)*smoothstep(.22,7.5,a.y-stem.x);
 out.shiftB=breezeAt(b.xyz)*smoothstep(.22,7.5,b.y-stem.x);
 out.a=vec4f(a.xyz+out.shiftA,a.w);
 out.b=vec4f(b.xyz+out.shiftB,b.w);
 let ca=woodProject(out.a.xyz,a.w+.002);
 let cb=woodProject(out.b.xyz,b.w+.002);
 let dv=cb.xy-ca.xy;
 let across=select(vec2f(1.,0.),dv*inverseSqrt(max(.00000001,dot(dv,dv))),dot(dv,dv)>.00000001);
 let side=vec2f(-across.y,across.x);
 let q=corner(id);
 var film=mix(ca.xy,cb.xy,q.x)+(across*(2.*q.x-1.)+side*(2.*q.y-1.))*max(ca.z,cb.z);
 // Cover the frustum while the camera crosses an end sphere.
 if(dot(out.a.xyz-C.eye.xyz,C.fwd.xyz)<a.w+.04||dot(out.b.xyz-C.eye.xyz,C.fwd.xyz)<b.w+.04){
  let deltaA=out.a.xyz-C.eye.xyz;
  let deltaB=out.b.xyz-C.eye.xyz;
  let caXY=vec2f(dot(deltaA,C.right.xyz),dot(deltaA,C.up.xyz));
  let cbXY=vec2f(dot(deltaB,C.right.xyz),dot(deltaB,C.up.xyz));
  let da=dot(deltaA,C.fwd.xyz);
  let db=dot(deltaB,C.fwd.xyz);
  let edgeA=extent*da+bounds*(a.w+.002);
  let edgeB=extent*db+bounds*(b.w+.002);
  if(max(da+a.w,db+b.w)<.038||any((caXY>edgeA)&(cbXY>edgeB))||any((-caXY>edgeA)&(-cbXY>edgeB))){
   out.clip=vec4f(2.,2.,2.,1.);
   return out;
  }
  film=(q*2.-1.)*extent;
 }
 out.plane=film;
 out.clip=vec4f(film/extent,.001,1.);
 return out;
}
// Exact signed distance, including the spherical portions where the
// orthogonal foot lies outside the tapered flank.
fn woodyDistance(r:vec3f,n:vec3f,h:f32,k:vec2f,radii:vec2f)->f32{
 let y=dot(r,n);
 let x=length(r-n*y);
 let f=k.x*y-k.y*x;
 if(f<0.){return length(r)-radii.x;}
 if(f>k.x*h){return length(r-h*n)-radii.y;}
 return k.x*x+k.y*y-radii.x;
}
// Solve the zero of woodyDistance directly. Both entire end balls belong
// to the convex hull, including the narrow crescent at a grazing joint.
// Rebase each ray near its closest point for stable float32 discriminants.
fn woodBall(o:vec3f,v:vec3f,r:f32)->f32{
 let a=-dot(o,v);
 let q=o+a*v;
 let disc=r*r-dot(q,q);
 return select(1e4,a-sqrt(max(0.,disc)),disc>=0.);
}
fn woodEntry(eye:vec3f,v:vec3f,n:vec3f,h:f32,k:vec2f,r:vec2f,near:f32)->f32{
 let shift=-dot(eye,v);
 let o=eye+shift*v;
 let c=k.x*k.x;
 let b=dot(n,o)-r.x*k.y;
 let d=dot(n,v);
 var hit=min(woodBall(o,v,r.x),woodBall(o-h*n,v,r.y));
 let A=c-d*d;
 let B=c*dot(o,v)-b*d;
 let D=c*(dot(o,o)-r.x*r.x)-b*b;
 let disc=B*B-A*D;
 if(disc>=0.){
  let rad=sqrt(disc);
  // Rationalize the smaller root if a ray grazes a cone generator.
  let t=select((-B-rad)/select(A,1.,A==0.),D/max(1e-12,-B+rad),B<0.);
  let y=b+t*d;
  if(y>=-1e-6&&y<=c*h+1e-6){hit=min(hit,t);}
 }
 if(shift+hit>=near){return shift+hit;}
 return select(1e4,near,woodyDistance(eye+v*near,n,h,k,r)<=0.);
}
@fragment fn woodPixel(i:WoodRay)->Solid{
 let rd=safeN(C.fwd.xyz+C.right.xyz*i.plane.x+C.up.xyz*i.plane.y);
 let ab=i.b.xyz-i.a.xyz;
 let h=max(.00001,length(ab));
 let axis=ab/h;
 let taper=clamp((i.a.w-i.b.w)/h,-.998,.998);
 let k=vec2f(sqrt(1.-sq(taper)),taper);
 let radii=vec2f(i.a.w,i.b.w);
 let eye=C.eye.xyz-i.a.xyz;
 let near=.038/max(.00001,dot(rd,C.fwd.xyz));
 let t=woodEntry(eye,rd,axis,h,k,radii,near);
 if(t>27.){discard;}
 let p=C.eye.xyz+rd*t;
 if(C.fwd.w>.5&&p.y<.013){discard;}
 let rel=p-i.a.xyz;
 let along=dot(axis,rel);
 let radial=rel-along*axis;
 let f=k.x*along-k.y*length(radial);
 let ratio=sat(f/(k.x*h));
 let n=safeN(rel-ratio*ab);
 // World-oriented projections are shared across all sections of a trunk.
 // On a branch the local up axis follows the grain. Remove flex before
 // sampling so growth ridges stay attached when the wind changes.
 let rest=p-mix(i.shiftA,i.shiftB,ratio);
 let up=select(axis,vec3f(0.,1.,0.),i.main>.5);
 let guide=select(vec3f(0.,1.,0.),vec3f(-.167,0.,.986),abs(up.y)>.78);
 let ex=safeN(cross(up,guide));
 let ey=cross(ex,up);
 let coord=vec3f(dot(rest,ex),dot(rest,up),dot(rest,ey));
 let weights=smoothstep(.42,.86,abs(dot(n,ex)));
 let lod=clamp(log2(max(.006,select(1820.,910.,PHONE)*C.up.w*t/C.opt.y)),0.,9.);
 let knots=textureSampleLevel(tiles,sm,vec2f(coord.x-.38*coord.z,coord.y)*.67,0,lod);
 let twist=(knots.xz-.5)*vec2f(.046,.097);
 let u=vec2f(coord.x+.035*coord.z,coord.y)+twist;
 let w=vec2f(coord.z-.036*coord.x,coord.y)-twist;
 var ra=textureSampleLevel(rind,sm,u,lod);
 var rb=textureSampleLevel(rind,sm,w,lod);
 var bark=mix(ra,rb,weights);
 let incidence=sat(dot(n,-rd));
 let reach=(1.-smoothstep(3.5,9.,t))*smoothstep(.056,.138,mix(radii.x,radii.y,ratio));
 let relief=.0095*reach*smoothstep(.10,.42,incidence)/max(.35,incidence);
 let offset=vec3f(dot(rd,ex),dot(rd,up),dot(rd,ey))*relief;
 var contact=0.;
 var reliefDepth=1.-bark.b;
 if(relief>.00001){
  // Fixed cost local relief intersection: damped prediction then
  // correction. Fissures self-shade against the sun-facing ridge.
  let a=textureSampleLevel(rind,sm,u+offset.xy*reliefDepth,lod);
  let b=textureSampleLevel(rind,sm,w+offset.zy*reliefDepth,lod);
  reliefDepth=mix(reliefDepth,1.-mix(a.b,b.b,weights),.69);
  let uv=u+offset.xy*reliefDepth;
  let wz=w+offset.zy*reliefDepth;
  ra=textureSampleLevel(rind,sm,uv,lod);
  rb=textureSampleLevel(rind,sm,wz,lod);
  bark=mix(ra,rb,weights);
  let sun=vec3f(dot(C.sun.xyz,ex),dot(C.sun.xyz,up),dot(C.sun.xyz,ey));
  let horizon=mix(textureSampleLevel(rind,sm,uv+.0045*sun.xy,lod).b,
                  textureSampleLevel(rind,sm,wz+.0045*sun.zy,lod).b,weights);
  contact=smoothstep(.03,.245,horizon-bark.b-.35*sat(dot(n,C.sun.xyz)))*reach;
 }
 let crack=smoothstep(.08,.57,bark.b);
 let exposed=smoothstep(.39,.76,bark.a);
 var pigment=mix(vec3f(.171,.12,.079),vec3f(.489,.356,.235),crack);
 pigment*=.673+.71*bark.a;
 pigment=mix(pigment,vec3f(.462,.456,.404)*(.63+.61*bark.b),exposed*.72);
 let grain=ex*(ra.x-.5)*(1.-weights)+ey*(rb.x-.5)*weights+up*(bark.y-.5);
 let N=safeN(n+(grain-n*dot(n,grain))*2.12);
 let wet=sat(C.met.w*(.65+.28*N.y));
 let frost=C.climate.x*smoothstep(.33,.79,N.y);
 let base=mix(pigment*pigment*(1.-.29*wet),vec3f(.68,.76,.82),frost);
 let gi=diffuseGI(p,N);
 let sky=(C.fill.rgb*(.76+.25*N.y)*(.41+.59*gi.w)+gi.rgb)*(.53+.47*crack);
 let key=C.beam.rgb*lightAt(p+n*.014)*(1.-.72*contact);
 let light=sky+key*sat(dot(N,C.sun.xyz))+campLamp(p);
 let lit=base*light+key*ggx(N,-rd,mix(.81,.32,wet),vec3f(.029));
 let z=t+relief*reliefDepth;
 let clip=project(C.eye.xyz+rd*z);
 return Solid(vec4f(hazePath(lit,z,rd),z),sat(clip.z/clip.w));
}
