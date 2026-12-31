import numpy as np,json,re,math
from pathlib import Path
s=Path('../sport3/Pikes-Peak-Sport-03.html').read_text()
# Extract exact WGSL functions unchanged except for supplied flat-scene dependencies.
shader=s[s.index('fn getWorld('):s.index('struct RoadPose',s.index('fn getWorld('))].replace(r'\n','\n')
branch=shader[shader.index('if(w>0){')+len('if(w>0){'):shader.index('\n}\nlet basis=mat3x3f',shader.index('if(w>0){'))]
# The actual uniform payload is reconstructed explicitly for an undamaged body at zero orientation,
# with flat contact plane and no relief correction. No lighting/camera code needed.
# Keep detached path compilable with exact code but never active in this fixture.
fn=s[s.index('fn driveColumn'):s.index('fn rrPack',s.index('fn driveColumn'))].replace(r'\n','\n')
fn=fn[fn.index('fn tyreKit'):].replace('fn tyreKit()->vec4f{\nlet kit=C.info.x;','fn tyreKit(kit:f32)->vec4f{')
branch=branch.replace('let kit=tyreKit();','let kit=tyreKit(C.info.x);')
code='''
struct CornerPose {p:vec4f,x:vec4f,y:vec4f,z:vec4f}
struct Constants { wheels:array<vec4f,4>,corners:array<CornerPose,4>,hubs:array<vec4f,4>,opts:vec4f,extra:vec4f,grid:vec4f,roadY:vec4f,bz:vec4f,info:vec4f,tyreLoad:vec4f,body:vec4f }
struct WIn {p:vec3f,n:vec3f,a:vec4f}
struct V {clip:vec4f,p:vec3f,n:vec3f,a:vec4f}
struct Vertex {p:vec4f,n:vec4f}
struct Pose { a:vec4f, b:vec4f } 
@group(0) @binding(0) var<storage,read> vertices:array<Vertex>;
@group(0) @binding(1) var<storage,read> poses:array<Pose>;
@group(0) @binding(2) var<storage,read_write> result:array<vec4f>;
var<private> C:Constants;
fn reliefAt(t:vec2f,w:i32)->vec4f{return vec4f(0.);}
fn worldClip(p:vec3f)->vec4f{return vec4f(p,1.);}
fn sat(a:f32)->f32{return clamp(a,0.,1.);}
fn rot(p:vec2f,a:f32)->vec2f{return vec2f(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y);}
'''+fn+'''
fn transform(i:WIn)->V{
var p=i.p;var n=i.n;var a=i.a;
let tag=i32(a.w)-10;let w=tag/8;let part=tag%8;
'''+branch+'''
return V(vec4f(0.),p,n,a);
}
@compute @workgroup_size(64)
fn eval(@builtin(global_invocation_id) id:vec3u){
 let n=arrayLength(&vertices);if(id.x>=n||id.y>=arrayLength(&poses)){return;}
 let inp=vertices[id.x];let pose=poses[id.y];
 let i=u32((i32(inp.p.w)-10)/8-1);
 let side=select(-1.,1.,i%2u==1u);
 let z=select(1.365,-1.365,i>=2u);
 let x=side*(.791+pose.a.w);
 let steer=select(0.,atan(2.73/(2.73/tan(pose.a.x+1e-10)-x)),i<2u);
 let k=tyreKit(pose.a.z);
 C.info.x=pose.a.z;
 C.wheels[i]=vec4f(0.,steer,pose.a.y,side*pose.a.w);
 C.tyreLoad[i]=pose.b.x;
 C.corners[i]=CornerPose(vec4f(x,.348+pose.a.y-k.x,z,0.),vec4f(0.,1.,0.,0.),vec4f(pose.b.y,0.,0.,0.),vec4f(0.));
 result[id.y*n+id.x]=vec4f(transform(WIn(inp.p.xyz,inp.n.xyz,vec4f(0.,0.,0.,inp.p.w))).p,1.);
}
'''
Path('wheel-eval.wgsl').write_text(code)
