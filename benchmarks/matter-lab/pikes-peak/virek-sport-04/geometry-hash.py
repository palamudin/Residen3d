import numpy as np,hashlib,json,sys
from pathlib import Path
p=np.fromfile('after-base.bin',np.float32).reshape(-1,10)
def sha(x):return hashlib.sha256(np.ascontiguousarray(x).tobytes()).hexdigest()
def coords(path):
 t=np.fromfile(path,np.uint32).reshape(-1,3)
 xyz=p[t,:3];return sha(xyz)
res={n:coords('after-'+n+'.bin') for n in ['detail','indices']+['kit'+str(k) for k in range(7)]}
t=np.fromfile('after-detail.bin',np.uint32).reshape(-1,3);paint=t[p[t[:,0],9]==11];res['paintStream']=sha(p[paint]);print(json.dumps(res,indent=2));Path(sys.argv[1]).write_text(json.dumps(res,indent=2))
