"""Orbit regression for the packed Pikes Peak release. Requires wgpu-py and NumPy.
Run python Tests/Renderer/meadow-gpu.py Pikes-Peak-Residen3d.html [older.html].
No scenery assets are required. The vertex probe substitutes a separate eye per
invocation and calls the actual blade generator, without invoking the fragment pass.
The second probe exercises both production compute paths on a synthetic soil page.
"""
import sys, json
from pathlib import Path
import wgpu
import numpy as np

def shader(path):
 html=Path(path).read_text(encoding='utf8')
 code=json.JSONDecoder().raw_decode(html.split('const shader=',1)[1])[0]
 return code.replace('// LOOKUP',html.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])

a=wgpu.gpu.request_adapter_sync()
d=a.request_device_sync()
print('device',a.info['device'])
def orbit_probe(w,require_fix):
 transition='blade.y>>25u' in w
 start=w.index('@vertex fn grassVS(')
 end=w.index('@fragment fn grassFS(',start)
 decl='var<private> orbit:vec3f;\nfn grassTest(blade:vec4u,v:u32)->GrassV{'
 code=decl+w[w.index('{',start)+1:end].replace('C.eye.xyz','orbit')
 source=w[:start]+code+w[end:]
 source+="""
@group(0) @binding(41) var<storage,read_write> positions:array<vec4f>;
@compute @workgroup_size(7)
fn probe(@builtin(global_invocation_id) index:vec3u){
 let sample=index.y;
 let seed=f32(index.z)/63.;
 let phase=f32(sample%72u)*.08726646;
 let base=vec3f(-4923.,4102.5,10893.);
 orbit=base+vec3f(3.*cos(phase),1.,3.*sin(phase));
 let b=bitcast<vec3u>(base);
 let leaf=pack4x8unorm(vec4f(.16,.62,seed,fract(3.147*seed+.32)));
 let draw=vec4u(b.x,FLAG,b.z,leaf);
 let blade=grassTest(draw,index.x);
 positions[index.z*504u+sample*7u+index.x]=vec4f(blade.pos,blade.traits.z);
}
""".replace('FLAG','(b.y&0x01ffffffu)|(127u<<25u)' if transition else 'b.y')
 m=d.create_shader_module(code=source)
 p=d.create_compute_pipeline(layout='auto',compute={'module':m,'entry_point':'probe'})
 up=wgpu.BufferUsage
 const=d.create_buffer(size=2048,usage=up.UNIFORM|up.COPY_DST)
 output=d.create_buffer(size=64*72*7*16,usage=up.STORAGE|up.COPY_SRC)
 press=d.create_buffer(size=4096*1025*4,usage=up.STORAGE|up.COPY_DST)
 resources=[dict(binding=k,resource={'buffer':v}) for k,v in [(0,const),(41,output),(58,press)]]
 group=d.create_bind_group(layout=p.get_bind_group_layout(0),entries=resources)
 def draw(t,loaded=False):
  buf=np.zeros(512,np.float32)
  buf[35]=t;buf[171]=float(loaded)
  buf[32:35]=[-4920,4103.5,10893.]
  if loaded:
   x,z=-4923*16,10893*16
   tx,tz=x>>5,z>>5
   key=(tx+32768)|((tz+32768)<<16)
   start=((tx&63)+64*(tz&63))*1025
   pts=np.zeros(1025,np.uint32)
   pts[0]=key;pts[1+(x&31)+32*(z&31)]=0xA0FF80FF
   d.queue.write_buffer(press,start*4,pts)
  d.queue.write_buffer(const,0,buf)
  enc=d.create_command_encoder()
  cp=enc.begin_compute_pass()
  cp.set_pipeline(p)
  cp.set_bind_group(0,group)
  cp.dispatch_workgroups(1,72,64)
  cp.end()
  d.queue.submit([enc.finish()])
  return np.frombuffer(d.queue.read_buffer(output),np.float32).reshape(64,72,7,4).copy()
 pos=draw(3.25)[:,:,:,:3]; raised=pos[:,:,6,:]
 swing=np.max(np.linalg.norm(pos-pos[:,:1],axis=-1))
 print('new?',transition,'orbit max mm',1000*swing,'finite?',np.isfinite(pos).all())
 if require_fix:
  assert transition and swing<1.e-5, "Grass moved with camera azimuth"
  wind=draw(4.0)[:,:,6,:3]
  flat=draw(3.25,True)[:,:,6,:3]
  print('tip mean gust motion mm',1000*np.mean(np.linalg.norm(raised-wind,axis=-1)))
  print('tip mean standing/pressed mm',np.mean(raised[:,:,1]-4102.5)*1000,np.mean(flat[:,:,1]-4102.5)*1000)
  strips=np.stack([pos[:,:,:3,0]+4923,pos[:,:,:3,2]-10893],axis=-1)
  dirs=np.arange(72)*np.pi/36.
  width=np.ptp((strips*np.stack([-np.sin(dirs),np.cos(dirs)],axis=-1)[None,:,None,:]).sum(axis=-1),axis=2)
  print('minimum base projection mm',width.min()*1000)
  assert width.min()>0 and np.mean(raised[:,:,1]-flat[:,:,1])>.05 and np.max(abs(raised-wind))>.005

