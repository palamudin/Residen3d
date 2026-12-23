"""Pack Rollover Rig View's solved rock/front response for Mlaska 04.
Usage from source directory: python bore4.py [path/to/tpl/bore.wasm] [assets/bore]
bore.wasm is a gzip data table with magic BORE, not a WebAssembly module.
Requires NumPy and SciPy. No source code from the input file is executed.
"""
from pathlib import Path
import argparse, gzip, struct
import numpy as np
from scipy.ndimage import gaussian_filter

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('source',nargs='?',default='rig4/tpl/bore.wasm' if Path('rig4/tpl/bore.wasm').is_file() else 'vendor/rollover/bore.wasm')
parser.add_argument('output',nargs='?',default='m4/assets/bore' if Path('m4/assets').is_dir() else 'assets/bore')
args=parser.parse_args()
with gzip.open(args.source,'rb') as f:
 data=f.read(3047537)
if len(data)!=3047536 or struct.unpack_from('<4s5I',data)!=(b'BORE',4,4,12,32,96):
 raise ValueError('Unexpected BORE header or length')
headers=np.frombuffer(data,'<f4',20,32)
np.testing.assert_allclose(headers,[.12,.28,.6,1.2,1.4,2,3.2,6,0,.12,.3,.55,.85,1.2,1.7,2.3,3.1,4.2,5.6,7.5])
shape=(4,4,12,32,96)
o=112
def decode(s,i16=False,signed=True):
 global o
 n=int(np.prod(s))
 raw=np.frombuffer(data,'u1',n,o).astype(np.int32);o+=n
 if i16:
  raw+=np.frombuffer(data,'u1',n,o).astype(np.int32)<<8;o+=n
  raw=(raw>>1)^-(raw&1)
 return raw.reshape(s).cumsum(-1).astype('i2' if i16 else 'i1' if signed else 'u1').astype(np.float32)
eta=decode(shape,True)/1024
along=decode(shape)/40
cross=decode(shape)/40
gas=decode(shape,signed=False)/255
lag=decode((4,4,1,32,96),True)/4096
assert o==len(data)
# Logical x = distance along the incoming flow. Logical y = distance from
# the obstacle axis. Both are in rock diameters. Convert the relative height
# residual and its velocity response into a pair of bounded slope corrections.
blurred=gaussian_filter(eta,(0,0,0,.83,.83),mode='nearest')
dA,dB=np.gradient(blurred,2.88/32,8.8/96,axis=(-2,-1))
dA[...,0,:]=0
span=np.clip(headers[:4],.12,.8)[:,None,None,None,None]
across=np.tanh(.86*span*dA-.22*cross)
down=np.tanh(.86*span*dB-.17*along)
# The last, time-independent slice describes the dimensionless arrival lag.
# Apply it as a small aeration boost only where displaced water has collided.
aeration=np.clip(gas+.17*np.clip(lag,0,.4)*np.clip(-along,0,1),0,1)
def unorm(v):
 return np.uint8(np.clip(np.round(v),0,255))
atlas=np.stack([unorm(across*127+128),unorm(down*127+128),unorm(aeration*255),unorm(eta*64+128)],axis=-1)
assert np.all(np.isfinite(atlas))
tiles=atlas.transpose(2,0,3,1,4,5).reshape(12*4*32,4*96,4)
# Cross-check the GPU's spatial and parameter addressing at all tile corners.
for j in range(4):
 for k in range(4):
  for t in range(12):
   p=(t*4+j)*32;q=k*96
   np.testing.assert_array_equal(tiles[p:p+32,q:q+96],atlas[j,k,t])
out=Path(args.output)
out.parent.mkdir(exist_ok=True,parents=True)
out.write_bytes(tiles.tobytes())
print(f'{tiles.shape[1]} x {tiles.shape[0]} rgba8unorm, {tiles.nbytes:,} bytes, 192 checked tiles')
print(f'Max height residual quantization {np.max(np.abs((atlas[...,3].astype(float)-128)/64-eta)):.7f} of local depth')
