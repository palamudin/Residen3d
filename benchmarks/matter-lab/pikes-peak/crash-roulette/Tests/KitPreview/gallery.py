"""GPU type atlas and title pass. Both faces and the mountain mark come from the game."""
import base64, io, re
import numpy as np
from PIL import ImageFont
import wgpu

HEADER=158
WIDTH=832
HEIGHT=416
ROW=74

def lettering(device,html,labels=None):
    races=[base64.b64decode(t) for t in re.findall('data:font/woff2;base64,([^)]*)',html)[:2]]
    # Original glyph coverage masks. No game frames get passed through a paint program.
    atlas=np.zeros((HEADER+7*ROW,3*WIDTH,4),np.uint8)
    def text(string,size,x,baseline,colour,face=0,gap=0,right=False):
        f=ImageFont.truetype(io.BytesIO(races[face]),size)
        if right:x-=sum(f.getlength(c)+gap for c in string)
        for c in string:
            mask,(a,b)=f.getmask2(c,mode="L",anchor='ls')
            w,h=mask.size;left=round(x)+a;top=baseline+b
            if w*h:
                ink=np.array(mask,np.uint8).reshape(h,w)
                sub=atlas[top:top+h,left:left+w]
                if labels and top>=HEADER:
                    mask=ink[:,:,None].astype('float32')/255.
                    sub[:,:,:3]=sub[:,:,:3]*(1-mask)+np.array(colour)*mask
                else:
                    sub[:,:,:3]=colour
                sub[:,:,3]=np.maximum(sub[:,:,3],ink)
            x+=f.getlength(c)+gap
        return x
    fire=(255,87,39);white=(246,249,251);ice=(174,201,216);black=(16,29,45)
    if labels:
        labels(text,atlas)
    else:
        last=text('PIKES PEAK',81,182,108,white)
        atlas[45:113,int(last)+54:int(last)+56,:]=(*ice,105)
        last=text('CRASH',81,last+105,108,white)
        text('ROULETTE',81,last+13,108,fire)
        text('VIREK 218',58,3*WIDTH-49,82,white,right=True)
        text('RESIDEN3D',21,3*WIDTH-49,121,ice,1,4,True)
        for j,title in enumerate(['TARMAC','GRAVEL','RAIN','MUD','DEEP SNOW','ICE','STOCK']):
            b=HEADER+j*ROW
            text(f'{j+1:02d}',34,49,b+55,(65,78,93),1)
            text('/',34,100,b+55,(89,103,122),1)
            text(title,43,126,b+55,black)
    # Embedded peak icon. Use supersampled winding for its two filled contours.
    for col,points in [(fire,[(1,38),(32,3),(39,3),(33,20),(47,11),(69,38),(56,38),(46,22),(29,33),(24,29),(29,17),(12,38)]),
                       (white,[(16,38),(26,26),(25,31),(30,35),(45,25),(52,38),(41,38),(43,33),(35,38)])]:
        y,x=np.mgrid[:336,:576]/8.
        inside=np.zeros_like(y,dtype=bool)
        for (a,b),(c,d) in zip(points,points[1:]+points[:1]):
            if d==b:continue
            inside^=((b>y)!=(d>y))&(x<a+(c-a)*(y-b)/(d-b))
        alpha=inside.reshape(84,4,144,4).mean((1,3));block=atlas[39:123,28:172]
        block[alpha>0,:3]=col;block[alpha>0,3]=(alpha[alpha>0]*255).astype(np.uint8)
    tex=device.create_texture(size=(3*WIDTH,len(atlas),1),format='rgba8unorm',usage=wgpu.TextureUsage.TEXTURE_BINDING|wgpu.TextureUsage.COPY_DST)
    device.queue.write_texture(dict(texture=tex),atlas,dict(bytes_per_row=12*WIDTH,rows_per_image=len(atlas)),(3*WIDTH,len(atlas),1))
    return tex

def banner(r,width=3*WIDTH,height=HEADER):
    d=r.d;size=(width,height,1)
    texture=d.create_texture(size=size,format='rgba8unorm',usage=wgpu.TextureUsage.RENDER_ATTACHMENT|wgpu.TextureUsage.COPY_SRC)
    pipe=d.create_render_pipeline(layout='auto',vertex=dict(module=r.module,entry_point='fullscreen'),fragment=dict(module=r.module,entry_point='masthead',targets=[dict(format='rgba8unorm')]))
    bg=d.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=[dict(binding=23,resource=r.font.create_view())])
    enc=d.create_command_encoder()
    rp=enc.begin_render_pass(color_attachments=[dict(view=texture.create_view(),load_op='clear',store_op='store',clear_value=(0.,0.,0.,1.))])
    rp.set_pipeline(pipe);rp.set_bind_group(0,bg);rp.draw(3);rp.end()
    d.queue.submit([enc.finish()])
    img=d.queue.read_texture(dict(texture=texture),dict(bytes_per_row=4*width,rows_per_image=height),size)
    return np.frombuffer(img,np.uint8).reshape(height,width,4).copy()
