"""Check the unmodified WGSL and the colour/position pack on deformed metal."""
from pathlib import Path
import sys, json
import wgpu
import numpy as np

source=Path(sys.argv[1] if len(sys.argv)>1 else 'Pikes-Peak-Residen3d.html').read_text()
raw=json.JSONDecoder().raw_decode(source.split('const shader=',1)[1])[0]
world=raw.replace('// LOOKUP',source.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])
panels=source.split("label:'HT15 panel binding'")[0].rsplit('const code=`',1)[1].split('`;',1)[0]
assert 'fn reform(' in panels and 'fn rrVinyl' in world
adapter=wgpu.gpu.request_adapter_sync()
dev=adapter.request_device_sync()
print('Adapter',adapter.info['device'])
for name,code in [('Surface scene',world),('Body deformation',panels)]:
 module=dev.create_shader_module(code=code)
 print('PASS',name,len(code),'WGSL bytes')
# Exercise all 8-bit inputs at the extremes of Virek body coordinates.
v=np.linspace(-2.39,2.39,401,dtype=np.float32)
col=np.arange(256,dtype=np.float32)[:,None]
combined=col+2.5+v*.125
assert (np.floor(combined)-2==col).all()
err=np.abs(v-((combined-np.floor(combined))-.5)*8).max()
assert err<.00013
print('PASS uncrushed position recovery, maximum error %.4f mm'%(err*1000))
