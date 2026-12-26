"""Validate the actual standalone Mlaska pipeline descriptors and WGSL via wgpu-native.
Requires Node, Python 3 and wgpu 0.33.0. Only use trusted builds - extracts a JS fragment.
Run python native.py Camp-Mlaska-25.html or python native.py old-wgsl base.html.
"""
from pathlib import Path
import argparse, json, math, re, struct, subprocess
import wgpu
def sources(path,base):
    text=Path(path).read_text()
    if text.lstrip().startswith('<'):
        html=text
        text=json.loads(re.search('^const wgsl=(.*);$',html,re.M)[1])
    else:
        html=Path(base).read_text()
    # Use the same declarations and JS vertex layout logic as the browser.
    js=html[html.index(' function pipeline(key,v,f,layout,bindings)'):]
    js=js[:js.index(" progress(")]
    script="""const mod=null,fmt="rgba8unorm",pipes={},jobs=[],registry={},descs=[],
        d={createRenderPipelineAsync(desc){descs.push(desc);return Promise.resolve()}}
    """+js+"\nconsole.log(JSON.stringify([descs,registry]))"
    result=subprocess.run(['node','-'],text=True,input=script,capture_output=True,check=True)
    descs,registry=json.loads(result.stdout)
    return text,descs,registry
def snake(obj):
    if isinstance(obj,dict):
        return {re.sub('[A-Z]',lambda m:'_'+m[0].lower(),k):snake(v) for k,v in obj.items()}
    if isinstance(obj,list):
        return [snake(item) for item in obj]
    return obj
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input')
    parser.add_argument('base',nargs='?',default='base.html')
    parser.add_argument('--draw',action='store_true')
    parser.add_argument('--all',action='store_true',help='include unrelated graphics pipelines')
    args=parser.parse_args()
    shader,descs,registry=sources(args.input,args.base)
    adapter=wgpu.gpu.request_adapter_sync()
    print('Adapter',adapter.info['device'],adapter.info['backend_type'],'wgpu',wgpu.__version__)
    if 'runState' in shader and adapter.info['backend_type'] == 'OpenGL':
        raise SystemExit('Use Vulkan / Metal / D3D12. wgpu 0.33 GLES panics on 17 combined textures.')
    device=adapter.request_device_sync()
    module=device.create_shader_module(label='Mlaska',code=shader)
    info=module.get_compilation_info_sync()
    for message in info: print(message)
    print('PASS. Native WGSL validation.',len(shader),'characters,',len(info),'diagnostics.')
    entries={}
    failures=[]
    for desc in descs:
        key=desc['label']
        if not args.all and key not in ('orbitMap','capStep','sea','breaker','spray','mirrorReduce','cacheBlend','shoalStones','splitFlow','carryRun','foldFoam'): continue
        d=snake(desc)
        d['vertex']['module']=module
        d['fragment']['module']=module
        try:
            p=device.create_render_pipeline(**d)
            entries[key]=p
        except Exception as err:
            print('FAILED pipeline',key,str(err)[:335])
            failures.append(key)
    print('PASS. Created',len(entries),'native render pipelines using HTML declarations.',', '.join(entries))
    if args.draw:
        smoke(device,entries['breaker'],registry['breaker'],shader)
    if failures: raise SystemExit('Native backend failures: '+', '.join(failures))