w=shader(sys.argv[1])
if len(sys.argv)>2:
 orbit_probe(shader(sys.argv[2]),False)
orbit_probe(w,True)

# Match regenerated and cached roots in an orbit above one dry alpine patch.
# Atomic output order is implementation-dependent, so compare sorted records.
m=d.create_shader_module(code=w)
up=wgpu.BufferUsage
def buf(size,flags=0):
 return d.create_buffer(size=size,usage=up.STORAGE|up.COPY_SRC|up.COPY_DST|flags)
const=d.create_buffer(size=2048,usage=up.UNIFORM|up.COPY_DST)
grid=5
pages=np.zeros(116*204+50,np.uint32)
pages[:116*204]=((116*204)<<6)|4
pages[116*204::2]=((3890-1024)*512)|(21*32<<21)
pages[116*204+1::2]=(3889-1024)*512
params={0:const,44:buf(pages.nbytes),46:buf(400000*16),47:buf(4096*32),48:buf(64),50:buf(116*204*4),52:buf(800000*16),53:buf(grid*grid*64*8),54:buf(8)}
d.queue.write_buffer(params[44],0,pages)
def make(fn,bindings):
 p=d.create_compute_pipeline(layout='auto',compute={'module':m,'entry_point':fn})
 resources=[dict(binding=k,resource={'buffer':params[k]}) for k in bindings]
 bg=d.create_bind_group(layout=p.get_bind_group_layout(0),entries=resources)
 def dispatch(cp,size):
  cp.set_pipeline(p);cp.set_bind_group(0,bg);cp.dispatch_workgroups(size,size,1)
 return dispatch
sow=make('sow',[0,44,46,47,48,50])
turn=make('turnNursery',[52,54])
res=make('sowResident',[0,44,46,47,48,50,52,53,54])
def compute(yaw,resident):
 f=np.zeros(512,np.float32)
 center=np.array([-4923.,3890.,10893.])
 delta=np.array([3*np.cos(yaw),1.5,3*np.sin(yaw)])
 z=-delta/np.linalg.norm(delta);x=np.array([-z[2],0,z[0]]); x/=np.linalg.norm(x)
 f[32:35]=center+delta;f[36:39]=z;f[39]=.57;f[40:43]=x;f[43]=1.77;f[44:47]=np.cross(x,z);f[166]=3.
 d.queue.write_buffer(params[0],0,f)
 d.queue.write_buffer(params[48],0,np.zeros(16,np.uint32))
 enc=d.create_command_encoder();cp=enc.begin_compute_pass()
 if resident:
  turn(cp,1);res(cp,grid)
 else:sow(cp,grid)
 cp.end();d.queue.submit([enc.finish()])
 counts=np.frombuffer(d.queue.read_buffer(params[48]),np.uint32)
 count=int(counts[1])
 assert counts[10]==0 and count>0
 b=np.frombuffer(d.queue.read_buffer(params[46],0,count*16),np.uint32).reshape(-1,4).copy()
 key=np.lexsort((b[:,3],b[:,2],b[:,1],b[:,0]))
 b=b[key]
 return b,counts
hits=0; nr=0
for i in range(13):
 r,k=compute(i*np.pi/6,False)
 s,j=compute(i*np.pi/6,True)
 hits+=j[13];nr+=len(r)
 assert np.array_equal(r,s)
 if i==0: orig=r
 if i==12:assert np.array_equal(orig,r)
assert hits>0
print('matched',nr,'roots and',hits,'cache hits')
