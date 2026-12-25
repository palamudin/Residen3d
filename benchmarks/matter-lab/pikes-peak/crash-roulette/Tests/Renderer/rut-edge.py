"""Estimate rendered 20–80% transition width on the same right-wheel rut.
Use only top fixture renders at station 1568 and default 896x504. These are
display-space widths, not a claim about road-space geometry or tread depth."""
import numpy as np
from PIL import Image
import sys
from pathlib import Path
matched={}
for path in sys.argv[1:]:
 a=np.asarray(Image.open(path).convert('RGB')).astype(float)
 assert a.shape==(504,896,3) and '-top-' in path
 clay='-mud-' in path or '-dirt-' in path
 # Red-blue separates clay vs exposed aggregate. For snow, compare luminance.
 p=a[:,:,0]-a[:,:,2] if clay else a@np.array([.213,.715,.072])
 stem=Path(path).stem
 key,version=stem.rsplit('-',1)
 points=matched.setdefault(key,{}).setdefault(version,{})
 widths=[];contrast=[]
 for y in range(8,496,4):
  line=p[y-3:y+4].mean(axis=0)
  line=np.convolve(line,[.25,.5,.25],mode='same')
  center=round(574-.077*(y-252))
  for side in (-1,1):
   v=line[center+np.arange(64)*side]
   # Establish a dark/cleared floor within the print, and a bright/deposited lip.
   low=np.percentile(v[:25],15);high=np.percentile(v[33:58],85)
   if high-low<10:continue
   z=(v-low)/(high-low)
   mid=np.flatnonzero((z[12:55]<.5)&(z[13:56]>=.5))+12
   if len(mid)==0:continue
   j=mid[np.argmin(abs(mid-29))]
   lo=np.flatnonzero(z[:j+1]<=.2)
   hi=np.flatnonzero(z[j+1:]>=.8)+j+1
   if len(lo)==0 or len(hi)==0:continue
   l,h=lo[-1],hi[0]-1
   start=l+(.2-z[l])/(z[l+1]-z[l]);end=h+(.8-z[h])/(z[h+1]-z[h])
   points[y,side]=end-start
   widths.append(end-start)
   contrast.append(high-low)
 print(path,'edges',len(widths),'of 244, median 20–80 width px',round(np.median(widths),2),'P25/P75',np.round(np.percentile(widths,[25,75]),2),'median contrast',round(np.median(contrast),2))

for key,d in sorted(matched.items()):
 if not ('current' in d and 'previous' in d):continue
 a,b=d['previous'],d['current']
 both=sorted(a.keys() & b.keys())
 if not both:continue
 w0,w1=np.array([[a[i],b[i]] for i in both]).T
 print(key,'paired edges',len(both),'median before / after px',round(np.median(w0),2),round(np.median(w1),2))
