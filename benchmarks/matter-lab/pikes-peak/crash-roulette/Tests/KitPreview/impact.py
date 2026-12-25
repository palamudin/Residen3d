"""Run three matched tree impacts and photograph the two versions in the studio."""
import argparse, json, subprocess, tempfile
from pathlib import Path
import numpy as np
from PIL import Image
import wgpu
import gallery
from preview import Renderer

CASES=['centre','left','brush']
VIEWS=[
    (-.05,5.65,8.8,.126,[0,.64,.66]),
    (-3.52,6.15,7.81,.145,[0,.65,.9]),
    (-6.88,3.4,5.99,.142,[-.08,.61,1.06]),
]

def render(html,folder,samples,previous=None,names=None):
    r=Renderer(html,folder,1024,632,samples,impact=True)
    dev=r.d
    panels=html.split("label:'HT15 panel binding'")[0].rsplit('const code=`',1)[1].split('`;',1)[0]
    assert 'fn reform(' in panels and 'fn moveParts(' in panels
    mod=dev.create_shader_module(code=panels)
    U=wgpu.BufferUsage
    def load(name):
        return dev.create_buffer_with_data(data=(folder/name).read_bytes(),usage=U.STORAGE)
    positions=r.vertices
    r.vertices=dev.create_buffer(size=positions.size,usage=U.STORAGE|U.VERTEX)
    rows,source,split=map(load,['rows','source','split'])
    delta=dev.create_buffer(size=rows.size//4,usage=U.STORAGE)
    detached=dev.create_buffer(size=split.size*6,usage=U.STORAGE)
    kernels=[]
    for entry,slots,count in [
        ('sampleNodes',[0,1,2],rows.size//64),
        ('reform',[0,1,2,3,4,5],source.size//4),
        ('moveParts',[5,6,7,8],split.size//4)
    ]:
        pipe=dev.create_compute_pipeline(layout='auto',compute=dict(module=mod,entry_point=entry))
        kernels.append((pipe,slots,(count+127)//128))
    frames=[]
    cases=json.loads((folder/'impact.json').read_text())
    for view,config in zip(VIEWS,cases,strict=True):
        name=config['name']
        r.data[config['k']].update(config)
        buffers=[rows,load('shifts-'+name),delta,source,positions,r.vertices,split,load('parts-'+name),detached]
        dev.queue.write_texture(dict(texture=r.cracks),(folder/('cracks-'+name)).read_bytes(),dict(bytes_per_row=2048),(2048,2048,1))
        encoder=dev.create_command_encoder()
        for pipe,slots,groups in kernels:
            bg=dev.create_bind_group(layout=pipe.get_bind_group_layout(0),
                entries=[dict(binding=j,resource=dict(buffer=buffers[j])) for j in slots])
            compute=encoder.begin_compute_pass()
            compute.set_pipeline(pipe);compute.set_bind_group(0,bg)
            compute.dispatch_workgroups(groups);compute.end()
        dev.queue.submit([encoder.finish()])
        params=np.fromfile(folder/('uniform-'+name),np.float32)
        frames.append(r.draw(config['k'],view,params=params))
    if previous is None:
        return frames,cases
    other,old=previous
    return comparison(r,html,other,frames,old,cases,names)

def comparison(r,html,before,after,old,cases,names):
    top,bar=158,96
    def captions(text,atlas):
        white=(249,250,251);muted=(170,196,207);fire=(255,98,49)
        end=text('VIREK 218',82,182,107,white)
        atlas[47:112,int(end)+47:int(end)+49,:]=(*muted,112)
        text('TREE IMPACT',82,end+96,107,fire)
        text('120 KM/H',60,2004,82,white,right=True)
        text('DRY TARMAC  /  GAME SIMULATION',22,2004,121,muted,1,3,True)
        titles=[('HEAD-ON','CENTRELINE'),('FRONT LEFT','760 MM LEFT'),('GLANCING HIT','1,020 MM LEFT')]
        for j,(title,offset) in enumerate(titles):
            y=top+j*bar
            atlas[y:y+bar,0:2048]=[18,31,45,255]
            atlas[y:y+bar,1024:2048]=[21,40,55,255]
            for x,version,case in [(0,names[0],old[j]),(1024,names[1],cases[j])]:
                ink=fire if x else muted
                atlas[y+16:y+bar-16,x:x+6]=[*ink,255]
                text(version,45,x+32,y+64,ink)
                text(title,36,x+147,y+45,white)
                text(offset,19,x+147,y+75,muted,1,1)
                for col,value,kind in [(632,case['rails'][0],'LEFT RAIL'),(821,case['rails'][1],'RIGHT RAIL')]:
                    text(kind,18,x+col,y+34,muted,1,2,True)
                    text(f'{value*1000:.0f} mm',32,x+col,y+75,white,1,0,True)
                text('WHEELS',18,x+978,y+34,muted,1,2,True)
                text(f"{case['attached']} / 4",32,x+978,y+75,white,1,0,True)
        y=top+bar*3
        atlas[y:y+74,:2048]=[12,24,36,255]
        text('Front rail movement is measured at two matching points on the chassis. Wheels count attached assemblies.',25,38,y+46,muted,1)
        text('RESIDEN3D',22,2004,y+46,white,1,4,True)
    r.font=gallery.lettering(r.d,html,captions)
    labels=gallery.banner(r,2048,top+3*bar+74)
    frames=[labels[:top]]
    for j,(left,right) in enumerate(zip(before,after,strict=True)):
        start=top+j*bar
        frames.extend([labels[start:start+bar],np.concatenate([left,right],axis=1)])
    frames.append(labels[-74:])
    return np.concatenate(frames,axis=0)

def prepare(game,folder):
    folder.mkdir(parents=True,exist_ok=True)
    subprocess.run(['node',str(Path(__file__).with_name('mesh.cjs')),str(game),str(folder),'--impact',*CASES],check=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('baseline',type=Path);p.add_argument('revision',type=Path);p.add_argument('output',type=Path)
    p.add_argument('--samples',type=int,default=4,choices=[1,4])
    p.add_argument('--names',nargs=2,default=['R13','R15'])
    args=p.parse_args()
    sheet=None
    for game in (args.baseline,args.revision):
        with tempfile.TemporaryDirectory() as folder:
            folder=Path(folder)
            prepare(game,folder)
            sheet=render(game.read_text(encoding='utf8'),folder,args.samples,sheet,args.names)
    Image.fromarray(sheet).save(args.output)
