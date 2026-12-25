// Local coordinates in metres, integer station phase. Return a continuous
// height and its analytic gradient, rotated off the pressure lattice.
fn ridgeGrain(q:vec2f,r:vec2f,warp:vec2f)->vec3f{
 let rotM=mat2x2f(r,vec2f(-r.y,r.x));
 let t=rotM*q+warp;
 let id=vec2i(floor(t))+vec2i(rotM[1]*roadOrigin());
 let x=fract(t);
 let a=sealedHash(id);let b=sealedHash(id+vec2i(1,0));
 let c=sealedHash(id+vec2i(0,1));let d=sealedHash(id+vec2i(1,1));
 let k=x*x*(3.-2.*x);
 let ab=mix(a,b,k.x);let cd=mix(c,d,k.x);
 let grad=6.*x*(1.-x)*vec2f(mix(b-a,d-c,k.y),cd-ab);
 return vec3f(mix(ab,cd,k.y)-.5,grad*rotM);
}
// A loose stone sits partly inside the matrix. Intersect visible and
// sunward rays with the same crown instead of drawing a coloured circle.
struct GritHit{mask:f32,slope:vec2f,tone:f32,shade:f32,z:f32}
fn gritHit(p:vec2f,r:vec2f,eye:vec2f,sun:vec2f,foot:f32,bury:f32)->GritHit{
 let rate=length(r);let m=mat2x2f(r,vec2f(-r.y,r.x));
 let uv=m*p;let id=vec2i(floor(uv))+vec2i(m[1]*roadOrigin());
 let f=fract(uv);
 let axis=select(vec2i(-1),vec2i(1),f>vec2f(.5));
 let d=m*(eye/rate);let l=m*(sun/rate);
 let aa=.007+.49*foot*rate;
 var hit=GritHit();
 for(var j=0;j<4;j++){
  let ix=axis*vec2i(j&1,j>>1u);
  let a=sealedHash(id+ix);
  let rnd=fract(a*vec4f(7.,53.,103.,443.));
  let radius=.074+.187*rnd.z*rnd.z;
  let scale=vec3f(1.,1.03+.47*rnd.x,1.74+.88*rnd.w);
  let offset=f-vec2f(ix)-.22-.56*rnd.xy;
  let o=vec3f(offset,.0)*scale+vec3f(0.,0.,radius*(.07+.83*bury));
  let v=vec3f(d,1.)*scale;
  let u=vec3f(l,1.)*scale;
  let az=1./dot(v,v);
  let t=-dot(v,o)*az;
  let close=o+v*max(0.,t);
  let sd=radius-length(close);
  let cov=smoothstep(-aa,aa,sd);
  let h=max(.00001,t+sqrt(max(0.,t*t+(radius*radius-dot(o,o))*az)));
  if(cov>0.&&h>hit.z){
   let g=(o+v*h)*scale;
   let facet=vec2f(rnd.y-.5,rnd.w-.5);
   let n=g.xy/max(.064,g.z)+.31*facet;
   hit.mask=cov;hit.z=h;
   hit.slope=(n*(1./rate))*m;
   hit.tone=rnd.w;
  }
  let ray=o+u*max(0.,-dot(o,u)/dot(u,u));
  let rim=1.-smoothstep(radius*.94,radius+.049+aa,length(o));
  let shade=1.-smoothstep(radius-.03-aa,radius+.024+aa,length(ray));
  hit.shade=max(hit.shade,.27*rim+.48*shade);
 }
 return hit;
}
