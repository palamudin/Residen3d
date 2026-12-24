"""Cross-check signed-volume hits and octahedral captures in the shipping WGSL.
Run from source root with wgpu-py and numpy. No visible browser required.
"""
from pathlib import Path
import wgpu
import numpy as np

adapter=wgpu.gpu.request_adapter_sync()
d=adapter.request_device_sync()
src=Path('flora.wgsl').read_text()
helpers=src[src.index('@group(0) @binding(28)'):src.index('@vertex fn tree')]+src[src.index('fn curveOffset('):src.index('@fragment fn treeDepth')]
code="""
struct Eye{opts:vec4f}
const C=Eye(vec4f(0.));
@group(0) @binding(2) var sm:sampler;
fn safeN(v:vec3f)->vec3f{return v*inverseSqrt(max(dot(v,v),1e-10));}
"""+helpers+"""
@group(0) @binding(0) var<storage,read_write> dest:array<vec4f>;
@compute @workgroup_size(8,8) fn compare(@builtin(global_invocation_id) id:vec3u){
 let kind=f32(id.z/64u);
 let view=octView(vec2f(f32(id.z%8u),f32((id.z/8u)%8u)),kind);
 let v=view.xyz;
 let side=normalize(vec3f(v.z,0.,-v.x));
 let top=cross(v,side);
 let uv=(vec2f(id.xy)+.5)/64.-.5;
 var i:Crown;
 i.q=(side*uv.x+top*uv.y)*crownSpan;
 i.sight=v*5.;
 i.style=vec4f(1.,kind,1.,.25);
 let surf=marchCrown(i,v,.005);
 let atlas=crownMap(i.q,v,view,0.,false);
 dest[id.z*4096u+id.y*64u+id.x]=vec4f(surf.t,surf.coverage,atlas.t/max(.01,atlas.coverage),atlas.coverage);
}
"""
sh=d.create_shader_module(code=code)
U=wgpu.BufferUsage
T=wgpu.TextureUsage
buf=d.create_buffer(size=64*64*256*16,usage=U.STORAGE|U.COPY_SRC)
def openmap(asset,dim,size):
    tex=d.create_texture(size=size,dimension=dim,format='rgba8unorm',usage=T.COPY_DST|T.TEXTURE_BINDING)
    d.queue.write_texture(dict(texture=tex),Path('assets',asset).read_bytes(),
            dict(bytes_per_row=size[0]*4,rows_per_image=size[1]),size)
    return tex.create_view(dimension='3d' if dim=='3d' else '2d-array')
samp=d.create_sampler(min_filter='linear',mag_filter='linear')
p=d.create_compute_pipeline(layout='auto',compute={'module':sh,'entry_point':'compare'})
bg=d.create_bind_group(layout=p.get_bind_group_layout(0),entries=[
        dict(binding=0,resource=dict(buffer=buf)),dict(binding=2,resource=samp),
        dict(binding=28,resource=openmap('arbor','3d',(96,96,384))),
        dict(binding=29,resource=openmap('boughs','2d',(128,128,256)))])
e=d.create_command_encoder()
g=e.begin_compute_pass()
g.set_pipeline(p)
g.set_bind_group(0,bg)
g.dispatch_workgroups(8,8,256)
g.end()
d.queue.submit([e.finish()])
x=np.frombuffer(d.queue.read_buffer(buf),'<f4').reshape(4,64,4096,4)
assert np.isfinite(x).all()
a=x[...,1]>.45
b=x[...,3]>.45
overlap=a&b
iou=overlap.sum(axis=-1)/(a|b).sum(axis=-1)
error=96*np.abs(x[...,0]-x[...,2])
print(adapter.info['device'],x.size//4,'rays at 256 capture directions')
for k in range(4):
    delta=np.median(error[k][overlap[k]])
    print(f'species {k} projected IoU min {iou[k].min():.3f}, mean {iou[k].mean():.3f}, median front depth error {delta:.3f} voxels')
    assert delta<3. and iou[k].min()>.65
