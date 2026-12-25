"""Measure the tyre outline against the solver's own bed after a rock strike.
Requires Node and wgpu-py. The isolated vertex path has no scenery textures.
The three substitutions remove unused scenery lookups on the headless backend.
"""
import sys, json, subprocess, wgpu, array
source=open(sys.argv[1]).read()
poses=json.loads(subprocess.check_output(['node','-e',r"""
const html=require('fs').readFileSync(process.argv[1],'utf8');
const extract=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const {Car,coating,road}=new Function('globalThis',extract+';return {Car:globalThis.Car,road,coating}')({});
let packet;
const upload=new Function('q','hubOffset',html.slice(html.indexOf(' const corners=new Float32Array(64)'),html.indexOf(' function peerBlock()'))+';return uploadCorners')({writeBuffer(b,off,data){packet=data.slice()}},344*4);
coating.set(5);
let results=[];
for(const energy of [18000,32000,37500]){
 const c=new Car();c.reset(1568);c.settle(false);
 const w=c.wheels[1];c.hitKind='rock';c.dent([w.x,-.28,w.z],energy,[-1,0,0]);
 c.step(1/120,{},road,false);
 const state=new Float32Array(428);
 state[72]=state[77]=state[82]=1;
 state[104]=c.kit.id;state[173]=w.load;
 state.set([w.angle,w.steer,w.compression,w.set],88);
 state.set(c.structure.hubs.subarray(3,6),120);
 upload(c,state,{});state.set(packet,344);
 results.push({state:[...state],energy,gap:w.contact.gap,load:w.load,plane:w.contact.y-c.rigid.y,axis:c.rigid.basis.map(v=>v[1])})
}
process.stdout.write(JSON.stringify(results));
""",sys.argv[1]]))
a=wgpu.gpu.request_adapter_sync();d=a.request_device_sync()
w=json.JSONDecoder().raw_decode(source.split('const shader=',1)[1])[0].replace('// LOOKUP',source.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])
w=w.replace("let blocker=textureLoad(shadows,vec2i(st*dims),0);","let blocker=1.;").replace("reliefAt(track).w-C.roadY[w-1]",".2-C.roadY[w-1]").replace("p.y-=tread(a.x,a.y)*edgeWeight(a.x);","p.y-=0.;")
w+="""
@group(0) @binding(120) var<storage, read_write> value:array<vec4f>;
@compute @workgroup_size(1) fn probeWorld(@builtin(global_invocation_id) id:vec3u){
 let a=f32(id.x)*.0174532925;
 let dir=vec3f(0.,cos(a),sin(a));
 let radii=array<f32,7>(.302,.341,.3525,.356,.3525,.341,.302);
 let width=array<f32,7>(-.50,-.464,-.38,0.,.38,.464,.50);
 let p=getWorld(WIn(vec3f(.791+.2496*width[id.y],.35,1.365)+dir*radii[id.y],dir,vec4f(0,0,0,26.)));
 value[id.x+360*id.y]=vec4f(p.p,1.);
}
"""
m=d.create_shader_module(code=w)
pipeline=d.create_compute_pipeline(layout="auto",compute={"module":m,"entry_point":"probeWorld"})
ub=d.create_buffer(size=428*4,usage=wgpu.BufferUsage.UNIFORM|wgpu.BufferUsage.COPY_DST)
out=d.create_buffer(size=7*360*16,usage=wgpu.BufferUsage.STORAGE|wgpu.BufferUsage.COPY_SRC)
bind=d.create_bind_group(layout=pipeline.get_bind_group_layout(0),entries=[{'binding':0,'resource':{'buffer':ub}}, {'binding':120,'resource':{'buffer':out}}])
print(a.info['device'])
for pose in poses:
 d.queue.write_buffer(ub,0,array.array('f',pose['state']))
 enc=d.create_command_encoder()
 cp=enc.begin_compute_pass()
 cp.set_pipeline(pipeline);cp.set_bind_group(0,bind);cp.dispatch_workgroups(360,7);cp.end()
 d.queue.submit([enc.finish()])
 data=d.queue.read_buffer(out).cast('f')
 x,y,z=pose['axis']
 clearance=min(x*data[i]+y*(data[i+1]-.56)+z*data[i+2] for i in range(0,len(data),4))-pose['plane']
 print(pose['energy'],'J, load N',round(pose['load'],1),'solver gap mm',round(pose['gap']*1000,2),'vertex gap mm',round(clearance*1000,2))
 assert abs(clearance-pose['gap'])<.005
 assert (clearance>.005)==(pose['load']==0)
