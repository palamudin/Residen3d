"""Exercise the actual panel compute kernels on the local WebGPU adapter."""
import sys,struct,wgpu
from pathlib import Path
doc=Path(sys.argv[1]).read_text()
source=doc.split('async function createGpuBody(',1)[1].split('const code=`',1)[1].split('`;',1)[0]
adapter=wgpu.gpu.request_adapter_sync()
print('Compute device',adapter.info['device'])
device=adapter.request_device_sync()
m=device.create_shader_module(code=source)
for entry in ('sampleNodes','reform','moveParts'):
 p=device.create_compute_pipeline(layout='auto',compute=dict(module=m,entry_point=entry))
 print(entry,'OK')
U=wgpu.BufferUsage
def buf(fmt,*vals):
 return device.create_buffer_with_data(data=struct.pack(fmt,*vals),usage=U.STORAGE|U.COPY_DST|U.COPY_SRC)
verts=buf('20f',1,2,3,1,0,0,1,1,1,11,4,5,6,1,0,0,1,1,1,11)
index=buf('2I',0,(1<<24)+1)
matrix=buf('32f',*([0]*32))
saved=buf('12f',*([0]*12))
group=device.create_bind_group(layout=p.get_bind_group_layout(0),entries=[dict(binding=i+5,resource=dict(buffer=b)) for i,b in enumerate((verts,index,matrix,saved))])
for mode in [1,2]:
 data=struct.pack('32f',0,1,0,0,-1,0,0,0,0,0,1,0,mode+2,3,6,mode,*([0]*15),3)
 device.queue.write_buffer(matrix,0,data)
 enc=device.create_command_encoder()
 pass_=enc.begin_compute_pass()
 pass_.set_pipeline(p)
 pass_.set_bind_group(0,group)
 pass_.dispatch_workgroups(1)
 pass_.end()
 device.queue.submit([enc.finish()])
 result=struct.unpack('20f',device.queue.read_buffer(verts))
 assert result[:6]==(mode,4,9,0,1,0) and result[10:13]==(0,0,0),result
print('OK. Released skin preserved its local pose and normal. Hidden peer skin collapsed.')
