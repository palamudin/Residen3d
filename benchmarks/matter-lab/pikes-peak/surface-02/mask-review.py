from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import numpy as np
out=Image.new('RGB',(1344,1075),'#14191d')
d=ImageDraw.Draw(out)
f=lambda size:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',size)
d.text((24,14),'Pikes Peak | Where the puddle actually ends',font=f(28),fill='#f5ecd9')
d.text((24,54),'WebGPU coverage test · same rut and water depths · not an in-game lighting capture',font=f(17),fill='#bdd0d6')
for key,y,name in [('edge-layers.rgba',92,'MID'),('edge-close.rgba',585,'CLOSE')]:
 im=np.frombuffer(Path(key).read_bytes(),dtype=np.uint8).reshape(224,320,4).astype(float)/255
 for i,x in enumerate([24,680]):
  d.text((x,y),name+'   /   '+['01   Soft depth mask','02   Pixel-filtered waterline'][i],font=f(21),fill='#f5ecd9')
  cover=im[:,:,i:i+1]
  colour=np.array([74,60,49])
  if i==1:
   damp=im[:,:,2:3]
   colour=(1-damp)*colour+damp*np.array([106,76,47])
  v=colour*(1-cover)+cover*np.array([116,179,203])
  out.paste(Image.fromarray(v.astype('uint8')).resize((640,448),Image.Resampling.NEAREST),(x,y+30))
out.save('Pikes-Peak-Puddle-Edge-AB.png')
