from pathlib import Path
import numpy as np
import wgpu
w,h=256,192
a=wgpu.gpu.request_adapter_sync()
d=a.request_device_sync()
print(a.info['device'])
code=Path('grade.wgsl').read_text()+Path('soil.wgsl').read_text()+'\n@group(0) @binding(1) var tiles:texture_2d_array<f32>;\n'+Path('relief.wgsl').read_text()+'''
@vertex fn vs(@builtin(vertex_index)i:u32)->@builtin(position) vec4f{
 return vec4f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.,0.,1.);
}
@fragment fn fs(@builtin(position)p:vec4f)->@location(0) vec4u{
 let st=p.xy*vec2f(.0019,.0033);
 let uv=vec2f(-20.,-18.)+st;
 let group=i32(p.x)/64;
 let c=array<f32,4>(0.,0.,1.,.78)[group];
 let b=array<f32,4>(0.,1.,1.,.8)[group];
 let N=normalize(vec3f(.07,1.,-.03));
 let V=normalize(vec3f(-.122,.48+.3*st.y,.94));
 let L=normalize(vec3f(.83,.22,-.56));
 let p0=vec3f(uv.x,-.064,uv.y);
 let result=resolveBed(p0,V,N,L,vec2f(.0019,0),vec2f(0,.0033),.0033,2.3,c,b);
 let delta=result.p-p0;
 let displacement=dot(delta,N)/N.y;
 var h=bedSand(result.p.xz);
 if(group>0){
  let map=matterGround(result.uv,vec2f(.0019,0),vec2f(0,.0033),vec2f(0.),c,1.);
  let earth=soilField(result.uv,vec2f(.0019,0),vec2f(0,.0033),vec2f(0.),false).shape.z;
  let rock=soilField(result.uv,vec2f(.0019,0),vec2f(0,.0033),vec2f(0.),true).shape.z;
  let height=mix((earth-.5)*.032,(rock-.43)*.072,map.crust);
  h=mix(h,height,b);
 }
 return bitcast<vec4u>(vec4f(displacement*1000.,result.sun,result.ao,abs(displacement-h)*1000.));
}'''
module=d.create_shader_module(code=code)
def tex(name,layers):
 source=Path("assets/"+name)
 if name=='atlas' and not source.is_file():
  # Standalone synthetic 5 mm cell fixture when the Mlaska atlas is absent.
  y,x=np.mgrid[:512,:512]*np.pi/256
  height=np.uint8(128+33*np.sin(25*x+2*np.sin(6*y))+21*np.cos(37*y-4*x))
  data=np.zeros((layers,512,512,4),'u1')
  data[9]=np.stack([height,np.roll(height,-1,1),np.roll(height,-1,0),
                    np.roll(height,(-1,-1),axis=(0,1))],axis=-1)
  data=data.tobytes()
 else:
  data=source.read_bytes()
 t=d.create_texture(size=(512,512,layers+1),format='rgba8unorm',usage=wgpu.TextureUsage.TEXTURE_BINDING|wgpu.TextureUsage.COPY_DST,mip_level_count=10)
 ofs=0
 for level in range(10 if name=='soil' else 1):
  n=512>>level
  d.queue.write_texture(dict(texture=t,mip_level=level),data,dict(offset=ofs,bytes_per_row=n*4,rows_per_image=n),(n,n,layers))
  ofs+=n*n*layers*4
 return t.create_view(dimension='2d-array')
sampler=d.create_sampler(address_mode_u='repeat',address_mode_v='repeat',mag_filter='linear',min_filter='linear',mipmap_filter='linear')
p=d.create_render_pipeline(layout='auto',vertex=dict(module=module,entry_point='vs'),fragment=dict(module=module,entry_point='fs',targets=[dict(format='rgba32uint')]))
g=d.create_bind_group(layout=p.get_bind_group_layout(0),entries=[dict(binding=1,resource=tex('atlas',18)),dict(binding=2,resource=sampler),dict(binding=27,resource=tex('soil',6))])
target=d.create_texture(size=(w,h,1),format='rgba32uint',usage=wgpu.TextureUsage.RENDER_ATTACHMENT|wgpu.TextureUsage.COPY_SRC)
enc=d.create_command_encoder()
r=enc.begin_render_pass(color_attachments=[dict(view=target.create_view(),clear_value=(0.,0.,0.,0.),load_op='clear',store_op='store')])
r.set_pipeline(p);r.set_bind_group(0,g);r.draw(3);r.end()
d.queue.submit([enc.finish()])
pixels=np.frombuffer(d.queue.read_texture(dict(texture=target),dict(bytes_per_row=w*16,rows_per_image=h),(w,h,1)),'<f4').reshape(h,w,4)
assert np.isfinite(pixels).all()
for i,x in enumerate(np.hsplit(pixels,4)):
 print(i,'vertical mm',np.percentile(x[...,0],[0,10,50,90,100]),'shade/ao min',x[...,1:3].min((0,1)),'residual mm',np.percentile(x[...,3],[50,95,99,100]))
 assert np.std(x[...,0])>.02
 assert np.percentile(x[...,3],95)<.5
