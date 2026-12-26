"""Inspect wind-only waves using the shipped JS spectrum, WebGPU IFFT and WGSL projection.

python3 qa/spectrum31.py Camp-Mlaska-30.html --frames 8
Requires Node, NumPy, wgpu-py 0.33 and a WebGPU adapter. Use trusted builds only.
The controlled planes isolate wave generation from incident swash, sky, rain
impacts and bottom relief. Each frame samples a 96 x 96 patch on four planes.
Centres move within the cove to reduce bias from individual large swells.
4sd is four standard deviations of the sampled projected heights in cm.
geom MSS is mean square elevation gradient in undisplaced material space.
wave MSS is mean square optical wave slope with the inverse Jacobian, before
foam, rain impacts, shoreline, view corrections and the geometric normal mix.
GGX RMS is the unresolved wave width. J<0 measures reversed horizontal maps.
Aspect is major/minor RMS geometric slope from the 2x2 covariance. A value
near one means isotropic slopes. Larger values indicate aligned crests.
Optional --developed and --chop override the two newer temporal wind controls.
For an instantaneous step, use --wind 13 --gust-from 1.1 --age 0 1 5 30 90.
For each age, the same sample points, simulation times and FFT phases are
used. The clock starts at t=120.53 to permit up to 120 s of wind history.
The original app's temporal response functions supply the three wind inputs.
"""
import argparse, json, re, subprocess, math
from pathlib import Path
import numpy as np
import wgpu

def extract(page):
    if page.is_dir():
        text = re.sub(r'%%([\w.-]+)%%',lambda m:(page/m[1]).read_text(),(page/'main.html').read_text())
        shader = re.sub(r'%%([\w.-]+)%%',lambda m:(page/m[1]).read_text(),(page/'wgsl').read_text())
    else:
        text = page.read_text()
        shader = json.loads(re.search(r'^const wgsl=(.*);$',text,re.M)[1])
    js = text[text.index('function mlaskaSpectrum('):text.index('async function makeSpectrum(')]
    js += '\nprocess.stdout.write(Buffer.from(spectrumBank().buffer));'
    bank = subprocess.run(['node','-'],input=js.encode(),stdout=subprocess.PIPE,check=True).stdout
    kernel = re.search(r'const oceanKernel\s*=\s*\x60(.*?)\x60',js,re.S)[1]
    assert len(bank)==4*81920*16
    # Use the actual material gradient, including its pixel-footprint cutoffs
    # and inverse Jacobian. The flat test has no foam or contact disturbance.
    frag=shader[shader.index('@fragment fn water('):]
    gradient=frag[frag.index('let spectra=shoalSpectrum('):frag.index('let showerHit=')]
    gradient=gradient.replace('in.motion.x','0.').replace('in.motion.y','0.').replace('in.wash.z','0.').replace('in.wash.y','0.').replace('in.film','0.')
    lengths = [float(s) for s in re.search(r'CASC\s*=\s*\[([^\]]+)\]',js)[1].split(',')]
    assert len(lengths)==5
    # Supply a different eye altitude for each plane. Keep the original
    # projected-wave function body and all mesh LOD transitions intact.
    start=shader.index('fn detailedSea(')
    projection=shader[start:shader.index('\n}',start)+2]
    projection=projection.replace('fn detailedSea(q:vec2f,h:f32)','fn probeDetail(q:vec2f,h:f32,eyeY:f32)')
    projection=projection.replace('C.eye.xyz','vec3f(C.eye.x,eyeY,C.eye.z)')
    harness='''
@group(0) @binding(55) var<storage,read_write> probeOut:array<vec4f>;
@compute @workgroup_size(8,8)
fn probe(@builtin(global_invocation_id) id:vec3u){
 let dim=96u;
 let j=id.z;
 let depth=array<f32,4>(.45,1.2,4.2,4.2)[j];
 let range=array<f32,4>(2.5,7.,2.5,24.)[j];
 let step=array<f32,4>(.034,.07,.034,.16)[j];
 let uv=vec2f(id.xy)-vec2f(f32(dim)*.5);
 let centre=C.eye.xz;
 let matCoord=centre+uv*step;
 let eye=vec3f(centre.x,range,centre.y);
 let qx=vec2f(step,0.); let qy=vec2f(0.,step);
 let p0=probeDetail(matCoord,depth,range);
 let dx=probeDetail(matCoord+qx*.5,depth,range)-probeDetail(matCoord-qx*.5,depth,range);
 let dy=probeDetail(matCoord+qy*.5,depth,range)-probeDetail(matCoord-qy*.5,depth,range);
 let px=qx+dx.xz; let py=qy+dy.xz;
 let h=max(.0001,depth+p0.y); let stockDepth=h;
 let foot=range*.00087; let matPixel=foot;
 let q=matCoord+p0.xz;
 let t=C.eye.w;
 let pos=vec3f(q.x,p0.y,q.y);
 let dist=length(pos-eye);
 GRADIENT
 let idx=((j*dim+id.y)*dim+id.x)*2u;
 probeOut[idx]=vec4f(p0.y,dx.y/step,dy.y/step,area/baseArea);
 probeOut[idx+1u]=vec4f(normalWave,spectra.rough,surge);
}'''.replace('GRADIENT',gradient)
    history=''
    if 'function windSeaState(' in text:
        i=text.index('function windSeaState(')
        history=text[i:text.index('\n}',i)+2]
        i=text.index('let windRun=0,canopyWind=0,windAt=-1')
        history+='\n'+text[i:text.index('\n }',i)+3]
    return bank,kernel,shader+'\n'+projection+'\n'+harness,lengths,history


