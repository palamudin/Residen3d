#!/usr/bin/env python3
"""Apply Virek HT22 fit to standalone Pikes Peak Crash Roulette R37/R43."""
import argparse
from pathlib import Path

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('input',type=Path);p.add_argument('output',type=Path)
p.add_argument('--landing', choices=('home','roulette'), default='roulette')
a=p.parse_args()
if a.input.resolve()==a.output.resolve():p.error('Use a new output path')
s=a.input.read_text()
def edit(old,new):
 global s
 if s.count(old)!=1: raise RuntimeError(f'Unexpected source: {s.count(old)} matches for {old[:105]!r}')
 s=s.replace(old,new,1)
def wgsl(old,new):edit(old.replace('\n','\\n'),new.replace('\n','\\n'))

edit('function buildCar(tri) {','''// HT22: apply the artist fit to the original Virek mesh, before either
// renderer takes its rest-state and damage samples. No donor data shipped.
function virekFit22(p,kind=0) {
 const [x,y,z]=p;
 if(kind) {
  const u=Math.cos(4.12*Math.PI/180),v=Math.sin(4.12*Math.PI/180);
  const dh=y-.877,df=z-.331;
  const w=kind===1?1:smooth(-.259,-.099,.37460659*dh-.92718385*df);
  return [x,y+w*(.015+(u-1)*dh-v*df),z+w*(-.080+v*dh+(u-1)*df)];
 }
 // A common map on glass, border and adjacent edges preserves coincident
 // vertices, including split normal seams. Door-side edges do not move.
 const d=Math.abs(x),t=Math.max(0,Math.min(1.10,(y-1.060)/.300));
 const e=.678-.027*t-.110*t*t, aft=2.73-z-1.72*y-.32*(d-e);
 const w=smooth(1.022,1.075,y)*(1-smooth(1.361,1.410,y))*
    smooth(e-.155,e-.021,d)*(1-smooth(e+.004,e+.104,d))*
    (1-smooth(.020,.133,aft));
 return [x+Math.sign(x)*.040*w,y,z-.019*w];
}
function virekVertex22(v,kind) {
 const q=virekFit22(v,kind), hit=kind||q[0]!==v[0]||q[2]!==v[2];
 if(!hit)return v;
 // Transport authored split normals through the same smooth map using
 // cofactors of the local derivative. Startup only, never per frame.
 const h=.0001, c=[];
 for(let i=0;i<3;i++){
  const a=v.slice(0,3),b=a.slice();
  a[i]+=h;b[i]-=h;
  const A=virekFit22(a,kind),B=virekFit22(b,kind);
  c.push(A.map((x,k)=>(x-B[k])/(2*h)));
 }
 const n=Vnorm(Vadd(Vadd(Vmul(cross3(c[1],c[2]),v[3]),Vmul(cross3(c[2],c[0]),v[4])),Vmul(cross3(c[0],c[1]),v[5])));
 const u=[...q,...n];u.skin=v.skin;return u;
}
const virekWheel22=f=>f>=72&&f<714||f>=852&&f<942||f>=1006&&f<1042||f>=1084&&f<1176||f>=1187;
function buildCar(tri) {''')
edit('''    for (let j=0; j<nf; ++j) {
      const a=vertices[index()], b=vertices[index()], c=vertices[index()];
      const color=[byte()/255,byte()/255,byte()/255], tag=byte();
      tri(a,b,c,color,tag&7,tag>>3,meshId);
    }''','''    const fitCache=meshId===89?[new Map(),new Map()]:null;
    if(!fitCache)for(let i=0;i<vertices.length;i++)vertices[i]=virekVertex22(vertices[i],0);
    for (let j=0; j<nf; ++j) {
      let a=vertices[index()], b=vertices[index()], c=vertices[index()];
      const color=[byte()/255,byte()/255,byte()/255], tag=byte();
      if(fitCache){
       const moving=+virekWheel22(j),cache=fitCache[moving];
       const move=v=>{
        if(cache.has(v))return cache.get(v);
        const u=virekVertex22(v,moving?1:2);
        // The rest-data index cannot straddle independently fitted parts.
        if(v.skin){u.skin=(v.skin.fit22??=[v.skin.slice(),v.skin.slice()])[moving];}
        cache.set(v,u);return u
       };
       a=move(a);b=move(b);c=move(c);
      }
      tri(a,b,c,color,tag&7,tag>>3,meshId);
    }''')
edit('if(f>=72&&f<714||f>=852&&f<942||f>=1006&&f<1042||f>=1084&&f<1176||f>=1187)','if(virekWheel22(f))')
edit('const shaft=(x,y,z)=>[-380+x,877+.92718385*y+.37460659*z,331+.37460659*y-.92718385*z];',
     'const shaft=(x,y,z)=>[-380+x,892+0.89787395*y+0.44025261*z,251+0.44025261*y-0.89787395*z];')
# Packed WGSL shader is a JS string. Wheel pivot, rotation and lighting
# coordinate chart must all move together.
old='vec3f(-.38,.877,.331)';new='vec3f(-.38,.892,.251)'
if s.count(old)!=2:raise RuntimeError('Steering pivots moved')
s=s.replace(old,new)
for u,v in [('vec3f(0.,.37460659,-.92718385)','vec3f(0.,0.44025261,-0.89787395)'),
            ('.92718385,.37460659','0.89787395,0.44025261'),
            ('q.y*.92718+q.z*.37461,.37461*q.y-.92718*q.z','q.y*.89788+q.z*.44024,.44024*q.y-.89788*q.z'),
            ('.375+dial.y*3.24,-.927+dial.y*1.27','.440+dial.y*3.24,-.898+dial.y*1.27')]:
 wgsl(u,v)
# Drive from the measured model eye. Keep existing J offsets and motion;
# the same driver frame is used for single-player, Watch and seats in MP.
edit('c.heave+(.30-.01*jog37[1])*c.roll+(.055+.01*jog37[0])*c.pitch',
     'c.heave+(.38-.01*jog37[1])*c.roll+(-.170+.01*jog37[0])*c.pitch')
edit('height=1.196+.01*jog37[2],seat=.055+.01*jog37[0],tilt=.135;',
     'height=1.162+.01*jog37[2],seat=-.170+.01*jog37[0],tilt=.040;')
edit('Vmul(x,-.30+.01*jog37[1]+dx37)','Vmul(x,-.38+.01*jog37[1]+dx37)')
# Lite is a 2D overlay, not the 3D cabin. Apply an equivalent framing
# adjustment only; don't present the illustrated panel as the donor mesh.
edit('const wx=800,wy=914,diameter=1.15,tilt=.934;',
     'const wx=800,wy=937,diameter=1.22,tilt=.910;')
edit('const dx37=63+6*jog37[1],dy37=41+5*jog37[2];',
     'const dx37=6*jog37[1],dy37=41+5*jog37[2];')
if "const rrLanding='home';" in s:edit("const rrLanding='home';",f"const rrLanding='{a.landing}';")
else:edit("const rrLanding='roulette';",f"const rrLanding='{a.landing}';")
# Update the visible edition, not the R43 network or physics version.
s=s.replace('Virek 218 HT15','Virek 218 HT22')
a.output.parent.mkdir(parents=True,exist_ok=True)
a.output.write_text(s)
