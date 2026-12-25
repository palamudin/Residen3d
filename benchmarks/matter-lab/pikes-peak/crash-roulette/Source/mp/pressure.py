"""Learn low engine orders and cycle variation from the CC0 donor recording.

The original 16 kHz recording is already in the unmodified base release.
Window two periods per pulse with a Hann taper, then rotate the harmonics
by that pulse's fundamental phase. Do not replay or pitch a complete loop.
"""
import base64, cmath, json, math, re

def learn(source):
    packed = re.search(r'const samples=\{"motor":"([^"]+)"', source)
    data = base64.b64decode(packed[1],validate=True)
    assert len(data)==13458
    pcm=[math.copysign((64**(abs(v-128)/127)-1)/63,v-128) for v in data]
    period=len(pcm)/36
    cycles=[]
    for j in range(36):
        center=period*j
        points=[]
        for i in range(math.ceil(center-period),math.ceil(center+period)):
            angle=math.tau*(i-center)/period
            points.append((angle,pcm[i%len(pcm)]*(1+math.cos(angle))/period))
        order=[sum(v*cmath.exp(-1j*k*t) for t,v in points) for k in range(1,13)]
        phase=cmath.phase(order[0])
        cycles.append((phase,[x*cmath.exp(-1j*k*phase) for k,x in enumerate(order,1)]))
    mean=sum(abs(x[0]) for _,x in cycles)/len(cycles)
    rows=[]
    for j,(_,orders) in enumerate(cycles):
        a,b=cycles[(j+1)%36][0],cycles[(j-1)%36][0]
        jitter=math.remainder(a-b,math.tau)/(2*math.tau)
        row=[round(jitter*10000)]
        for value in orders:
            row+= [round(value.real/mean*5000),round(-value.imag/mean*5000)]
        rows.append(row)
    assert max(abs(r[0]) for r in rows)<550
    return json.dumps(rows,separators=(',',':'))

if __name__=='__main__':
    from pathlib import Path
    rows=json.loads(learn(Path('release/Pikes-Peak-Surface-06.html').read_text()))
    import statistics as stats
    print('36 cycles. RPM jitter RMS %.3f%%'%(stats.pstdev(r[0] for r in rows)/100))
    for k in range(12):
        f=sum(complex(*r[1+2*k:3+2*k]) for r in rows)/180000
        print(k+1, 'mean amplitude %.4f'%abs(f))
