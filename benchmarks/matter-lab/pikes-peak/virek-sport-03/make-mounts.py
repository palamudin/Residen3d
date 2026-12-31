"""Derive sparse, static attachment stations from exact Sport02 draw geometry."""
import numpy as np, json
from pathlib import Path
exec(Path('fit-audit.py').read_text().split("def probe(")[0])
# Aperture and structural probes do not use mirrors or glass as the collision surface.
body=[329,330,333,334,337,339,356,357,358,360,362,366,367,369,370,380,381,341,350,351,372]
front=[329,330,333,341,380,381,350,351]
rear=[329,330,334,356,357,362,372]
top=[329,330,333,334,356,357,366,367,90,97,337,339,358,360]
def surface(axis,sgn,a,b,parts):
 v=new.surface(axis,sgn,a,b,parts)
 assert v is not None and sgn*v>0,(axis,a,b,parts,v)
 return round(v,4)
def pos(axis,sgn,a,b,parts,bias=.003):
 v=surface(axis,sgn,a,b,parts)+bias*sgn
 return [round(t,4) for t in ([v,a,b] if axis==0 else [a,v,b] if axis==1 else [a,b,v])]
shell=[
 pos(2,1,.29,.55,front),pos(2,1,.80,.32,front),pos(2,1,.77,.70,front),
 pos(0,1,.28,.91,body),pos(0,1,.82,.70,body),pos(0,1,.25,-.93,body),
 pos(2,-1,.29,.55,rear),pos(2,-1,.69,.57,rear),
 pos(1,1,.48,-1.90,top),pos(1,1,.51,-.88,top),pos(1,1,.51,.28,top),
 pos(1,1,.53,.79,top),pos(1,1,.36,-2.17,top)]
# Mount the two lamp rows and bull-bar roots against the actual front face.
lamp=[round(surface(2,1,x,.538,front)*1000) for x in [.105,.291]]
lampbar={str(y):round(surface(2,1,0,y/1000,front)*1000) for y in [474,364]}
wing=[]
for x in [.427,.524,.48,.479]:
 wing.append(round(surface(1,1,x,-2.0,top)*1000))
roof=round(surface(1,1,0,.054,top)*1000)
bars={}
for f,h,parts in [(1,360,front),(-1,427,rear)]:
 pts=[]
 for x,dy,clearance in [[0,0,57],[439,0,57],[704,0,57],[844,15,53],[886,34,44],[829,45,30]]:
  # Beyond the narrow front corner, the trim wraps back along the side.
  z=surface(2,f,x/1000,(h+dy)/1000,parts)
  pts.append([x,h+dy,round(z*1000)+f*clearance])
 bars[str(f)]=pts
# Front suspension source pivots and loaded runtime coordinate conversion.
# Authored CAD centers individual object bounds from the original file:
# front coilover top hat, clevis, lower ball, two inner pivot sleeves;
# rear top hat, clevis, two pivot sleeves. Coordinates are game-fit mm
# and relative to the car axle (longitudinal = forward).
mounts=dict(shell=shell,lamps=lamp,lampbar=lampbar,wing=wing,roof=roof,bars=bars,
 suspension={
  'front':{'upper':[534,793,10],'lower':[624,399,-5],'ball':[651,265,0],'innerNear':[424,225,-204],'innerFar':[392,233,154]},
  'rear':{'upper':[546,747,-84],'lower':[627,302,-24],'ball':[651,265,0],'innerNear':[437,299,140],'innerFar':[441,297,-156]}
 },sourceDimensions={'length':4.748,'wheelbase':2.89,'frontTrack':1.626,'rearTrack':1.630},
 runtimeDimensions={'oldLength':4.7473,'sportLength':4.588,'wheelbase':2.73,'track':1.582,'oldNose':2.365,'sportNose':2.269,'oldRear':-2.3823,'sportRear':-2.319,'oldRoof':1.5068,'sportRoof':1.473},
 note='Fitted Sport axle stations retained; front positive Z. All collision and accessory probes measured on fitted runtime geometry.')
Path('mounts.json').write_text(json.dumps(mounts,indent=2))
print(json.dumps(mounts,indent=2))
