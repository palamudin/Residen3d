struct Rig {right:vec4f,up:vec4f,view:vec4f,port:vec4f,key:vec4f,halfway:vec4f,color:vec4f,settings:vec4f,control:vec4f,extra:vec4f,spare:array<vec4f,6>}
struct Field {state:vec4f,slope:vec4f}
@group(0) @binding(0) var<uniform> rig:Rig;
@group(0) @binding(1) var<storage,read> field:array<Field>;
@group(0) @binding(2) var<storage,read> detail:array<vec4f>;
@group(0) @binding(3) var<storage,read> light:array<f32>;
fn sat(x:f32)->f32{return clamp(x,0.0,1.0);}
fn square(x:f32)->f32{return x*x;}
fn ease(x:f32)->f32{let y=sat(x);return y*y*(3.0-2.0*y);}
fn unit(a:vec3f)->vec3f{return normalize(a);}
// SHADING
struct VS{
 @builtin(position) clip:vec4f,
 @location(0) local:vec3f,
 @location(1) @interpolate(flat) side:i32
}
@vertex fn vs(@builtin(vertex_index)id:u32)->VS{
 let n=384u;
 let cols=n+1u;
 let total=cols*cols;
 var x=f32(id%cols)*.5;
 var z=f32(id/cols)*.5;
 var side=0i;var low=false;
 if(id>=total){
  let idx=id-total;side=i32(idx/(cols*2u))+1;
  let point=f32(idx%cols)*.5;
  let edge=select(0.0,192.0,side==2||side==4);
  x=select(point,edge,side<3);
  z=select(edge,point,side<3);
  low=(idx/cols)%2u==1u;
 }
 let h=select(vertexH(x,z),0.0,low);
 let vertex=vec3f(x,h,z);
 let pos=vertex-vec3f(96,16,96);
 let offset=vec2f(rig.port.z,rig.port.y-rig.port.w);
 let screen=(vec2f(dot(pos,rig.right.xyz),dot(pos,rig.up.xyz))*rig.right.w+offset)*2.0/rig.port.xy-vec2f(1.0);
 var out:VS;out.clip=vec4f(screen,.5-dot(pos,rig.view.xyz)*.0023,1);
 out.local=vertex;out.side=side;return out;
}
@fragment fn surface(v:VS)->@location(0)vec4f{return vec4f(soil(v.local.x,v.local.z,v.local.y,v.side,i32(rig.settings.y)),1.0);}
@vertex fn bg(@builtin(vertex_index)i:u32)->@builtin(position)vec4f{
 return vec4f(f32(i&1u)*4.0-1.0,f32(i>>1u)*4.0-1.0,.999,1);
}
@fragment fn floorFrag(@builtin(position)p:vec4f)->@location(0)vec4f{return vec4f(floorColor(p.x,p.y),1);}
