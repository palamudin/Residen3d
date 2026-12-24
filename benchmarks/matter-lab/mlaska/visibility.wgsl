// Half-resolution visibility. Modes share reconstructed world positions.
// Small scale SAO, three-band SAO, paired cosine horizon integration and
// finite-thickness sectors all estimate one term, never multiplied together.
@group(0) @binding(20) var visibility:texture_2d<f32>;
fn pixelDir(p:vec2i)->vec3f{
 let q=2.*(vec2f(p)+.5)/C.opt.xy-1.;
 return normalize(C.fwd.xyz+q.x*C.right.w*C.right.xyz-q.y*C.up.w*C.up.xyz);
}
fn point(p:vec2i,lim:vec2i)->vec3f{
 let q=clamp(p,vec2i(0),lim);
 return pixelDir(q)*textureLoad(painted,q,0).a;
}
fn edgeNormal(p:vec2i,x:vec3f,lim:vec2i,r:vec3f)->vec4f{
 let l=x-point(p-vec2i(1,0),lim);let u=x-point(p-vec2i(0,1),lim);
 let a=point(p+vec2i(1,0),lim)-x;let b=point(p+vec2i(0,1),lim)-x;
 let dx=select(a,l,dot(l,l)<dot(a,a));
 let dy=select(b,u,dot(u,u)<dot(b,b));
 let n=safeN(cross(dx,dy));
 // A resolved MSAA edge can land between a grass tip and the ground.
 // Test the best neighbours on both axes against one pixel in metres.
 let span=max(.001,2.*length(x)*C.up.w/C.opt.y);
 let uncertain=smoothstep(sq(.002+3.*span),sq(.008+11.*span),max(dot(dx,dx),dot(dy,dy)));
 return vec4f(select(n,-n,dot(n,r)>0.),1.-.54*uncertain);
}
// Integral of cos(theta-angle)*sin(theta). Theta is measured from the eye.
fn arc(theta:f32,angle:f32)->f32{
 return (cos(angle)-cos(2.*theta-angle)+2.*theta*sin(angle))*.25;
}
fn rangeBits(lo:f32,hi:f32)->u32{
 let low=u32(round(sat(lo)*32.));let high=u32(round(sat(hi)*32.));
 if(high<=low||low==32u){return 0u;}
 return (0xffffffffu<<low)&(0xffffffffu>>(32u-high));
}
@fragment fn occlusion(in:SkyV)->@location(0) vec4f{
 let which=i32(C.quality.x);
 let i=vec2i(in.clip.xy)*2;
 let lim=vec2i(C.opt.xy)-1;
 let center=textureLoad(painted,i,0);
 if(which==0||center.a>192.){return vec4f(0.);}
 let dir=pixelDir(i);let p=dir*center.a;
 let receiver=edgeNormal(i,p,lim,dir);
 let n=receiver.xyz;
 let projected=C.opt.y/(2.*C.up.w*max(.001,center.a));
 let radius=clamp(.41+center.a*.047,.12,3.7);
 let angle=fract(52.982*fract(dot(in.clip.xy,vec2f(.06711056,.00583715))))*.69;
 if(which==5){return diskAO(i,p,n,lim,radius,projected,angle)*receiver.w;}
 let count=select(2,3,C.opts.x>.5);
 let steps=select(4,6,C.opts.x>.5);
 var total=0.;var weights=0.;var transfer=vec3f(0.);
 for(var slice=0;slice<count;slice++){
  let a=PI*(angle+f32(slice))/f32(count);
  let axis=vec2f(cos(a),sin(a));
  let plane=C.right.xyz*axis.x-C.up.xyz*axis.y;
  let tangent=safeN(plane-dir*dot(plane,dir));
  for(var side=0;side<2;side++){
   let k=select(-1.,1.,side==1);
   let sn=dot(k*tangent,n);let vn=max(.001,-dot(dir,n));
   let slope=atan2(sn,vn);
   let bound=slope+PI*.5;
   let maxArc=max(1e-6,arc(bound,slope));
   let weight=maxArc*length(vec2f(sn,vn));
   var horizon=bound;var sectors=0u;var obscurance=0.;
   var bands=vec3f(0.);var radiance=vec3f(0.);
   for(var j=0;j<steps;j++){
    // Keep one tap within a few pixels of the root at close range.
    let t=(f32(j)+.51+.30*f32(j)/f32(steps-1))/f32(steps);
    let pixels=1.+t*t*min(82.,projected*radius);
    let pix=i+vec2i(round(axis*k*pixels));
    if(any(pix<vec2i(0))||any(pix>lim)){continue;}
    let other=textureLoad(painted,pix,0);
    let delta=pixelDir(pix)*other.a-p;
    let len=length(delta);
    if(len>=radius||len<.0005){continue;}
    let w=1.-sq(len/radius);
    let cosine=sat(dot(n,delta)/len-.063);
    if(cosine<=0.){continue;}
    if(which==1){obscurance+=cosine*w;continue;}
    if(which==3){
     let idx=min(2,j*3/steps);
     bands[idx]=max(bands[idx],cosine*w);continue;
    }
    let along=max(.00001,dot(delta,tangent)*k);
    let z=-dot(delta,dir);
    let front=min(bound,atan2(along,z)+.036);
    if(which==2){horizon=min(horizon,mix(bound,front,w));continue;}
    // Finite angular extent avoids filling the gaps behind thin geometry.
    let rear=min(bound,atan2(along,z-(.036+.072*radius+len*.29)));
    let lo=arc(front,slope)/maxArc;
    let hi=arc(rear,slope)/maxArc;
    let bits=rangeBits(lo,mix(lo,hi,w));
    let unseen=bits&(~sectors);
    sectors|=bits;
    radiance+=min(vec3f(1.45),other.rgb)*f32(countOneBits(unseen))/32.;
   }
   var occ=obscurance*1.65/f32(steps);
   if(which==2){occ=1.-arc(horizon,slope)/maxArc;}
   if(which==3){occ=dot(bands,vec3f(.52,.40,.31));}
   if(which==4){occ=f32(countOneBits(sectors))/32.;}
   total+=sat(occ)*weight;weights+=weight;
   transfer+=radiance*weight;
  }
 }
 return vec4f(transfer,total)*(receiver.w/max(weights,.001));
}
fn resolveAO(uv:vec2f,d:f32)->vec4f{
 // Half-res visibility samples sit on even pixels. A quadratic kernel
 // gives even and odd pixels comparable support. Weight by depth before
 // mixing both obscurance and bounced light. No frame history is needed.
 // Snap at the pixel centre before halving. Round-off at exact half-grid
 // boundaries otherwise drops an outer tap on some non-power-of-two rows.
 let coord=floor(uv*C.opt.xy)*.5;
 let at=vec2i(floor(coord));let blend=fract(coord);
 let maxPos=vec2i(textureDimensions(visibility))-1;
 let invSigma=1./(.016+min(.14,d*.011)+2.8*d*C.up.w/C.opt.y);
 var sum=vec4f(0.);var weight=0.;
 for(var j=0;j<9;j++){
  let k=vec2i(j%3-1,j/3-1);
  let i=clamp(at+k,vec2i(0),maxPos);
  let z=textureLoad(painted,i*2,0).a;
  let delta=vec2f(k)-blend;
  let kernel=max(vec2f(0.),1.61-delta*delta);
  let w=kernel.x*kernel.y/(1.+sq((d-z)*invSigma));
  sum+=textureLoad(visibility,i,0)*w;
  weight+=w;
 }
 // Lone taps on leaf silhouettes should not imprint a dark square.
 return sum/max(3.35,weight);
}
// Independent circular-occluder experiment. Approximate nearby depth samples
// by facing disks. The hit test below is the ray vs disk cone in angular form.
// Trace cosine directions once, counting only newly covered rays per sample.
fn diskAO(i:vec2i,p:vec3f,n:vec3f,lim:vec2i,radius:f32,projected:f32,angle:f32)->vec4f{
 var mask=0u;var total=vec3f(0.);
 let N=select(12,24,C.opts.x>.5);
 let M=select(12,20,C.opts.x>.5);
 let u=normalize(cross(select(vec3f(0,1,0),vec3f(1,0,0),abs(n.y)>.9),n));
 let v=cross(n,u);
 var rays:array<vec3f,24>;
 for(var j=0;j<N;j++){
  let a=f32(j)*2.399963+angle*6.28;
  let r=(f32(j)+.5)/f32(N);
  rays[j]=sqrt(r)*(cos(a)*u+sin(a)*v)+sqrt(1.-r)*n;
 }
 let limit=min(72.,radius*projected);
 for(var k=0;k<M;k++){
  let t=(f32(k)+.9)/f32(M);
  let a=f32(k)*2.399963+angle*3.14;
  let reach=t*t*limit+1.;
  let pix=i+vec2i(round(reach*vec2f(cos(a),sin(a))));
  if(any(pix<vec2i(0))||any(pix>lim)){continue;}
  let q=textureLoad(painted,pix,0);
  let delta=pixelDir(pix)*q.a-p;
  let l=length(delta);
  if(l>=radius||l<.001||dot(n,delta)<.044*l){continue;}
  let r=min(.86*l,(.57+.72*reach)/projected)*(1.-sq(l/radius));
  let cosTheta=inverseSqrt(1.+sq(r/l));
  let axis=delta/l;
  var hits=0u;
  for(var j=0;j<N;j++){
   if(dot(axis,rays[j])>cosTheta){hits|=1u<<u32(j);}
  }
  total+=f32(countOneBits(hits&(~mask)))*min(vec3f(1.35),q.rgb);
  mask|=hits;
 }
 return vec4f(total,f32(countOneBits(mask)))/f32(N);
}
