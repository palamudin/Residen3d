# Verify the raw GPU texture without a display or browser.
import sys
from pathlib import Path
import numpy as np
blob=Path(sys.argv[1] if len(sys.argv)>1 else "views.rgba").read_bytes()
a=np.frombuffer(blob,np.uint8).reshape(32,8,80,8,80,4).transpose(0,1,3,2,4,5)
assert not a[:,:,:,[0,-1],:,:].any()
assert not a[:,:,:,:,[0,-1],:].any()
assert np.all(a[...,1:]<=a[...,:1]),"premultiplication failed"
total=a[...,0].sum((-1,-2))/255.
active=(total.mean((1,2))>1.)
assert active.sum()>3
assert np.min(total[active])>.1
# Looking down from directly overhead, increasing azimuth by 90 degrees
# is a camera roll. The recorded coverage is invariant after rotation.
pole=a[:,7,:,...,0].astype(np.int16)
poleDiff=np.abs(np.rot90(pole,axes=(-2,-1),k=-1)-np.roll(pole,-2,1))
print('Upper-pole quarter-turn mean/max error, in levels:',poleDiff.mean(),poleDiff.max())
assert poleDiff.mean()<.05
weighted=a.sum(axis=(0,1,2,3,4))
print('Mean diffuse, mean depth, mean sparkle',*np.round(weighted[1:]/weighted[0],4))
print('Peak frame, mean covered pixels per view at peak, last two frames:',total.mean((1,2)).argmax(), round(total.mean((1,2)).max(),2),np.round(total[-2:].mean((1,2)),2))
print('PASS.',len(blob),'bytes. 32 time layers, each with 64 views and clear texel borders.')
