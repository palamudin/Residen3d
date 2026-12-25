"""Render a turntable from an actual packed Virek. Requires Node, numpy, wgpu-py and Pillow.
A studio replaces the scenery and weather. Material and wheel code
comes from the game, as do the geometry, tyre dimensions, rest offsets and grade.
"""
import argparse, json, re, subprocess, tempfile
from pathlib import Path
import numpy as np
from PIL import Image
import wgpu
import gallery

def shader(html,impact=False):
    code=json.JSONDecoder().raw_decode(html.split('const shader=',1)[1])[0].replace('// LOOKUP',html.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])
    code=code.replace('reliefAt(track).w-C.roadY[w-1]','0.').replace('p.y-=tread(a.x,a.y)*edgeWeight(a.x);','p.y-=0.;')
    # No dynamic dome, terrain, damage map or tree textures in this fixture.
    exclude="canopy|incidentLight" if impact else "canopy|fissures|incidentLight"
    code=re.sub(r'textureSampleLevel\((?:'+exclude+r'),[a-zA-Z]+,[^;]*?,0\.\)', 'vec4f(0.)',code)
    code=code.replace('let skyLight=skyCol(r)*','let skyLight=softbox(r)*')
    origin=code.index('fn sunVisibility(')
    start=code.index('let dp=p-C.body.xyz;',origin)
    # Keep the game's local shadow lookup for a single parked vehicle.
    code=code[:origin]+'''fn sunVisibility(p:vec3f,n:vec3f,count:i32)->f32{
 let nd=sat(dot(n,C.sun.xyz));
 var sky=1.;let direct=1.;
 '''+code[start:]
    ink='v.a' if re.search(r'fn carPaint\([^)]*?(ink|srgb):vec4f',code) else 'v.a.xyz'
    code+="""
@fragment fn masthead(v:SkyV)->@location(0) vec4f{
 let ink=textureLoad(canopy,vec2i(v.clip.xy),0);
 let base=mix(vec3f(.028,.064,.099),vec3f(.084,.141,.191),sat(v.uv.x*.85+v.uv.y*.27));
 return vec4f(mix(base,ink.rgb,ink.a),1.);
}
fn softbox(ray:vec3f)->vec3f{
 let h=smoothstep(0.,.72,ray.y);
 let band=1.-smoothstep(.041,.061,abs(ray.y+.14*ray.x-.49));
 return mix(vec3f(.86,.93,.99),vec3f(.28,.43,.72),h)+vec3f(1.4)*band;
}
@vertex fn kitVS(i:WIn)->V{return getWorld(i);}
@fragment fn kitFS(v:V)->@location(0) vec4f{
 let p=v.p;let n=normalize(v.n);let k=i32(round(v.a.w));
 let vis=sunVisibility(p,n,5);
 let c=carPaint(p,n,C.sun.xyz,KIT_INK,k,vis);
 return vec4f(raceSdr(c,v.clip.xy/C.met.xy),1.);
}
@fragment fn studio(v:SkyV)->@location(0) vec4f{
 let ray=C.aim.xyz+(2.*v.uv.x-1.)*C.right.xyz*C.aim.w*C.right.w+(1.-2.*v.uv.y)*C.up.xyz*C.aim.w;
 let p=C.eye.xyz-ray*C.eye.y/min(-.00001,ray.y);
 let a=abs(p.xz)-vec2f(.71,1.65);
 let dist=max(0.,length(max(a,vec2f(0.)))+min(max(a.x,a.y),0.));
 let tyre=length(abs(p.xz)-vec2f(.791+C.fill.w,1.365));
 // A broad area light in the studio. Filter the actual silhouette on the
 // floor only, keeping the car's local shadow lookup sharp on the paint.
 var shade=1.;
 if(max(abs(p.x),abs(p.z))<4.){
  let sun=carSun(p);let uv=sun.xy*vec2f(.5,-.5)+.5;
  if(max(abs(sun.x),abs(sun.y))<.935){
   var total=0.;var weight=0.;
   for(var j=0;j<48;j++){
    let f=f32(j);let r=sqrt((.5+f)/48.);
    let u=vec2f(cos(f*2.39996),sin(f*2.39996));
    let a=1.-.82*r*r;
    let samplePos=uv+.014*r*u;
    total+=a*textureSampleCompareLevel(carDepth,shadSampler,samplePos,sun.z-.006);
    weight+=a;
   }
   shade=total/weight;
  }
 }
 let value=mix(.49,1.,shade)*(1.-.81*exp(-dist*dist*2.8))*(1.-.83*exp(-tyre*tyre*22.));
 let bg=mix(vec3f(.229,.244,.279),vec3f(.491,.56,.674),1.-v.uv.y);
 let floorLight=mix(vec3f(.236,.251,.283),bg,smoothstep(3.,8.,length(p.xz)));
 var c=raceSdr(floorLight*value,v.uv);
 if(C.fill.x>.5){
  if(v.clip.y<1.5){c=vec3f(.95,.97,.995);}
  if(C.fill.y<.5&&v.clip.y<74.){
   let ink=textureLoad(canopy,vec2i(v.clip.xy)+vec2i(0,158+74*i32(C.fill.z)),0);
   c=mix(c,ink.rgb,ink.a);
  }
 }
 return vec4f(c,1.);
}
""".replace("KIT_INK",ink)
    if impact:
        # No contact shadows under missing wheels.
        code=code.replace('let tyre=length(abs(p.xz)-vec2f(.791+C.fill.w,1.365));',"""
 var tyre=9.;
 for(var k=0;k<4;k++){
  if(C.corners[k].p.w<.5){
   let hub=vec2f(select(-.791,.791,k%2==1)+C.wheels[k].w,select(1.365,-1.365,k>=2));
   tyre=min(tyre,length(p.xz-hub-C.hubs[k].xz));
  }
 }
 """)
    return code

