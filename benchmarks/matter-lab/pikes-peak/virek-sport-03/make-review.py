from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import numpy as np
W,H=960,540
fs=['stock-side','mud-front','rally-front','race-rear','winter-rear','stock-bottom']
tilew,tileh=760,300; labelh=34
im=Image.new('RGB',(tilew*2,len(fs)*(tileh+labelh)),(17,21,27))
d=ImageDraw.Draw(im); f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',20)
for j,l in enumerate(fs):
 images=[Image.frombytes('RGBA',(W,H),Path(n+'-'+l+'.rgba').read_bytes()).convert('RGB') for n in ['before','after']]
 a=[np.asarray(k) for k in images];fg=np.logical_or(*[np.max(abs(k.astype(int)-k[0,0]),axis=2)>8 for k in a]);yy,xx=np.nonzero(fg)
 x0,x1=max(0,xx.min()-25),min(W,xx.max()+25);y0,y1=max(0,yy.min()-20),min(H,yy.max()+20)
 for k,n in enumerate(['before','after']):
  v=images[k].crop((x0,y0,x1,y1));v.thumbnail((tilew-20,tileh))
  im.paste(v,(k*tilew+(tilew-v.width)//2,j*(tileh+labelh)+labelh+(tileh-v.height)//2))
  d.text((k*tilew+16,j*(tileh+labelh)+7),n.upper()+'  ·  '+l.replace('-',' ').title()+'  ·  static fit',font=f,fill=(234,240,242))
im.save('Sport03-Fittings-Review.jpg',quality=91)
