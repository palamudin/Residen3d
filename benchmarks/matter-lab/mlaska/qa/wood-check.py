"""Shoot the shipping woodEntry WGSL through actual spine joints.
Run from the source root. Requires Node, numpy and wgpu-py.
"""
import subprocess
from pathlib import Path
import wgpu
import numpy as np

scene="""
const fs=require('node:fs'),vm=require('node:vm')
global.relief=new Int16Array(new Uint8Array(fs.readFileSync('assets/bed')).buffer)
for(const f of ['pines','scene'])vm.runInThisContext(fs.readFileSync(f+'.js','utf8'))
const model=scene(),mesh=model.mesh,idx=model.indices
// Weld the repeated first and last vertex of each circular UV seam.
const weld=new Map(),edges=new Set()
let next=0
function key(i){
 const x=mesh[i*12],y=mesh[i*12+1],z=mesh[i*12+2]
 const k=[x,y,z].map(v=>Math.round(v*1e5)).join(',')
 if(!weld.has(k))weld.set(k,next++)
 return weld.get(k)
}
let faces=0
for(let j=model.shoreIndices;j<model.reefStart;j+=3){
 if(mesh[idx[j]*12+9]!==4)continue
 const a=key(idx[j]),b=key(idx[j+1]),c=key(idx[j+2])
 faces++
 for(const pair of [[a,b],[b,c],[c,a]]){
  const k=Math.min(...pair)*2**24+Math.max(...pair)
  if(!edges.delete(k))edges.add(k)
 }
}
if(!faces||edges.size)throw Error('Exposed fallback edges '+edges.size)
process.stdout.write(Buffer.from(model.wood.buffer))
"""
wood=np.frombuffer(subprocess.check_output(['node','-e',scene]),'<f4').reshape(-1,12)
assert np.isfinite(wood).all()
assert np.all(np.linalg.norm(wood[:,4:7]-wood[:,:3],axis=1)>np.abs(wood[:,3]-wood[:,7]))
spines=wood[wood[:,9]==1]
# Each interior ball must be identical in the adjacent pair.
joints=np.flatnonzero((spines[:-1,4:7]==spines[1:,:3]).all(1))
assert len(joints)>100 and np.array_equal(spines[joints,4:8],spines[joints+1,:4])
src=Path('wood.wgsl').read_text()
helpers=src[src.index('fn woodyDistance'):src.index('@fragment fn woodPixel')]
code=helpers+"""
struct Segment{a:vec4f,b:vec4f}
@group(0) @binding(0) var<storage,read> segments:array<Segment>;
@group(0) @binding(1) var<storage,read_write> out:array<vec4f>;
fn probe(q:Segment,eye:vec3f,ray:vec3f)->vec2f{
 let span=q.b.xyz-q.a.xyz;
 let h=length(span);
 let n=span/h;
 let diff=(q.a.w-q.b.w)/h;
 let k=vec2f(sqrt(1.-diff*diff),diff);
 let r=vec2f(q.a.w,q.b.w);
 let o=eye-q.a.xyz;
 let t=woodEntry(o,ray,n,h,k,r,.038);
 return vec2f(t,woodyDistance(o+ray*t,n,h,k,r));
}
@compute @workgroup_size(64)
fn shoot(@builtin(global_invocation_id) id:vec3u){
 let a=segments[2u*id.y];
 let b=segments[2u*id.y+1u];
 let axis=normalize(b.b.xyz-a.a.xyz);
 let tangent=normalize(cross(axis,vec3f(0.,0.,1.)));
 let theta=f32(id.x)*2.399963;
 let phi=f32(id.x%32u)/15.5-1.;
 let side=tangent*cos(theta)+cross(axis,tangent)*sin(theta);
 let ray=normalize(side*sqrt(max(0.,1.-phi*phi))+axis*phi);
 let wing=normalize(cross(ray,axis+vec3f(.023,.0,-.12)));
 let distance=array<f32,4>(.65,1.4,5.,24.)[id.x%4u];
 let aim=a.b.xyz+wing*(a.b.w*f32(id.x/32u)*.999/15.);
 let eye=aim-distance*ray;
 out[id.y*512u+id.x]=vec4f(probe(a,eye,ray),probe(b,eye,ray));
}
"""
adapter=wgpu.gpu.request_adapter_sync()
d=adapter.request_device_sync()
sh=d.create_shader_module(code=code)
p=d.create_compute_pipeline(layout='auto',compute={'module':sh,'entry_point':'shoot'})
rows=spines[np.stack([joints,joints+1],axis=-1),:8].copy()
U=wgpu.BufferUsage
buf=d.create_buffer_with_data(data=rows,usage=U.STORAGE)
result=d.create_buffer(size=len(rows)*512*16,usage=U.STORAGE|U.COPY_SRC)
bg=d.create_bind_group(layout=p.get_bind_group_layout(0),entries=[
    dict(binding=0,resource=dict(buffer=buf)),dict(binding=1,resource=dict(buffer=result))])
e=d.create_command_encoder()
g=e.begin_compute_pass()
g.set_pipeline(p)
g.set_bind_group(0,bg)
g.dispatch_workgroups(8,len(rows),1)
g.end()
d.queue.submit([e.finish()])
x=np.frombuffer(d.queue.read_buffer(result),'<f4').reshape(-1,2)
assert np.isfinite(x).all()
miss=np.count_nonzero(x[:,0]>26.)
err=np.abs(x[(x[:,0]>.039)&(x[:,0]<26.),1])
print(adapter.info['device'])
print('closed fallback skin,',len(wood),'segments,',len(joints),'shared stem joints,',len(x),'individual ray tests,',miss,'misses')
print('absolute SDF residual in mm (median, p99, maximum)',np.round(np.percentile(err,[50,99,100])*1000,5))
assert miss==0 and np.max(err)<.0005
