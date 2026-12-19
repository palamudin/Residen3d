struct Rock {color:u32,slope:u32,z:f32,aux:u32,hole:f32}
struct Cell {rho:vec4f,state:vec4f,slopes:vec4f}
struct Packet {
 view:vec4f,rot:vec4f,pose:vec4f,frame:vec4f,key:vec4f,fill:vec4f,rim:vec4f,power:vec4f,
 warm:vec4f,cool:vec4f,edge:vec4f,sky:vec4f,backdrop:vec4f,optic:vec4f,sampleInfo:vec4f,extra:vec4f
}
@group(0) @binding(0) var<uniform> cmd:Packet;
@group(0) @binding(1) var<storage,read> rock:array<Rock>;
@group(0) @binding(2) var<storage,read> filmData:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> cells:array<Cell>;
@group(0) @binding(4) var<storage,read_write> direct:array<vec4f>;
@group(0) @binding(5) var<storage,read_write> bounce:array<vec4f>;
@group(0) @binding(6) var<storage,read_write> indirect:array<vec4f>;
@group(0) @binding(7) var<storage,read_write> frameBuffer:array<u32>;
fn gray(x:f32)->vec3f{return vec3f(x);}
fn palette(i:i32)->vec3f{
 let colors=array<vec3f,6>(vec3f(103,132,163),vec3f(177,213,235),vec3f(241,193,121),vec3f(106,89,147),vec3f(128,157,93),vec3f(213,107,60));
 return colors[i]/255.0;
}
@group(0) @binding(8) var<storage,read_write> normals:array<vec4f>;
