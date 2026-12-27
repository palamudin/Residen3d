# Fit continuous original geometry to the Virek's real opening, using measured E39 fit as reference.
import json,sys
from pathlib import Path
from collections import defaultdict
import numpy as np
from scipy.interpolate import PchipInterpolator
model,src,dst=map(Path,sys.argv[1:4]);data=json.loads(model.read_text())
def key(v):return ','.join(str(int(np.floor(x*1e6+.5))) for x in v[:3])
F=data['83'];edge=defaultdict(set)
for face in F:
 ks=[key(v) for v in face[2:]]
 for k in ks:edge[k].update(ks)
P={key(v):v[:3] for f in F for v in f[2:]}
skip=set();cl=[];seen=set()
for k in edge:
 if k in seen:continue
 Q=[k];seen.add(k);group=[]
 while Q:
  u=Q.pop();group.append(u)
  for v in edge[u]-seen:seen.add(v);Q.append(v)
 if max(P[k][2] for k in group)>.85:skip.update(group);cl.append(group)
assert sorted(map(len,cl))==[82,83]
ht=[.925,.953,.99,1.04,1.10,1.16,1.22,1.28,1.33,1.359,1.381,1.397]
# Per section: z at rear/front limits; outboard distance of door and windshield lip.
v=[[.856,.923,.709,.683],[.800,.932,.724,.668],[.754,.918,.733,.677],[.661,.850,.733,.663],[.589,.767,.710,.635],[.493,.665,.680,.613],[.400,.572,.660,.595],[.303,.479,.628,.571],[.217,.387,.609,.546],[.158,.319,.589,.527],[.105,.244,.569,.515],[.057,.173,.537,.503]]
env=PchipInterpolator(ht,v)
ring=np.unique(np.r_[np.linspace(ht[0],ht[-1],46),ht])
ang=np.arange(16)*np.pi/8
mesh=[]
for sign in (-1,1):
 a=[]
 for y in ring:
  r,f,outer,inner=env(y)
  for t in ang:
   u=.5-.5*np.cos(t)
   # smooth low crown on the viewer side; wide returns bury behind factory seals.
   d=(1-u)*outer+u*inner-(.010+.007*u)*np.sin(t)
   z=(1-u)*r+u*f
   a.append([sign*d,y,z])
 nrm=np.zeros((len(a),3));FS=[]
 def face(i,j,k):
  if sign<0:j,k=k,j
  FS.append([i,j,k])
  z=np.cross(np.array(a[j])-a[i],np.array(a[k])-a[i]);nrm[[i,j,k]]+=z
 for i in range(len(ring)-1):
  for j in range(16):
   k=(j+1)%16;c=i*16;face(c+j,c+k,c+j+16);face(c+k,c+k+16,c+j+16)
 for i in range(1,15):
  face(0,i+1,i);end=(len(ring)-1)*16;face(end,end+i,end+i+1)
 # Orient the exterior correctly on both panels.
 if nrm[0,2]>0:nrm=-nrm;FS=[(i,k,j) for i,j,k in FS]
 vv=np.round(np.c_[a,nrm/np.maximum(np.linalg.norm(nrm,axis=1)[:,None],1e-9)],6).tolist()
 mesh.append([vv,FS])
s=src.read_text()
anchor=' function virekVertex22(v,kind,mesh=0) {'
s=s.replace(anchor,' const virekCabin24='+json.dumps(mesh,separators=(',',':'))+';\n const virekOldCabin24=new Set('+json.dumps(sorted(skip),separators=(',',':'))+''');
 const cabinKey24=v=>v.slice(0,3).map(p=>Math.round(p*1e6)).join(',');
'''+anchor,1)
s=s.replace('    for (let j=0;j<nf;++j)', '    for (let j=0;j<nf;++j)',1)
anchor='    for (let j=0;j<nf;++j)'
anchor='    for (let j=0; j<nf; ++j) {'
s=s.replace(anchor,'''    if(meshId===83){
     const old=[...new Map(vertices.filter(v=>virekOldCabin24.has(cabinKey24(v))).map(v=>[cabinKey24(v),v])).values()];
     for(const [coords,faces] of virekCabin24){
      const v=coords.map(c=>{
       const near=[];
       for(const v of old){
        const d=(c[0]-v[0])**2+(c[1]-v[1])**2+(c[2]-v[2])**2;
        near.push([d,v.skin]);
       }
       near.sort((a,b)=>a[0]-b[0]);
       const W=new Map();
       for(const [d,sk] of near.slice(0,4)){
        const q=1/(d+.00010);
        for(let i=0;i<sk.length;i+=2)W.set(sk[i],(W.get(sk[i])||0)+q*sk[i+1]);
       }
       const rows=[...W].sort((a,b)=>b[1]-a[1]).slice(0,8);
       const sum=rows.reduce((a,r)=>a+r[1],0);
       let leftover=4095;
       const skin=rows.flatMap(([i,w],j)=>{
        const n=j===rows.length-1?leftover:Math.min(leftover,Math.floor(4095*w/sum));
        leftover-=n;return n?[i,n/4095]:[];
       });
       const r=c.slice();r.skin=skin;return r;
      });
      for(const [a,b,c] of faces)tri(v[a],v[b],v[c],[.1647,.1647,.1765],6,0,83);
     }
    }
'''+anchor,1)
s=s.replace('      tri(a,b,c,color,tag&7,tag>>3,meshId);','''      if(meshId!==83||![a,b,c].every(v=>virekOldCabin24.has(cabinKey24(v))))tri(a,b,c,color,tag&7,tag>>3,meshId);''',1)
assert 'const old=[...new Map' in s
s=s.replace('const forward=(q)=>mesh===83?virekGarnish23(virekFit22(q,kind)):virekFit22(q,kind);','''const forward=q=>{
  const a=virekFit22(q,kind);
  if(mesh===83)return virekGarnish23(a);
  if(mesh===87){
   const [x,y,z]=a,d=Math.abs(x);
   // Set the shallow header returns back into the liner above the
   // new cover. Preserve visors, lamps, and the center roof panel.
   const edge=smooth(.482,.559,d)*smooth(.145,.218,z)*(1.-smooth(.311,.360,z))*
    smooth(1.245,1.286,y)*(1.-smooth(1.328,1.402,y));
   return [x,y+.040*edge,z-.019*edge];
  }
  if(mesh!==2&&mesh!==3)return a;
  const [x,y,z]=a,d=Math.abs(x);
  const inner=.692-.280*(y-1.)-.038*smooth(1.08,1.28,y);
  const band=smooth(.942,1.022,y)*(1.-smooth(1.327,1.389,y));
  const v=.025*band*(1.-smooth(inner-.004,inner+.052,d));
  return [x+Math.sign(x)*v,y,z];
 };''')
# Follow the reshaped molding rather than the old narrower projection mask.
s=s.replace('smoothstep(trimFront-.19,trimFront-.01,p.z)','smoothstep(trimFront-.25,trimFront-.10,p.z)',1)
dst.write_text(s)
