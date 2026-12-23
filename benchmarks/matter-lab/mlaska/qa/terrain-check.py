"""Check the world-space bed after node bake/export.cjs, before page packing."""
from pathlib import Path
import numpy as np
mesh = np.fromfile('work/mesh', '<f4').reshape(-1,12)
tri = np.fromfile('work/indices', '<u4').reshape(-1,3)
stop = np.flatnonzero(mesh[tri[:,0],9] != 0)[0]
tri = tri[:stop]
land = mesh[:1+tri.max()]
del mesh
xz = land[:,(0,2)].astype(np.float64)
a,b,c = xz[tri[:,0]],xz[tri[:,1]],xz[tri[:,2]]
area2 = (b[:,1]-a[:,1])*(c[:,0]-a[:,0])-(c[:,1]-a[:,1])*(b[:,0]-a[:,0])
assert np.isfinite(land).all() and np.all(area2>0)
box = np.ptp(xz,axis=0).prod()
assert abs(area2.sum()*.5-box)<1.e-5
# Weld physically equal points. A crack or a T junction shows up as an
# interior edge used by just one triangle. Verify heights on both sides.
unique, ids = np.unique(np.ascontiguousarray(land[:,(0,2)]).view('<u8'),return_inverse=True)
ids = ids.flatten().astype(np.int64)
y = np.empty(len(unique), dtype=np.float32)
y[ids] = land[:,1]
assert np.array_equal(y[ids], land[:,1])
faces = ids[tri]
h = np.roll(faces,-1,axis=1)
paths,counts = np.unique(np.minimum(faces,h)*len(y)+np.maximum(faces,h),return_counts=True)
openEdges = paths[counts==1]
limits = unique.view('<f4').reshape(-1,2)
a,b = limits[openEdges//len(y)], limits[openEdges%len(y)]
border = (a==b)&((a==limits.min(0))|(a==limits.max(0)))
assert np.all(border.any(axis=1)) and counts.max()==2
heights = land[:,8]*1000.
print(len(tri), 'terrain triangles, no flipped faces or open interior edges')
print(len(y), 'unique terrain vertices,', (heights < -.2).sum(), 'inside impressions')
print('Heel and rim extremes, mm', float(heights.min()), float(heights.max()))
assert heights.min() < -14. and heights.max()>4.
