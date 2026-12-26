"""Compare paired exact standalone captures; PNG data only, no display inference."""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw
p=Path(__file__).resolve().parent
v=p/'final-views'
records={}
shots=[('breaker','5.2'),('backwash','6.35')]
canvas=Image.new('RGB',(480*4,2*(270+25)),(16,24,30))
draw=ImageDraw.Draw(canvas)
titles=['SOURCE OFF','SOURCE ON','ON · BIRTH / STOCK','ON – OFF · DELTA']
for row,(view,time) in enumerate(shots):
    def open_png(tag,layer=''):
        return Image.open(v/f'{tag}-{view}-{time}{layer}.png').convert('RGB')
    left=open_png('control32');right=open_png('candidate32')
    diagnostic=open_png('candidate32','-layer19')
    a,b,d=[np.array(x,dtype=np.int16) for x in (left,right,diagnostic)]
    delta=np.abs(a-b)
    orange=(d[:,:,0]>1.25*d[:,:,1])&(d[:,:,0]>1.35*d[:,:,2])&(d[:,:,0]>72)
    cyan=(d[:,:,2]>1.25*d[:,:,0])&(d[:,:,1]>1.22*d[:,:,0])&(d[:,:,1]>85)
    rec={tag:json.loads((v/f'{tag}-{view}-{time}.json').read_text()) for tag in ('control32','candidate32')}
    assert rec['control32']['sha256']==rec['candidate32']['sha256']
    for k in ('tick','camera','dimensions','query','controls','warm'):
        assert rec['control32'][k]==rec['candidate32'][k],k
    records[f'{view}:{time}']={
      'sha256':rec['candidate32']['sha256'],'tick':rec['candidate32']['tick'],
      'RGB MAE':round(float(delta.mean()),4),
      'pixels RGB max difference > 12':int(np.count_nonzero(delta.max(axis=2)>12)),
      'RGB peak':int(delta.max()),
      'cyan display pixels (colour heuristic, not real gas coverage)':int(cyan.sum()),
      'orange display pixels (colour heuristic, includes non-wave orange scene objects)':int(orange.sum())
    }
    diff=Image.fromarray(np.uint8(np.clip(4*delta,0,255)))
    y=row*(270+25)
    for col,im in enumerate((left,right,diagnostic,diff)):
        draw.text((8+480*col,y+6),f'{time}s {titles[col]}',fill=(226,244,250))
        canvas.paste(im,(480*col,y+25))
canvas.save(v/'Mlaska32-On-Off.png',optimize=True)
print(json.dumps(records,indent=2))
