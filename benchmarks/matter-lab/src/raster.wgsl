struct Camera { right:vec4f, up:vec4f, view:vec4f, viewport:vec4f, options:vec4f, light:vec4f, halfDir:vec4f, spare:vec4f }
struct Body { p:vec4f,q:vec4f,info:vec4f,restCoord:vec4f }
@group(0) @binding(0) var<uniform> eye:Camera;
@group(0) @binding(1) var<storage,read> bodies:array<Body>;
@group(0) @binding(2) var<storage,read> grainVolume:array<f32>;
@group(0) @binding(3) var<storage,read> shadows:array<f32>;
fn sat(x:f32)->f32{return clamp(x,0.0,1.0);}
fn easeOut(x:f32)->f32{return smoothstep(0.0,1.0,x);}
fn rotate(q:vec4f,v:vec3f)->vec3f{let t=2.0*cross(q.xyz,v);return v+t*q.w+cross(q.xyz,t);}
struct Varyings{
 @builtin(position) p:vec4f,
 @location(0) restCoord:vec3f,
 @location(1) n:vec4f,
 @location(2) info:vec4f,
 @location(3) tint:f32
}
@vertex fn mesh(@location(0) point:vec4f,@location(1) normal:vec4f)->Varyings{
 let id=u32(point.w);
 let b=bodies[id];
 let P=rotate(b.q,point.xyz)*b.p.w+b.p.xyz;
 let off=vec2f(eye.viewport.z,eye.viewport.y-eye.viewport.w);
 let screen=(vec2f(dot(P,eye.right.xyz),dot(P,eye.up.xyz))*eye.right.w+off)*2.0/eye.viewport.xy-vec2f(1);
 var o:Varyings;
 o.p=vec4f(screen,.5-dot(P,eye.view.xyz)*.003,1);
 if((eye.options.z>0&&normal.w> -2.5&&b.restCoord.z>0)||(eye.options.w>0&&normal.w< -2.5)){o.p=vec4f(0,0,3,1);}
 o.restCoord=b.restCoord.xyz+point.xyz;o.n=vec4f(rotate(b.q,normal.xyz),normal.w);o.tint=b.restCoord.w;o.info=b.info;
 if(eye.options.x==4){o.info.w=b.p.w*b.p.w*b.p.w-1.0;}
 return o;
}
@vertex fn quad(@builtin(vertex_index)i:u32)->@builtin(position) vec4f{
 return vec4f(f32(i&1u)*4.0-1.0,f32(i>>1u)*4.0-1.0,.999,1.0);
}
// OPTICAL_KERNEL
@fragment fn solid(i:Varyings)->@location(0) vec4f{return vec4f(optics(i.restCoord,i.n.xyz,i.info,i.tint,i.n.w),1.0);}
@fragment fn floorFrag(@builtin(position)p:vec4f)->@location(0) vec4f{return vec4f(environment(p.x,p.y),1.0);}
