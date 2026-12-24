"""python qa/strain-film.py [path-to-demo] with NumPy, wgpu-py and Node.

Probe visible alpha in a tracked frame on the production film shader.
An affine carrier, five independent material seeds and constant optical gas
isolate straining from camera movement, changing coverage and gas drainage.
"""
import json
from pathlib import Path
import runpy
import subprocess
import sys

import numpy as np
import wgpu

root = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
motion = runpy.run_path(str(root/'qa/foam-motion.py'))
gas = [.06, .58]
# The same gas at all stages. Only the velocity gradient and incident
# churn change. Convert the two optical stocks to water volume fractions.
worker = """
const fs=require('node:fs')
const {w,makeRafts,DT,DX,DZ,NZ,NX,GATE}=new Function(fs.readFileSync('solver.js','utf8')+
  '\\nreturn {w,makeRafts,DT,DX,DZ,NZ,NX,GATE}')()
const [wet,dry]=JSON.parse(process.argv[1])
function measure(rate,hit){
 const vec=()=>new Float64Array(w.h.length)
 const q=vec(),s=vec(),h=vec().fill(.08),foam={wet:vec(),drained:vec(),source:vec()}
 for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){
  const x=(j-NZ*.5)*.60,z=GATE+i*DX-.008*x*x-.5,k=j*w.stride+i+1
  if(Math.abs(x)<.9&&Math.abs(z)<.7){
    foam.wet[k]=.0015*wet/((1-wet)*h[k])
    foam.drained[k]=.0035*dry/((1-dry)*h[k])
    foam.source[k]=hit
  }
 }
 const sim=makeRafts({q,s,h,foam,stride:w.stride},false)
 if(!sim.seed(0,.5))throw Error('Missing carrier')
 const idx=sim.records.findIndex((v,i)=>i%12===3&&v>0)/12-.25
 const m=sim.records.subarray(idx*12,idx*12+12),seed=m[8]
 function read(){
  if(m[8]!==seed||m[3]<.99)throw Error('Lost carrier')
  return {m:Array.from(m),sheet:sim.sheet?Array.from(sim.sheet.subarray(8*idx,8*idx+8)):null}
 }
 for(let k=0;k<40;k++)sim.step()
 const start=read()
 for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){
    const x=(j-NZ*.5)*.60,z=GATE+i*DX-.008*x*x-.5,k=j*w.stride+i+1
    q[k]=h[k]*rate*z
 }
 for(let k=0;k<120;k++)sim.step()
 const stress=read()
 q.fill(0)
 for(let k=0;k<120;k++)sim.step()
 return {start,stress,hold:read()}
}
console.log(JSON.stringify({rest:measure(0,0),draw:measure(1.1,0),churn:measure(1.1,1)}))
"""
states = json.loads(subprocess.check_output(['node','-e',worker,json.dumps(gas)],cwd=root))
# Reuse the existing GPU probe at its native 4 mm filter footprint.
# Sample the same 25.6 cm square of material in each case. The samples
# oversample alpha at 1.6 mm to track connectivity in material space.
adapter = wgpu.gpu.request_adapter_sync()
draw = motion['probe'](adapter.request_device_sync())
pos = motion['POS']
centres = pos.mean(axis=(1,2),keepdims=True)
seeds = [.061,.129,.421,.633,.849]
pitch = .0016
displacement = (pos-centres)*pitch/motion['PX']
target = np.exp(1.1*.6)


def alpha(state, stretch):
    raw = bytearray(motion['PACKET_BYTES'])
    bins = np.ndarray((56,96,16),'<u2',raw)
    bins[..., :len(seeds)] = np.arange(1,len(seeds)+1)
    nodes = np.ndarray((3072,12),'<f4',raw,offset=bins.nbytes)
    nodes[:len(seeds)] = state['m']
    nodes[:len(seeds),:2] = centres[:,0,0]
    nodes[:len(seeds),8] = seeds
    if state['sheet'] is not None:
        sheet = np.ndarray((3072,8),'<f4',raw,offset=bins.nbytes+nodes.nbytes)
        sheet[:len(seeds)] = state['sheet']
    world = centres+displacement*[1.,stretch]
    return draw(raw, gas, world-pos)


def connected(a):
    # Fraction of visible samples in components spanning >= 50 mm
    # in either material axis. Four neighbours, no diagonal shortcuts.
    large = active = 0
    for panel in a:
        mask = np.pad(panel>.25,1).tolist()
        for y,row in enumerate(mask):
            for x,filled in enumerate(row):
                if not filled:
                    continue
                row[x] = False
                stack = [(x,y)]
                x0=x1=x
                y0=y1=y
                count=0
                while stack:
                    i,j=stack.pop()
                    count+=1
                    x0,x1,y0,y1=min(x0,i),max(x1,i),min(y0,j),max(y1,j)
                    for u,v in ((i+1,j),(i-1,j),(i,j+1),(i,j-1)):
                        if mask[v][u]:
                            mask[v][u]=False
                            stack.append((u,v))
                active+=count
                if pitch*max(x1-x0,y1-y0)>=.05:
                    large+=count
    return dict(meanAlpha=round(float(a.mean()),6),visibleArea=round(active/a.size,6),
                longComponentArea=round(large/a.size,6),longComponentShare=round(large/max(1,active),6))


def corr(a,b):
    return round(float(np.corrcoef(a.ravel(),b.ravel())[0,1]),6)


result = dict(adapter=adapter.info['device'],samples=int(np.prod(pos.shape[:3])),
              opticalStocks=gas, strainRate_s=1.1, span_s=.6, hold_s=.6,
              targetStretch=round(float(target),6), footprint_m=motion['PX'], samplePitch_m=pitch)
for name,history in states.items():
    d = 1. if name=='rest' else target
    start = alpha(history['start'],1.)
    stress = alpha(history['stress'],d)
    hold = alpha(history['hold'],d)
    fixed = alpha(history['stress'],1.) if d!=1. else stress
    result[name] = dict(start=connected(start),afterFlow=connected(stress),afterHold=connected(hold),
                        tracked=corr(start,stress),fixed=corr(start,fixed),afterStop=corr(stress,hold))
print(json.dumps(result,indent=2,allow_nan=False))
