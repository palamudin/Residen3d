// Refit only when the material moves. Heights are absolute and positive in the bed frame.
struct Field {state:vec4f,slope:vec4f}
@group(0) @binding(0) var<storage,read> field:array<Field>;
@group(0) @binding(1) var<storage,read_write> quads:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> tops:array<f32>;
var<workgroup> upper:atomic<u32>;
@compute @workgroup_size(8,8)
fn refit(@builtin(global_invocation_id) p:vec3u,@builtin(workgroup_id) b:vec3u,@builtin(local_invocation_index) i:u32){
 let k=p.x+192u*p.y;
 // All 9 x 9 knots are needed to bound 8 x 8 intervals, including the neighbouring rim.
 if(all(p.xy<vec2u(191))){
  let v=vec4f(field[k].state.x,field[k+1u].state.x,field[k+192u].state.x,field[k+193u].state.x);
  quads[k]=v;
  atomicMax(&upper,bitcast<u32>(max(max(v.x,v.y),max(v.z,v.w))));
 }
 workgroupBarrier();
 if(i==0u){tops[b.x+24u*b.y]=bitcast<f32>(atomicLoad(&upper))+.0001;}
}