def smoke(dev,pipe,bindings,shader):
    """One real indexed breaker patch on synthetic textures. Read back RGBA16F.
    The artificial lighting, camera and floor are not intended to preview the scene.
    """
    import array
    W=H=64
    T,B=wgpu.TextureUsage,wgpu.BufferUsage
    textures={}
    buffers={}
    def stone(x,z):
        return max(rad*math.sqrt(max(0,1-((x-x0)/rx)**2-((z-z0)/rz)**2))
                    for x0,z0,rx,rz,rad in ((-.039,.041,.018,.013,.013),(.01,-.032,.017,.012,.017),(.036,.026,.013,.016,.014),(-.018,-.014,.008,.01,.009)))
    def binding(idx):
        label='test-'+str(idx)
        if idx in (0,32,35,36,37,41,43,48,49):
            size={0:304,32:512*1024,35:41*513*32,36:4096,37:24*1024,41:40*320*4,43:16,48:2048*1024*4,49:16}[idx]
            buffers[idx]=dev.create_buffer(label=label,size=size,usage=(B.UNIFORM if idx in (0,43) else B.STORAGE)|B.COPY_DST)
            return {'buffer':buffers[idx]}
        if idx in (2,4,7):
            return dev.create_sampler(compare='less-equal') if idx==4 else dev.create_sampler(mag_filter='linear',min_filter='linear')
        kind=re.search(r'@binding\('+str(idx)+r'\)\s*var\s+\w+\s*:\s*(texture_\w+)',shader)[1]
        # 1x1 and 4x4 inputs suffice for the zero fields. Floor range must
        # match target dimensions as the shader fetches it by pixel number.
        count=16 if kind in ('texture_2d_array','texture_3d') else 1
        w,h=(W,H) if idx==5 else (4096,1024) if idx==25 else (2048,512) if idx in (44,45,46,47) else (4,4)
        fmt={3:'depth24plus',25:'rgba8unorm' if 'foldFoam' in shader else 'rg8unorm' if 'runState' in shader else 'r8unorm',45:'r8unorm'}.get(idx,'rgba16float')
        tex=dev.create_texture(label=label,size=(w,h,count),dimension='3d' if kind=='texture_3d' else '2d',format=fmt,usage=T.TEXTURE_BINDING|T.COPY_DST|(T.RENDER_ATTACHMENT if idx==3 else 0))
        textures[idx]=tex
        if idx==3:
            cmd=dev.create_command_encoder()
            rp=cmd.begin_render_pass(color_attachments=[],depth_stencil_attachment=dict(view=tex.create_view(),depth_clear_value=1,depth_load_op='clear',depth_store_op='store'))
            rp.end();dev.queue.submit([cmd.finish()])
        if idx in (6,12,13,19):
            c={6:(.18,.46,.89,1),12:(.19,.54,.91,1),13:(1,1,1,1),19:(.17,.23,.30,1)}[idx]
            dev.queue.write_texture({'texture':tex},struct.pack('<4e',*c)*(w*h),{'bytes_per_row':w*8},(w,h,1))
        if idx==5:
            # Reconstruct the visible stone tops in the test patch. The
            # synthetic orthographic fixture uses metric eye distance.
            field=bytearray()
            for j in range(h):
                for k in range(w):
                    x=((k+.5)/w*2-1)/12;z=((j+.5)/h*2-1)/14
                    top=stone(x,z)
                    f=.67+.18*math.cos(310*x-36*z)+.13*math.sin(z*402+x*129)+top*11.
                    field+=struct.pack('<4e',.43*f,.23*f,.11*f,math.sqrt(x*x+z*z+(1-top)**2))
            dev.queue.write_texture({'texture':tex},field,{'bytes_per_row':w*8},(w,h,1))
        if idx==25:
            field=bytearray()
            for j in range(-32,32):
                for k in range(-32,32):
                    x=(k+.5)/128; z=(j+.5)/128-.008*x*x
                    field.append(round(255*stone(x,z)/.046789))
                    if fmt=='rg8unorm': field.append(0)
                    if fmt=='rgba8unorm': field.extend((0,0,0))
            dev.queue.write_texture({'texture':tex,'origin':(2016,352,0)},field,{'bytes_per_row':len(field)//64},(64,64,1))
        return tex.create_view(dimension={'texture_3d':'3d','texture_2d_array':'2d-array'}.get(kind,'2d'))
    bind=dev.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=[{'binding':i,'resource':binding(i)} for i in bindings])
    # At one 16x8 panel centred on x=0 and z=0.
    indices=array.array('I')
    for j in range(8):
        for i in range(16):
            k=j*17+i
            indices.extend([k,k+1,k+17,k+1,k+18,k+17])
    ib=dev.create_buffer_with_data(data=indices,usage=B.INDEX)
    knots=array.array('I',[0]*2053)
    knots[2052]=(644<<7)|(1<<18)|(1<<21)|(1<<24)
    for col in range(17): knots[2+col]=4*(120+col-8)
    dev.queue.write_buffer(buffers[37],0,knots)
    target=dev.create_texture(size=(W,H,1),format='rgba16float',usage=T.RENDER_ATTACHMENT|T.COPY_SRC)
    zbuffer=dev.create_texture(size=(W,H,1),format='depth24plus',usage=T.RENDER_ATTACHMENT)
    color=[dict(view=target.create_view(),load_op='clear',store_op='store',clear_value=(0,0,0,0))]
    zbuf=dict(view=zbuffer.create_view(),depth_load_op='clear',depth_store_op='discard',depth_clear_value=1)
    def draw(depth,speed,t):
        if 43 in buffers: dev.queue.write_buffer(buffers[43],0,array.array('f',[0.,1.,.005,1.]))
        if 44 in textures:
            # A synthetic sample of the four return channels. One branch
            # bends round each side of the central clast. Negative u runs
            # seaward. The static coarse depth and flow are held constant.
            field=bytearray()
            for j in range(-32,32):
                for k in range(-32,32):
                    x=(k+.5)/64; u=(j+.5)/64
                    rise=math.sin(53*u+6.7*t+17*x)
                    split=math.exp(-((u+.014)/.053)**2)
                    dx=x+.018
                    crest=.33*rise*split
                    side=.49*math.tanh(74*dx)*split
                    diverge=abs(dx)-.024*split
                    head=.55*math.exp(-((diverge-.007)/.015)**2)
                    excess=head-.27*math.exp(-((dx/.013)**2))*split
                    beads=.08*head*split
                    field+=struct.pack('<4e',excess,side,crest,beads)
            dev.queue.write_texture({'texture':textures[44],'origin':(992,160,0)},field,{'bytes_per_row':64*8},(64,64,1))
        vp=[12,0,0,0, 0,0,-.4,0, 0,-14,0,0, 0,0,.5,1]
        # Only the clock and the signed column state change across frames.
        view=vp+[0,1,0,t, 1,0,0,.0833, 0,0,-1,.0714, 0,-1,0,0, W,H,1,.14,
            .6,.8,0,.3, 0,6.8,.33,.04, 0,1,1,0, 1,1,.96,t, .48,.52,.6,.22,
            1,1,0,0, 0,0,12,0, 0,6.8,5.8,0,0,0,.04,1,1,1,0,.91]
        dev.queue.write_buffer(buffers[0],0,array.array('f',view))
        row=array.array('f')
        for i in range(513):
            z=(i-120)*.01
            row.extend([z,depth,z,0,depth,0,speed,0])
        dev.queue.write_buffer(buffers[35],0,row*41)
        cmd=dev.create_command_encoder()
        rp=cmd.begin_render_pass(color_attachments=color,depth_stencil_attachment=zbuf)
        rp.set_pipeline(pipe);rp.set_bind_group(0,bind);rp.set_index_buffer(ib,'uint32')
        rp.draw_indexed(len(indices));rp.end()
        dev.queue.submit([cmd.finish()])
        raw=dev.queue.read_texture({'texture':target},{'bytes_per_row':8*W},(W,H,1))
        px=list(struct.iter_unpack('<4e',raw))
        assert all(math.isfinite(channel) for sample in px for channel in sample)
        return px
    dry=draw(0,0,5)
    assert not any(p[3] for p in dry)
    for depth in [.003,.009,.022]:
        a=draw(depth,-.61,5);b=draw(depth,-.61,5.10)
        repeat=draw(depth,-.61,5)
        assert a==repeat,'different output at identical time and state'
        covers=sum(p[3]>.3 for p in a)
        assert covers>W*H*.15,(depth,covers)
        common=[i for i in range(len(a)) if min(a[i][3],b[i][3])>0]
        assert common
        diff=sum(abs(a[i][j]-b[i][j]) for i in common for j in range(3))/(3*len(common))
        print('PASS synthetic breaker readback,',int(depth*1000),'mm, wet',covers,'of',len(a),'100 ms RGB MAE',round(diff,7))
    print('PASS. Native indexed draw, clear dry patch, finite wet pixels.')

if __name__=='__main__': main()