def temporal(history,initial,wind,age,frames):
    # Run once per requested age. The worker clocks are integrated in JS.
    if not history or not (0<=age<=120):
        raise ValueError('Wind steps require windSeaState and an age in [0,120]')
    js='function sample(t,u0,u1,a){\n'+history+"""
        const windPacket=windSeaState()
        windPacket(t-a,u0)
        const packet=windPacket(t,u1)
        carryWind(t-a,u0)
        carryWind(t,u1)
        return [...packet,canopyWind,windRun]
    }
    const [u0,u1,a,n]=JSON.parse(process.argv[2])
    console.log(JSON.stringify(Array.from({length:n},(_,i)=>sample(120.53+i*2.879,u0,u1,a))))"""
    params=json.dumps([initial,wind,age,frames],allow_nan=False)
    return json.loads(subprocess.run(['node','-',params],input=js.encode(),stdout=subprocess.PIPE,check=True).stdout)


def execute(page,winds,frames,rain,developed,chop,initial,ages):
    bank,kernel,shader,lengths,history=extract(page)
    adapter=wgpu.gpu.request_adapter_sync()
    print('Adapter',adapter.info['device'],adapter.info['backend_type'],page.name,flush=True)
    d=adapter.request_device_sync()
    q=d.queue
    B,T=wgpu.BufferUsage,wgpu.TextureUsage
    def buffer(n,flags=B.STORAGE):return d.create_buffer(size=n,usage=flags|B.COPY_DST)
    levels=4 if re.search(r'fn\s+filterWind\s*\(',kernel) else 1
    tex=d.create_texture(size=(128,128,10),format='rgba16float',mip_level_count=levels,usage=T.STORAGE_BINDING|T.COPY_SRC|T.TEXTURE_BINDING)
    view=tex.create_view(dimension='2d-array')
    image=tex.create_view(dimension='2d-array',base_mip_level=0,mip_level_count=1)
    seeds=buffer(len(bank));q.write_buffer(seeds,0,bank)
    angles=np.arange(64)*math.pi/64
    roots=buffer(512);q.write_buffer(roots,0,np.column_stack([np.cos(angles),np.sin(angles)]).astype('f'))
    tmp=buffer(163840*16)
    var=buffer(16,B.UNIFORM)
    uni=buffer(512,B.UNIFORM)
    sampler=d.create_sampler(address_mode_u='repeat',address_mode_v='repeat',address_mode_w='repeat',mag_filter='linear',min_filter='linear',mipmap_filter='linear')
    out=buffer(4*96*96*32,B.STORAGE|B.COPY_SRC)
    K=d.create_shader_module(code=kernel)
    S=d.create_shader_module(code=shader)
    def pipeline(module,entry,bindings,dispatch):
        pipe=d.create_compute_pipeline(layout='auto',compute={'module':module,'entry_point':entry})
        entries=[{'binding':i,'resource':{'buffer':v} if isinstance(v,wgpu.GPUBuffer) else v} for i,v in bindings.items()]
        group=d.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=entries)
        return pipe,group,dispatch
    jobs=[pipeline(K,'rows',{0:var,1:seeds,2:tmp,4:roots},(128,10,1)),
          pipeline(K,'columns',{2:tmp,3:image,4:roots},(128,10,1))]
    for m in range(1,levels):
        def mip(index):
            return tex.create_view(dimension='2d-array',base_mip_level=index,mip_level_count=1,array_layer_count=5)
        groups=(128>>m)//8
        jobs.append(pipeline(K,'filterWind',{5:mip(m-1),6:mip(m)},(groups,groups,5)))
    jobs.append(pipeline(S,'probe',{0:uni,2:sampler,23:view,55:out},(12,12,4)))
    u=np.zeros(128,dtype='f')
    u[36]=.5;u[40]=rain;u[75]=.91
    cases=[(wind,age) for wind in winds for age in (ages if initial is not None else [None])]
    for wind,age in cases:
        raw=[];final=[]
        step=temporal(history,initial,wind,age,frames) if age is not None else None
        long_wind=wind if developed is None else developed
        short_wind=wind if chop is None else chop
        for i in range(frames):
            t=(120.53 if step else .53)+i*2.879
            ripple,canopy,run=wind,wind,t*wind
            if step:
                ripple,long_wind,short_wind,canopy,run=step[i]
            u[16:20]=[16*math.cos(i*2.399),2.5,-41+19*math.sin(i*1.08),t]
            u[41]=wind;u[65]=canopy;u[67]=run
            q.write_buffer(uni,0,u)
            q.write_buffer(var,0,np.array([t,ripple,long_wind,short_wind],dtype='f'))
            enc=d.create_command_encoder()
            p=enc.begin_compute_pass()
            for pipe,group,dispatch in jobs:
                p.set_pipeline(pipe);p.set_bind_group(0,group);p.dispatch_workgroups(*dispatch)
            p.end()
            q.submit([enc.finish()])
            data=q.read_texture({'texture':tex},{'bytes_per_row':128*8,'rows_per_image':128},(128,128,5))
            raw.append(np.frombuffer(data,np.float16).reshape(5,-1,4).astype('f'))
            final.append(np.frombuffer(q.read_buffer(out),np.float32).reshape(4,-1,8).copy())
        raw=np.concatenate(raw,axis=1);sample=np.concatenate(final,axis=1)
        assert np.isfinite(raw).all() and np.isfinite(sample).all()
        if step: print(f'Gust from {initial:g} m/s, age {age:g} s, ripple {ripple:g} m/s')
        print(f'Wind {wind:g} m/s    developed {long_wind:g}    chop {short_wind:g}    rain {rain:.2f}    {frames} frames',flush=True)
        print(' Raw FFT grids      ',' '.join(f'{x:6g} m' for x in lengths))
        for key,m in [(' height std, mm    ',raw[:,:,0].std(1)*1000),(' mean square slope ',(raw[:,:,1:3]**2).sum(2).mean(1))]:
            print(key,' '.join(f'{x:8.5f}' if x<1 else f'{x:8.2f}' for x in m))
        print(' Depth / eye     4sd cm   p99-p1 cm    geom MSS   wave MSS   GGX RMS   J<0 %  Aspect')
        for label,values in zip(['0.45 m / 2.5 m','1.20 m / 7.0 m','4.20 m / 2.5 m','4.20 m / 24 m '],sample):
            y,gx,gz,J,sx,sz,rough,surge=values.T
            minor,major=np.linalg.eigvalsh(np.cov([gx,gz]))
            aspect=np.sqrt(major/minor) if minor>1e-12 else 0.
            print(f' {label}  {y.std()*400:7.2f}   {np.diff(np.percentile(y,[1,99]))[0]*100:9.2f}   {(gx*gx+gz*gz).mean():9.5f}  {(sx*sx+sz*sz).mean():9.5f}   {np.sqrt((rough**2).mean()):7.4f}   {(J<0).mean()*100:5.2f}   {aspect:5.2f}',flush=True)

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('page',type=Path)
    ap.add_argument('--frames',type=int,default=8)
    ap.add_argument('--wind',type=float,nargs='+',default=[1.1,6.8,13,20])
    ap.add_argument('--rain',type=float,default=0)
    ap.add_argument('--developed',type=float,default=None)
    ap.add_argument('--chop',type=float,default=None)
    ap.add_argument('--gust-from',type=float,default=None)
    ap.add_argument('--age',type=float,nargs='+',default=[0,1,5,30,90])
    args=ap.parse_args()
    if args.gust_from is not None and (args.developed is not None or args.chop is not None):
        ap.error('Use either an explicit wind override or an evolving wind step')
    execute(args.page,args.wind,args.frames,args.rain,args.developed,args.chop,args.gust_from,args.age)