def norm(x):return x/np.linalg.norm(x)
def packet(settings,view,width,height):
    x,y,z=view[:3]
    eye=np.array([x,y,z],dtype=np.float32);aim=norm(np.array(view[4] if len(view)>4 else [0.,.783 if len(view)>3 else .753,.01])-eye)
    right=norm(np.cross([0.,1.,0.],aim));up=np.cross(aim,right)
    aspect=width/height;angle=view[3] if len(view)>3 else .176
    mat=np.zeros((4,4));mat[0,:3]=right/(angle*aspect);mat[1,:3]=up/angle;mat[3,:3]=aim
    if len(view)==4:mat[0,:3]+=.106*np.sign(z)*aim if abs(z)>1. else 0.
    u=np.zeros(428,np.float32);u[:16]=mat.T.ravel()
    u[32:35]=eye;u[36:39]=aim;u[39]=angle;u[40:43]=right;u[43]=aspect;u[44:47]=up
    u[48:51]=norm(np.array([np.sign(x or 1)*.72,.98,np.sign(z or 1)*.56]));u[56:59]=[.96,.927,.914]
    sun=u[48:51];uSun=norm(np.cross([0.,1.,0.],-sun));vSun=np.cross(-sun,uSun)
    light=np.zeros((4,4));light[0,:3]=uSun/56.;light[1,:3]=vSun/56.;light[2,:3]=-sun/5000
    u[16:32]=light.T.ravel()
    u[60:62]=[width,height];u[67]=1;u[69]=settings['lift']
    u[72]=u[77]=u[82]=1
    for j in range(4):u[86+4*j]=settings['radius']-.348-settings['lift']
    if settings['k']==3 and settings.get('wide'):
        u[87:100:4]=[-.059,.059,-.059,.059]
        u[55]=.059
    u[104:106]=[settings['tyre'],1.0];u[143]=16;u[160]=1;u[172:176]=3200
    u[180]=1+16*((settings['k']+1)%7)
    return u

