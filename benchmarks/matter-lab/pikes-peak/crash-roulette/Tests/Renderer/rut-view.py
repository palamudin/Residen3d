"""Draw the weathered road with a fixed sun and no scenery or car.
Run with a release HTML path, then optionally its predecessor. The current
version supplies the geometry, material, wet pressure and dry relief to both.
The optional comparison uses a single GPU target with unscaled viewports.
Requires wgpu, numpy, Node and ImageMagick. Writes only to a new directory.
"""
import subprocess,tempfile,shutil
import wgpu as g, numpy as np, os,json,re,sys
from pathlib import Path
from math import *

here=Path(__file__).resolve().parent
files=[Path(x).resolve() for x in sys.argv[1:]]
if not 1<=len(files)<=2:
 sys.exit('Usage: rut-view.py current.html [previous.html]')
target=Path('RutViews').resolve()
target.mkdir()
converter=shutil.which('magick') or shutil.which('convert')
if not converter:sys.exit('Install ImageMagick to save the raw render targets.')
work=tempfile.TemporaryDirectory()
os.chdir(work.name)
subprocess.run(['node',str(here/'rut-pass.cjs'),str(files[0])],check=True)
def shader(src):
 lookup=src.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0]
 return json.JSONDecoder().raw_decode(src.split('const shader=',1)[1])[0].replace('// LOOKUP',lookup)
def write(texture,name,w,h):
 raw=d.queue.read_texture({'texture':texture},{'bytes_per_row':w*4},(w,h,1))
 subprocess.run([converter,'-size',str(w)+'x'+str(h),'-depth','8','rgba:-','-alpha','off',str(target/name)],input=bytes(raw),check=True)
 print(name,flush=True)

a=g.gpu.request_adapter_sync(); d=a.request_device_sync(required_features=[f for f in ['float32-filterable'] if f in a.features]);print(a.info['device'],d.features,flush=True)
B=g.BufferUsage; T=g.TextureUsage
def buf(ar,usage=B.STORAGE):
 return d.create_buffer_with_data(data=ar,usage=usage|B.COPY_DST)
