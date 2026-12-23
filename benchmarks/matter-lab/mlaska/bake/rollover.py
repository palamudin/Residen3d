"""Decode the original Rollover Rig FOM1 and FRT1. Generate a compact, mipmapped foam texture array."""
import numpy as np, gzip, struct
from pathlib import Path
root=Path(__file__).resolve().parents[1]
def read(name,tag):
    a=gzip.decompress((root/'vendor/rollover'/f'{name}.wasm').read_bytes())
    assert a[:4]==tag
    return a
def down(a):
    h,w=a.shape[-2:]
    return a.reshape(*a.shape[:-2],h//2,2,w//2,2).mean(axis=(-3,-1))
a=read('foam38',b'FOM1')
u,h,v=down(down(np.frombuffer(a,'u1',offset=32).reshape(3,1024,1024)))
b=read('froth',b'FRT1')
n,k,q,esc=struct.unpack_from('<4I',b,4)
assert (n,k,q)==(256,32,511)
L,lo,hi=struct.unpack_from('<3f',b,24)
M=k*n*n
# Original signed deltas include sparse I16 escapes, then 2D prefix prediction.
z=np.frombuffer(b,'i1',offset=48,count=M).astype('i4')
s=np.frombuffer(b,'u1',offset=48+M,count=M//4)
z[z==-128]=np.frombuffer(b,'<i2',offset=48+M+M//4)
def decode(z,n):return z.reshape(k,n,n).cumsum(1).cumsum(2)
e=decode(z,n)
assert e.min()>=0 and e.max()<=q
H=lo+e*(hi-lo)/q
Sky=(decode(s,n//2)%256).astype('f')
for axis in (1,2):
    Sky=Sky.repeat(2,axis=axis)
    Sky=.5*Sky+.25*np.roll(Sky,1,axis)+.25*np.roll(Sky,-1,axis)
def grad(z,i):return (np.roll(z,-1,i)-np.roll(z,1,i))*(n*.5/L)
# Plane 0 carries film survival, layer height, visibility, bubble contact lines.
# Remaining layers carry animated froth height, sky and two slope channels.
layers=[np.stack([u,h,v,np.hypot(grad(u,0),grad(u,1))*.037])]
for i in range(0,32,2):
    z=H[i]
    layers.append(np.stack([(z-lo)*255/(hi-lo),Sky[i],127.5+grad(z,1)*32,127.5+grad(z,0)*32]))
arr=np.clip(np.rint(layers),0,255).astype('u1')
with (root/'assets/foam').open('wb') as out:
    while True:
        arr.transpose(0,2,3,1).tofile(out)
        if arr.shape[-1]==1:break
        arr=np.rint(down(arr)).astype('u1')
print('FOM1, FRT1',n,k,L,lo,hi)
