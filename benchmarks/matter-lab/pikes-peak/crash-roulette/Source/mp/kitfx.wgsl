// The high bits still identify the current kit. The fraction contains the
// outgoing livery and elapsed simulation time, including replay pauses.
fn vinylAge()->f32{return fract(fract(C.grid.x)*8.)*2.;}
fn vinylFrom()->i32{return i32(fract(C.grid.x)*8.)-1;}
fn vinylTime(p:vec3f)->f32{
 return .11*(2.58-p.z+.123*p.y+.022*sin(11.*p.x+3.*p.z)+.014*sin(31.*p.y));
}
@group(1) @binding(0) var<storage,read> vinylPose:array<f32>;
fn vinylPoint(index:f32)->vec3f{
 let i=u32(index)*10u;
 return vec3f(vinylPose[i],vinylPose[i+1u],vinylPose[i+2u]);
}
fn vinylTurn(p:vec3f,n:vec3f,a:f32)->vec3f{
 let c=cos(a);
 return c*p+sin(a)*cross(n,p)+(1.-c)*n*dot(n,p);
}
fn vinylToss(c:vec3f,n:vec3f,r:f32,t:f32)->vec3f{
 let u=r*6.283;
 let wind=vec3f(.52*sin(9.*t+u)+.22*cos(17.*t+u),.35*sin(13.*t+2.*u),.31*cos(11.*t+u))*t;
 let drag=t*t/(.16+t);
 let v=clamp(C.extra.y,-18.,43.);
 let slip=1.6+.52*v;
 let spread=sign(c.x+.0001)*(.58+1.41*r);
 return c+wind+n*(.24+.27*r)*(1.-exp(-7.*t))+vec3f(spread*t,(1.9+1.2*fract(r*7.32)-1.68*t)*t,-slip*drag);
}
fn vinylLocal(p:vec3f)->vec3f{
 return C.body.xyz-C.eye.xyz+mat3x3f(C.bx.xyz,C.by.xyz,C.bz.xyz)*p;
}
@vertex fn vinylVS(i:WIn)->V{
 let r=i.a.z;
 let a=vinylAge()-i.a.w;
 let s=vinylAge()-vinylTime(i.p);
 let t=max(0.,mix(s,a,smoothstep(0.,.108,a)));
 let u=t/(.384+.46*r);
 let pivot=vinylPoint(i.a.y);
 let rel=vinylPoint(i.a.x)-pivot;
 if(a<-.13||u>1.14||dot(rel,rel)>1.21||dot(pivot,pivot)<.001||dot(pivot,pivot)>10.){
  return V(vec4f(0.,0.,-1.,1.),vec3f(0.),i.p,vec4f(2.,-1.,0.,0.));
 }
 let n=i.n;
 let f=select(vec3f(0.,0.,1.),vec3f(0.,1.,0.),abs(n.z)>.89);
 let side=normalize(cross(f,n));
 let tangent=normalize(cross(n,side));
 let d=dot(rel,tangent);
 let y=dot(rel,side);
 let flutter=sin(13.*d+4.*y+6.28*r+t*25.);
 let ease=smoothstep(0.,.12,t);
 var q=rel+ease*n*(.037*flutter+.016*sin(19.*y-7.*t)+.13*d);
 q=vinylTurn(q,side,ease*(.72+.46*flutter)+t*(3.+8.*r));
 q=vinylTurn(q,tangent,(r-.5)*26.*t);
 q=vinylTurn(q,n,3.*t*sin(r*6.283));
 let shrink=(1.-.33*smoothstep(.01,.35,u))*(1.-smoothstep(.47,1.05,u));
 let p=vinylLocal(vinylToss(pivot,n,r,t)+q*shrink+.004*n);
 return V(relativeClip(p),p,i.p,vec4f(u,s,r,0.));
}
@fragment fn vinylFS(i:V)->@location(0) vec4f{
 let q=i.n.xz+i.n.y*vec2f(.53,.79);
 let u=i.a.x+.28*(noise(q*23.)-.5)+.14*(noise(q*53.)-.5);
 let n=normalize(cross(dpdx(i.p),dpdy(i.p))+vec3f(1e-8));
 let eye=normalize(-i.p);
 let col=rrVinyl(i.n,vinylFrom());
 if(i.a.y<.0001||u>.965){discard;}
 let edge=pow(sat(1.-abs(dot(n,eye))),3.);
 let shine=pow(abs(dot(n,normalize(C.sun.xyz+eye))),18.);
 let lit=col*(.39+.91*abs(dot(n,C.sun.xyz)))+.025+edge*.39+C.beam.xyz*shine*.72;
 let burn=max(smoothstep(.39,.93,u),1.-smoothstep(.0,.038,i.a.y));
 return vec4f(mix(lit,vec3f(4.3,1.12,.086),burn)+vec3f(3.,3.,2.)*pow(burn,4.),0.);
}
@vertex fn vinylFireVS(i:WIn,@builtin(vertex_index) id:u32)->SkyV{
 let r=i.a.z;
 let j=f32(id/6u);
 let rnd=hash2(vec2f(r*165.,j));
 let a=vinylAge()-i.a.w;
 let life=.384+.46*r;
 let start=select(.33+.44*rnd,.012,j<2.);
 let t=a/life-start;
 let pivot=vinylPoint(i.a.y);
 if(t<0.||t>.55||dot(pivot,pivot)<.001||dot(pivot,pivot)>10.){return SkyV(vec4f(0.,0.,-1.,1.),vec2f(2.));}
 let v=vec3f((rnd-.5)*2.,.55+fract(rnd*59.),-2.-.21*clamp(C.extra.y,0.,45.));
 let p=vinylToss(pivot,i.n,r,life*start)+t*v+vec3f(.12*sin(29.*rnd),.093*sin(13.*j),.2*cos(23.*rnd));
 var uv=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(-1,-1),vec2f(1,1),vec2f(-1,1));
 let h=uv[id%6u];
 let radius=(.033+.046*rnd)*smoothstep(.0,.035,t)*(1.-smoothstep(.05,.55,t));
 let rel=vinylLocal(p)+radius*(C.right.xyz*h.x+C.up.xyz*h.y);
 return SkyV(relativeClip(rel),h);
}
@fragment fn vinylFireFS(i:SkyV)->@location(0) vec4f{
 let r=dot(i.uv,i.uv);
 let hot=exp(-r*31.);
 return vec4f(vec3f(2.2,.41,.035)+hot*vec3f(6.,5.,3.),min(1.,.58*exp(-r*4.)+hot));
}
