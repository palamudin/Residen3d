"""Probe the actual tarmac mud lift and film masks with wgpu-py.
The one-texel pressure field is uniform, allowing exact cuts, undisturbed
deposits and banks to be compared without filtering across track boundaries.
"""
import array
import json
import math
from pathlib import Path
import sys
import wgpu

html=Path(sys.argv[1]).read_text()
shader=json.JSONDecoder().raw_decode(html.split('const shader=',1)[1])[0]
shader=shader.replace('// LOOKUP',html.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])
# Only the compute function and its callees are used. The isolated probe
# does not sample shadows, vehicle paint, wet reflections or the sky.
shader+="""
@group(0) @binding(120) var<storage,read_write> result:array<vec4f>;
@compute @workgroup_size(64)
fn mudProbe(@builtin(global_invocation_id) id:vec3u){
 let x=f32(i32(id.x)-64)*.1;
 let s=C.extra.x+f32(i32(id.y)-10)*2.3125;
 let cut=skinSample(x,s);
 let h=skinLift(x,s);
 let film=sealedFilm(x,sealedPool(x,s),h,cut,.5,.5);
 result[id.y*128u+id.x]=vec4f(h,film.xyz);
}
"""
adapter=wgpu.gpu.request_adapter_sync()
device=adapter.request_device_sync()
pipeline=device.create_compute_pipeline(layout='auto',compute={'module':device.create_shader_module(code=shader),'entry_point':'mudProbe'})
uniform=array.array('f',[0]*428)
uniform[176]=4
ub=device.create_buffer(size=len(uniform)*4,usage=wgpu.BufferUsage.UNIFORM|wgpu.BufferUsage.COPY_DST)
out=device.create_buffer(size=128*21*16,usage=wgpu.BufferUsage.STORAGE|wgpu.BufferUsage.COPY_SRC)
texture=device.create_texture(size=(1,1,1),format='r8unorm',usage=wgpu.TextureUsage.TEXTURE_BINDING|wgpu.TextureUsage.COPY_DST)
sam=device.create_sampler(address_mode_u='repeat',address_mode_v='repeat',mag_filter='linear',min_filter='linear')
group=device.create_bind_group(layout=pipeline.get_bind_group_layout(0),entries=[
 {'binding':0,'resource':{'buffer':ub}}, {'binding':1,'resource':sam},
 {'binding':59,'resource':texture.create_view()}, {'binding':120,'resource':{'buffer':out}}])

def run(station,pressure,gravel=False):
 uniform[47]=float(gravel)
 uniform[108]=station
 device.queue.write_buffer(ub,0,uniform)
 device.queue.write_texture({'texture':texture},bytes([pressure+128]),{'bytes_per_row':1,'rows_per_image':1},(1,1,1))
 enc=device.create_command_encoder()
 p=enc.begin_compute_pass()
 p.set_pipeline(pipeline);p.set_bind_group(0,group);p.dispatch_workgroups(2,21);p.end()
 device.queue.submit([enc.finish()])
 return list(device.queue.read_buffer(out).cast('f'))

def smooth(a,b,x):
 t=max(0,min(1,(x-a)/(b-a)))
 return t*t*(3-2*t)
def rand(x,s):
 h=((x*1597334677)^(s*3812015801))&0xffffffff
 h=((h^(h>>16))*2246822519)&0xffffffff
 return (h^(h>>13))/4294967296
def noise(x,s):
 a,b=math.floor(x),math.floor(s)
 u,v=smooth(0,1,x-a),smooth(0,1,s-b)
 return ((1-u)*rand(a,b)+u*rand(a+1,b))*(1-v)+((1-u)*rand(a,b+1)+u*rand(a+1,b+1))*v
def expected(x,s,pressure):
 pool=smooth(.24,.81,.66*noise(.63*x,.33*s)+.34*noise(1.82*x,.93*s))
 h=.002+.013*pool+.004*smooth(3.6,5.3,abs(x))
 a=1-smooth(5.45,5.95,abs(x))
 cut=pressure/127*a
 return a*h-max(0,cut)*(h-.00045)+max(0,-cut)*.031

print(adapter.info['device'])
worst=n=0
road=opaque=pools=0
for s in (32,1568,10782.25,19653.5):
 cols=[run(s,pressure) for pressure in (-89,0,127)]
 for row in range(21):
  station=s+(row-10)*2.3125
  for i in range(128):
   x=.1*(i-64);idx=4*(row*128+i)
   bank,start,sweep=[values[idx:idx+4] for values in cols]
   for pressure,values in zip((-89,0,127),(bank,start,sweep)):
    assert all(math.isfinite(v) and 0<=v<=1 for v in values)
    worst=max(worst,abs(expected(x,station,pressure)-values[0]));n+=1
   if abs(x)<4.2:
    road+=1;opaque+=start[1]>.75;pools+=start[2]>.7
    assert bank[0]>start[0]>sweep[0] and abs(sweep[0]-.00045)<.000002
    assert bank[1]>.99 and sweep[1]<.12 and bank[2]==0
    assert start[1]>sweep[1] and bank[3]<sweep[3]
   if abs(x)>6.01:assert not any(bank+start+sweep)
assert .1<opaque/road<.9 and .03<pools/road<.5
assert worst<.00012, worst
for pressure in (-89,0,127):
 data=run(1568,pressure,True)
 assert abs(data[4*64]-(.016-.043*pressure/127))<.000002
print('PASS.',n,'sealed samples. Largest height error mm',round(worst*1000,4))
print('Centre lanes at neutral grain, heavy sediment %',round(100*opaque/road,1),'open pools %',round(100*pools/road,1))
print('Cleared tarmac retained 0.45 mm film. Banks remained opaque, apron faded to zero and gravel depth was unchanged.')