class Renderer:
    def __init__(self,html,folder,width,height,samples,impact=False):
        self.samples=samples;self.impact=impact
        adapter=wgpu.gpu.request_adapter_sync()
        print(adapter.info['device'])
        d=self.d=adapter.request_device_sync()
        self.width,self.height=width,height
        self.module=d.create_shader_module(code=shader(html,impact))
        U=wgpu.BufferUsage;T=wgpu.TextureUsage
        self.font=gallery.lettering(d,html)
        if impact:
            self.cracks=d.create_texture(size=(2048,2048,1),format='r8unorm',usage=T.COPY_DST|T.TEXTURE_BINDING)
            self.clamp=d.create_sampler(mag_filter='linear',min_filter='linear')
        self.vertices=d.create_buffer_with_data(data=(folder/'vertices').read_bytes(),usage=U.VERTEX|U.STORAGE)
        self.data=json.loads((folder/'geometry.json').read_text())
        common=(folder/'indices').read_bytes()
        self.main=d.create_buffer_with_data(data=common,usage=U.INDEX)
        self.extra=[]
        for k in range(7):
            chunk=(folder/f'extra{k}').read_bytes()
            self.extra.append(d.create_buffer_with_data(data=chunk,usage=U.INDEX) if chunk else None)
        self.ub=d.create_buffer(size=428*4,usage=U.UNIFORM|U.COPY_DST)
        size=(width,height,1)
        self.color=d.create_texture(size=size,format='rgba8unorm',usage=T.RENDER_ATTACHMENT|T.COPY_SRC)
        self.ms=d.create_texture(size=size,sample_count=samples,format='rgba8unorm',usage=T.RENDER_ATTACHMENT) if samples>1 else None
        self.depth=d.create_texture(size=size,sample_count=samples,format='depth32float',usage=T.RENDER_ATTACHMENT)
        layout=[dict(array_stride=40,attributes=[dict(format=fmt,shader_location=i,offset=i*12) for i,fmt in enumerate(['float32x3','float32x3','float32x4'])])]
        self.light=d.create_texture(size=(1536,1536,1),format='depth32float',usage=T.RENDER_ATTACHMENT|T.TEXTURE_BINDING)
        self.sampler=d.create_sampler(compare='less-equal',min_filter='linear',mag_filter='linear')
        self.sun=self.pipe('shadowCar',None,layout)
        self.scene=self.pipe('kitVS','kitFS',layout);self.back=self.pipe('fullscreen','studio',[])

    def pipe(self,v,f,b):
        m=self.module
        pipe=self.d.create_render_pipeline(layout='auto',vertex=dict(module=m,entry_point=v,buffers=b),multisample=dict(count=self.samples if f else 1),fragment=dict(module=m,entry_point=f,targets=[dict(format='rgba8unorm')]) if f else None,depth_stencil=dict(format='depth32float',depth_write_enabled=bool(b),depth_compare='less-equal'))
        bg=self.d.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=[dict(binding=0,resource=dict(buffer=self.ub))]+([dict(binding=28,resource=self.light.create_view()),dict(binding=7,resource=self.sampler)] if f else [])+([dict(binding=23,resource=self.font.create_view())] if f=='studio' else [])+([dict(binding=22,resource=self.cracks.create_view()),dict(binding=2,resource=self.clamp)] if f=='kitFS' and self.impact else []))
        return pipe,bg

    def draw(self,k,view,tile=None,params=None):
        w,h=self.width,self.height;d=self.d
        state=packet(self.data[k],view,w,h)
        if params is not None:
            for a,b in [(84,100),(116,132),(172,176),(344,408)]:state[a:b]=params[a:b]
        if tile is not None:state[52:55]=[1,tile,k]
        d.queue.write_buffer(self.ub,0,state)
        enc=d.create_command_encoder()
        rp=enc.begin_render_pass(color_attachments=[],depth_stencil_attachment=dict(view=self.light.create_view(),depth_load_op='clear',depth_store_op='store',depth_clear_value=1.))
        rp.set_pipeline(self.sun[0]);rp.set_bind_group(0,self.sun[1]);rp.set_vertex_buffer(0,self.vertices)
        for idx in [self.main,self.extra[k]]:
            if idx is not None:rp.set_index_buffer(idx,'uint32');rp.draw_indexed(idx.size//4)
        rp.end()
        rp=enc.begin_render_pass(color_attachments=[dict(view=(self.ms or self.color).create_view(),resolve_target=self.color.create_view() if self.ms else None,load_op='clear',store_op='store',clear_value=(.2,.2,.2,1.))],depth_stencil_attachment=dict(view=self.depth.create_view(),depth_load_op='clear',depth_store_op='discard',depth_clear_value=1.))
        rp.set_pipeline(self.back[0]);rp.set_bind_group(0,self.back[1]);rp.draw(3)
        rp.set_pipeline(self.scene[0]);rp.set_bind_group(0,self.scene[1]);rp.set_vertex_buffer(0,self.vertices)
        for idx in [self.main,self.extra[k]]:
            if idx is not None:rp.set_index_buffer(idx,'uint32');rp.draw_indexed(idx.size//4)
        rp.end();d.queue.submit([enc.finish()])
        img=d.queue.read_texture(dict(texture=self.color),dict(bytes_per_row=4*w,rows_per_image=h),(w,h,1))
        frame=np.frombuffer(img,np.uint8).reshape(h,w,4).copy()
        assert frame[:,:,0].std()>12,'blank frame'
        return frame

views={'rear':(-5.32,2.89,-7.49),'front':(-5.32,2.64,7.49),'side':(-10.28,1.61,.14),'tail':(0.,2.76,-7.75),'nose':(0.,1.95,7.75),'roof':(-.1,11.,-.19)}
views.update(dict(rear3=(-6.76,1.89,-6.95,.148),side3=(-10.,1.66,.01,.14),front3=(-6.76,1.97,6.87,.148)))
if __name__=='__main__':
    p=argparse.ArgumentParser(__doc__)
    p.add_argument('game',type=Path);p.add_argument('output',type=Path)
    p.add_argument('--kits',default='012345');p.add_argument('--views',nargs='+',default=['rear','side','front'],choices=views)
    p.add_argument('--width',type=int,default=768)
    p.add_argument('--samples',type=int,default=4,choices=[1,4])
    p.add_argument('--sheet',action='store_true',help='Use three studio angles and the game masthead')
    args=p.parse_args()
    if args.sheet:
        args.width=gallery.WIDTH;args.views=['rear3','side3','front3']
    assert args.width%64==0 and args.width>=128
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['node',str(Path(__file__).with_name('mesh.cjs')),str(args.game),tmp],check=True)
        r=Renderer(args.game.read_text(),Path(tmp),args.width,args.width//2,args.samples)
        rows=[gallery.banner(r)] if args.sheet else []
        for k in map(int,args.kits):
            rows.append(np.concatenate([r.draw(k,views[v],i if args.sheet else None) for i,v in enumerate(args.views)],axis=1))
        image=np.concatenate(rows,axis=0)
        Image.fromarray(image).save(args.output);print(args.output,image.shape)
