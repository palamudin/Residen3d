"""Optional idle check. Requires Node, NumPy and trusted game HTML files."""
import subprocess, sys
from pathlib import Path
import numpy as np

script = r"""
const src = require('fs').readFileSync(process.argv[1],'utf8').match(/\/\/ PEAK_MOTOR_BEGIN\b([\s\S]*?)\/\/ PEAK_MOTOR_END\b/)[1];
const Motor = new Function(src+';return PeakMotor')();
const sr=48000, x=new Float32Array(128), y=x.slice(), data=new Float32Array(7*sr*2);
for(let id=0;id<7;id++){
 const m=new Motor(sr);
 m.set(id,950,0,0,false,false,false);
 for(let j=-sr;j<sr*2;j+=128){
  m.render(x,y);
  if(j>=0)for(let k=0;k<x.length;k++)data[2*sr*id+j+k]=x[k]*.88+y[k]*.71;
 }
}
process.stdout.write(Buffer.from(data.buffer));
"""
def measure(name):
    raw = subprocess.check_output(['node', '-e', script, name])
    v = np.frombuffer(raw, dtype='=f4').reshape(7,96000).astype(float)
    e = np.abs(np.fft.rfft(v*np.hanning(v.shape[-1])))**2
    hz = np.fft.rfftfreq(v.shape[-1],1/48000)
    hf = 100*e[:,hz>1000].sum(1)/e[:,hz>16].sum(1)
    expected = np.array([4,4,6,6,8,8,8])*950/120
    peak = hz[np.argmax(e,axis=1)]
    print(Path(name).name, 'idle at 950 rpm, settled for 1 s, measured for 2 s')
    print('Firing order', ' '.join('%.1f'%p for p in peak), 'Hz (strongest component)')
    print('Energy above 1 kHz (%)', ' '.join('%.3f'%p for p in hf))
    print('RMS (dBFS)', ' '.join('%.2f'%p for p in (10*np.log10((v*v).mean(1)))))
    assert np.isfinite(hf).all()
    return hf, np.abs(peak-expected)
if __name__=='__main__':
    assert len(sys.argv) in (2,3), 'python3 Tests/idle-spectrum.py v8.html [v7.html]'
    hf, delta = measure(sys.argv[1])
    assert (delta<1.5).all() and (hf<1.5).all()
    if len(sys.argv)>2:
        old,_ = measure(sys.argv[2])
        assert (hf<old).all()
    print('PASS')
