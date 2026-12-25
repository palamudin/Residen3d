"""Draw precipitation in isolation on WebGPU. Requires numpy, wgpu and the full game HTML."""
import sys,json,numpy as np,wgpu
s=open(sys.argv[1]).read()
w=json.JSONDecoder().raw_decode(s.split('const shader=',1)[1])[0]
w=w.replace('// LOOKUP',s.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])
a=wgpu.gpu.request_adapter_sync()
d=a.request_device_sync()
m=d.create_shader_module(code=w)
x,y=1280,720
t=d.create_texture(size=(x,y,1),format='rgba8unorm',usage=wgpu.TextureUsage.RENDER_ATTACHMENT|wgpu.TextureUsage.COPY_SRC)
blend={'color':{'src_factor':'src-alpha','dst_factor':'one-minus-src-alpha','operation':'add'},'alpha':{'src_factor':'one','dst_factor':'zero','operation':'add'}}
p=d.create_render_pipeline(layout='auto',vertex={'module':m,'entry_point':'precipitationVS'},fragment={'module':m,'entry_point':'precipitationFS','targets':[{'format':'rgba8unorm','blend':blend}]})
q=np.zeros(640,dtype='f4')
q[0],q[5],q[11]=y/x/.54,1/.54,-1
q[32:48]=[743.27,2882,-1331,0, 0,0,-1,.54,1,0,0,x/y,0,1,0,0]
q[52:62]=[.295,.462,.632,.11,.81,.72,.54,0,.51,9]
b=d.create_buffer(size=q.nbytes,usage=wgpu.BufferUsage.UNIFORM|wgpu.BufferUsage.COPY_DST)
g=d.create_bind_group(layout=p.get_bind_group_layout(0),entries=[{'binding':0,'resource':{'buffer':b,'size':q.nbytes}}])
def draw(time,mode=3):
 q[35]=time
 q[176:180]=[3,.89,.08,1.18] if mode==5 else [3,.53,.06,1] if mode==3 else [2,.78,.79,.3] if mode==2 else [1,.92,1,0]
 d.queue.write_buffer(b,0,q)
 e=d.create_command_encoder()
 r=e.begin_render_pass(color_attachments=[{'view':t.create_view(),'clear_value':(0,0,0,0),'load_op':'clear','store_op':'store'}])
 r.set_pipeline(p);r.set_bind_group(0,g);r.draw(6,30300 if mode in (3,5) else 24200);r.end()
 d.queue.submit([e.finish()])
 read=d.queue.read_texture({'texture':t},{'offset':0,'bytes_per_row':x*4},(x,y,1))
 return np.frombuffer(read,dtype='u1').reshape(y,x,4)[:,:,1].copy()
print(a.info['device'])
for mode in [1,2,3,5]:
 out=draw(4.5,mode)
 assert np.array_equal(out,draw(4.5,mode))
 assert not np.array_equal(out,draw(4.56,mode))
 coverage=(out>12).mean()
 print(mode,round(100*coverage,3),'% coverage above 5% luma,',int(out.max()),'peak')
 assert 0.0002<coverage<.15