def bind(b):return {'buffer':b}
def txt(w,h,fmt='rgba16float',src=None,n=1,L=1):
 t=d.create_texture(size=(w,h,n),format=fmt,usage=T.TEXTURE_BINDING|T.COPY_DST|T.RENDER_ATTACHMENT|T.COPY_SRC,mip_level_count=L)
 if src is not None:
  arr=np.asarray(src,dtype={'rgba8unorm':np.uint8,'rgba16float':np.float16,'r8unorm':np.uint8}[fmt]).reshape(n,h,w,-1)
  for j in range(L):
   d.queue.write_texture({'texture':t,'mip_level':j},np.ascontiguousarray(arr),{'bytes_per_row':arr.strides[-3],'rows_per_image':h},(w,h,n))
   if j+1==L:break
   arr=arr.reshape(n,h//2,2,w//2,2,4).mean(axis=(2,4)).astype('u1')
   w//=2;h//=2
 return t
def sam(mode='repeat'):return d.create_sampler(address_mode_u=mode,address_mode_v=mode,mag_filter='linear',min_filter='linear',mipmap_filter='linear')
width,height=896,504
def make(s):return txt(width,height,s)
def rgb(*v):return txt(1,1,src=v).create_view()
def constTex(n,x=0,layer=False):return txt(1,1,'r8unorm',[x]*n,n).create_view(dimension='2d-array' if layer else '2d')
def lookup(v):return txt(1,1,src=v*2,n=2).create_view(dimension='2d-array')
def norm(v):return v/np.linalg.norm(v)
def ask(c,aim=None):return np.array(c,dtype=float)
def camera():
 C=np.zeros(408,'f');
 C[48:64]=[*norm(ask([.46,.52,-.74])),.759,.295,.395,.545,.11,1.35,1.134,.898,5.10,.16,9.,1.,0.]
 C[68:72]=[1000,0,0,0];C[72]=C[77]=C[82]=1.
 C[104:112]=[0,1,1728,448,1568,0,0,0]
 C[140:156]=[154,3,12,9,12,144,112,68,1,0,0,1/4096,0,0,1,1]
 C[160:168]=[1,1,0,0,0,1,0,0];C[170]=-1
 for i in range(16):
  t=i*2.399963;r=sqrt(i+.5);C[280+4*i:284+4*i]=[cos(t)*r,sin(t)*r,cos(t),sin(t)]
 return C
C=camera()
def local(target,eye,f):
 s=int(C[108])+24
 road=np.fromfile('spine.bin','f').reshape(-1,12)
 x,y,z=road[s,:3],road[s,4:7],norm(road[s+1,:3]-road[s-1,:3])
 def xyz(a):return x+y*a[0]+[0,a[1],0]+z*a[2]
 e=xyz(eye);fw=norm(xyz(target)-e);r=norm(np.cross(fw,[0,1,0]));t=np.cross(r,fw)
 m=np.array([r*(height/width/f),t/f,fw*(6900/(6900-.085)),fw],dtype='f')
 ext=(-(m.astype(float)@e)).astype('f');ext[2]-=.085*6900/(6900-.085)
 C[:16]=np.vstack((m.T,ext)).ravel()
 C[32:48]=[*e,5.1,*fw,f,*r,width/height,*t,0]

ubo=buf(C,B.UNIFORM)
col=make('rgba16float');dep=make('rgba8unorm');dst=make('rgba8unorm');ds=make('depth32float')

prev=np.zeros(16,"f");prev[14]=1
mat=txt(1024,1024,'rgba8unorm',np.fromfile('road.bin','u1'),2,11)
bindings={0:bind(ubo),1:sam(),2:sam('clamp-to-edge'),4:mat.create_view(dimension='2d-array'),5:constTex(64,128,True),
8:col.create_view(),9:dep.create_view(),12:rgb(.24,.45,.72,0),13:rgb(0,0,1,0),14:constTex(1),15:bind(buf(Path('spine.bin').read_bytes())),20:rgb(0,0,0,0),22:rgb(0,0,0,0),23:rgb(0,0,0,0),40:rgb(0,0,0,0),41:bind(buf(prev,B.UNIFORM)),43:rgb(0,0,0,0),42:bind(buf(bytes(48))),50:bind(buf(bytes(120000))),55:rgb(.4,.56,.78,1),56:lookup([1,1,1,1]),57:lookup([0,0,0,0]),58:bind(buf(bytes(1024))),59:constTex(1,128)}
def geom(src):
 # workaround for the GL loader's depth textureLoad validator and use a clear sky
 src=src[:src.index('fn sunVisibility(')]+'fn sunVisibility(p:vec3f,n:vec3f,count:i32)->f32{return 1.;}\n'+src[src.index('fn light(p:'):]
 src=src[:src.index('fn forestAir(')]+'''fn forestAir(dir:vec3f,z:f32,pixel:vec2f)->vec3f{return vec3f(0.);}
 '''+src[src.index('@fragment fn bounceFS'):]
 src=src.replace('var depth:texture_depth_2d','var depth:texture_2d<f32>')
 src=re.sub(r'textureLoad\(depth,.*?,0\)',r'bitcast<f32>(pack4x8unorm(\g<0>))',src)
 src=src.replace('@fragment fn shade(v:V)->@location(0)vec4f','fn probeShade(v:V)->vec4f')
 src+="""
 struct ColourDepth{@location(0) c:vec4f,@location(1) z:vec4f}
 @fragment fn roadFS(v:V)->ColourDepth{return ColourDepth(probeShade(v),unpack4x8unorm(bitcast<u32>(v.clip.z)));}
 """
 return src
def pipeline(s,vs,fs,fmts,z=False,attributes=False):
 opts={}
 if z:opts['depth_stencil']=dict(format='depth32float',depth_write_enabled=True,depth_compare='less-equal')
 layout=[]
 if attributes:layout=[dict(array_stride=40,attributes=[dict(shader_location=i,format=f,offset=i*12)for i,f in enumerate(['float32x3','float32x3','float32x4'])])]
 return d.create_render_pipeline(layout='auto',vertex={'module':s,'entry_point':vs,'buffers':layout},fragment={'module':s,'entry_point':fs,'targets':[dict(format=f) for f in fmts]},**opts)
def group(p,b):
 return d.create_bind_group(layout=p.get_bind_group_layout(0),entries=[dict(binding=i,resource=bindings[i])for i in b])
def draw(e,targets,p,g,inds=None,verts=None):
 colors=[dict(view=t.create_view(),load_op='clear',store_op='store',clear_value=(0,0,128./255.,63./255.) if t is dep else (.06,.16,.3,1)) for t in targets]
 opts={}
 if inds:opts['depth_stencil_attachment']=dict(view=ds.create_view(),depth_clear_value=1,depth_load_op='clear',depth_store_op='store')
 q=e.begin_render_pass(color_attachments=colors,**opts);q.set_pipeline(p);q.set_bind_group(0,g)
 if inds:
  q.set_index_buffer(inds,'uint32')
  q.draw_indexed(inds.size//4,1,0,0,int(C[108])-6)
  if verts:
   geo,bgeo,vb,idx=verts
   q.set_pipeline(geo);q.set_bind_group(0,bgeo);q.set_vertex_buffer(0,vb);q.set_index_buffer(idx,'uint32');q.draw_indexed(idx.size//4)
 else:q.draw(3)
 q.end()
# Optional GPU ring, using the exact production formation, compaction, mineral and horizon passes.
from functools import lru_cache
@lru_cache(3)
def bed_material(at,gravel,level,tracked):
 j=files[0].read_text(encoding='utf8')
 path=j.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0]
 code=j.split('const reliefCode=`',1)[1].split('`;',1)[0].replace('`+roadLookupWGSL+`',path)
 module=d.create_shader_module(code=code)
 sx=2 if level>=2 else 1;sy=2 if level>=3 else 1
 surf=d.create_texture(size=(1024*sx,4096*sy,1),format='rgba16float',usage=T.TEXTURE_BINDING|T.STORAGE_BINDING).create_view()
 # Draw 24 m each side of the inspection area, plus horizon margin.
 base=(int(at*48)-1152)*sy;rows=2304*sy
 param=buf(np.array([base,rows,gravel,level],np.int32),B.UNIFORM)
 heights=d.create_buffer(size=sx*sy*1024*4096*4,usage=B.STORAGE)
 resources=[bind(param),bindings[1],bindings[2],bindings[4],bindings[5],bindings[14],bind(heights),surf]
 enc=d.create_command_encoder()
 for name,indices in zip(['formation','compaction','mineral','horizon'],[[0,1,2,3,5,6],[0,2,4,6],[0,1,2,3,4,5,6],[0,6,7]]):
  pipeline=d.create_compute_pipeline(layout='auto',compute={'module':module,'entry_point':name})
  group=d.create_bind_group(layout=pipeline.get_bind_group_layout(0),entries=[dict(binding=i,resource=resources[i]) for i in indices])
  cp=enc.begin_compute_pass()
  cp.set_pipeline(pipeline);cp.set_bind_group(0,group);cp.dispatch_workgroups(64*sx,(rows+7)//8);cp.end()
 d.queue.submit([enc.finish()])
 return surf

idle=bindings[5]
loose=None
if list(Path('.').glob('tracks-*.bin')):
 track=txt(512,4097,'r8unorm',n=64)
 for label in Path('.').glob('tracks-*.bin'):
  tile=int(label.stem.split('-')[-1])
  d.queue.write_texture({'texture':track,'origin':(0,0,tile)},label.read_bytes(),{'bytes_per_row':512},(512,4097,1))
 loose=track.create_view(dimension='2d-array')
onroad='brake' in os.getenv('CASES','')
pairs=[('brake','chase'),('brake','close'),('gravel','close')] if onroad else [('mud','chase'),('mud','close'),('snow','close')]
damage='cracks' in os.getenv('CASES','')
if damage:pairs=[('cracks','chase'),('milling','chase'),('reclaimed','close')]
if len(files)==2: board=txt(2*width,len(pairs)*height,'rgba8unorm')
def shot(file,index):
 name=['current','previous'][index]
 src=geom(shader(file.read_text(encoding='utf8')))
 stride=403 if 'i/403u' in src else 393
 module=d.create_shader_module(code=src)
 scene=pipeline(module,'fineRoad','roadFS',['rgba16float','rgba8unorm'],True)
 entry=[0,1,2,4,5,12,13,14,15,22,23,50,55,56,57,58,59]
 I=(np.arange(stride-1)[None,:]+stride*np.arange(60*12)[:,None]).ravel()
 ib=buf((I[:,None]+np.array([0,1,stride+1,0,stride+1,stride])).astype('u4'),B.INDEX)
 post=pipeline(module,'fullscreen','finish',['rgba8unorm'])
 bounce=pipeline(module,'fullscreen','bounceFS',['rgba16float'])
 mode=int(os.getenv('MODE','2'))
 div=2 if mode>1 else 4
 I=txt(ceil(width/div),ceil(height/div))
 bindings[40]=rgb(0,0,0,0)
 bgg=group(bounce,[0,2,8,9,40,41,43])
 bindings[40]=I.create_view()
 pp=group(post,[0,2,8,9,20,40])
 views={'chase':[[.49,0.,.54],[.3,2.6,-4.55],.37],'close':[[1.36,.04,-.36],[.55,.74,-1.23],.32],'wide':[[.35,.04,-1.72],[-1.58,1.8,-3.45],.36],'macro':[[1.34,.025,-.48],[1.1,.44,-.86],.33],'top':[[.55,.03,-1.7],[.55,2.83,-1.78],.406]}
 views.update(json.loads(os.getenv('CUSTOM','{}')))
 for weather in os.getenv('CASES','mud,snow,dirt,deep').split(','):
  bindings[5]=loose if weather=='gravel' else idle
  meta=json.load(open('surfprobe-'+weather+'.json'))
  bindings[59]=txt(256,4096,'r8unorm',np.fromfile('surfprobe-'+weather+'.bin','u1')).create_view()
  if int(os.getenv('RELIEF','3')):
   bindings[13]=bed_material(meta['at'],meta['gravel'],int(os.getenv('RELIEF','3')),weather=='gravel')
  bg=group(scene,entry)
  for kind in os.getenv('VIEWS','chase,close,top').split(','):
   C[:]=camera();C[108]=meta['at']
   local(*views[kind])
   C[148]=mode>0;C[161]=mode>1;C[160]=1;C[47]=meta['gravel']
   C[176:180]=meta['wx'];rain=C[177]
   C[60]+=.43*rain;C[62]+=.91*rain
   C[56:59]*=1-.52*rain;C[54]+=.087*rain;C[53]+=.067*rain
   C[48:51]=norm(ask(json.loads(os.getenv('SUN','[0.46,0.52,-0.74]'))))
   d.queue.write_buffer(ubo,0,C)
   e=d.create_command_encoder()
   draw(e,[col,dep],scene,bg,ib)
   draw(e,[I],bounce,bgg)
   draw(e,[dst],post,pp)
   d.queue.submit([e.finish()])

   write(dst,f'road-{weather}-{kind}-{name}.png',width,height)
   if len(files)==2 and (weather,kind) in pairs:
    enc=d.create_command_encoder()
    row=pairs.index((weather,kind))
    enc.copy_texture_to_texture({'texture':dst},{'texture':board,'origin':((1-index)*width,row*height,0)},(width,height,1))
    d.queue.submit([enc.finish()])
for i,file in enumerate(files):shot(file,i)
if len(files)==2:write(board,'Pikes-Peak-Road.png' if damage else 'Pikes-Peak-Surface.png' if onroad else 'Pikes-Peak-Ruts.png',width*2,height*len(pairs))
os.chdir(target.parent)
work.cleanup()
