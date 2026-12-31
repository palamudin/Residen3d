import base64,collections,gzip,json,pathlib,re,struct,sys,math
import ast
import numpy as np
from scipy.spatial import cKDTree
root=pathlib.Path(__file__).parent
baseline=pathlib.Path(sys.argv[1]).read_text()
rig=baseline[baseline.index('const VIREK_RIG='):]
groups=json.loads(re.search(r'const groups=(\[.*?\]);',rig).group(1))
ids=np.frombuffer(base64.b64decode(re.search(r'const id=bytes\("([^"]+)',rig).group(1)),np.uint8)
rest=np.frombuffer(base64.b64decode(re.search(r'new Int16Array\(bytes\("([^"]+)',rig).group(1)),dtype='<i2').reshape(-1,3)*.0001
G=np.array(groups)[ids]
tear_groups=['front_bumper','rear_bumper','rear_valance','bonnet','boot','door_L','door_R','door_rear_L','door_rear_R','door_card_FL','door_card_FR','door_card_RL','door_card_RR','mirror_L','mirror_R','front_wing_L','front_wing_R']
# Bind each detachable render component exclusively to its own existing
# panel samples. Door window glass is the exception: own glass samples
# plus its parent panel, with the existing glass fracture ID.
def classify(name,parent,p):
 side='L' if p[0]<0 else 'R'; a=side=='R'
 for k,part,g in [('Screen',97,'glass_windshield'),('Backlight',90,'glass_rear'),('FrontL',91,'glass_L_front'),('RearL',93,'glass_L_rear'),('QuarterL',92,'glass_L_quarter'),('FrontR',94,'glass_R_front'),('RearR',96,'glass_R_rear'),('QuarterR',95,'glass_R_quarter')]:
  if name in (f'Glazing.{k}.Pane',f'Glazing.{k}.Laminate'):return part,[g],2
 for k,part,g in [('FrontDoorL',337,'door_L'),('FrontDoorR',339,'door_R'),('RearDoorL',358,'door_rear_L'),('RearDoorR',360,'door_rear_R'),('Bonnet',333,'bonnet'),('Deck',334,'boot'),('MirrorL',344,'mirror_L'),('MirrorR',345,'mirror_R')]:
  if parent==k:
   cand=[g]
   if 'Door' in k:
    if name.startswith(('Cabin.','Shell.')):part={'FrontDoorL':78,'FrontDoorR':79,'RearDoorL':84,'RearDoorR':85}[k]
    card=('door_card_F' if k.startswith('Front') else 'door_card_R')+k[-1]
    cand+=[card]
    if 'Window' in name or 'Pillar' in name or 'Seal' in name:cand+=['glass_'+k[-1]+('_front' if k.startswith('Front') else '_rear')]
   if name.startswith('Glazing.Mirror') and name.endswith('Reflector'):return part,cand,None
   return part,cand,None
 if parent=='Steering':return 89,['dashboard'],None
 if name.startswith(('Exterior.Nose.','Exterior.RadiatorDuct.','Exterior.OuterDuct')):return 341,['front_bumper'],None
 if name.startswith(('Exterior.RearBumper.','Exterior.Park')):return 362,['rear_bumper','rear_valance'],None
 if name.startswith('Exterior.FrontFender'):return 380+int(a),['front_wing_'+side],None
 if name.startswith('Exterior.RearFender'):return 356+int(a),['rear_quarter_'+side],None
 if name.startswith('Exterior.Sill'):return 369+int(a),['rocker_'+side],None
 if name.startswith(('Exterior.Roof.','Exterior.CantRail')):return 366,['roof','body_shell'],None
 if name.startswith(('Cabin.Roof.','Cabin.Headliner')):return 87,['roof','body_shell'],None
 if name.startswith('Cabin.Apillar'):return 83,['A_pillar_'+side,'channel_'+side],None
 if name.startswith('Exterior.Apillar'):return 367,['A_pillar_'+side,'channel_'+side,'body_shell'],None
 if name.startswith(('Cabin.Instrument','Cabin.Vent','Cabin.Column','Cabin.Gauge','Cabin.Dash','Cabin.Cluster')):return 88,['dashboard'],None
 if name.startswith('Cabin.'):return 82,None,None
 if name.startswith(('Shell.','Power.')):return 60,None,None
 if name.startswith('Optics.'):
  # Headlamps stay with the fixed lamp carrier, not the detachable bumper.
  return (348+int(a) if p[2]>0 else 364+int(a)),None,None
 return 329,None,None
# Fixed and moving sample pools keep the old cage node indices unchanged.
fixed=np.flatnonzero(~np.isin(G,tear_groups)&~np.char.startswith(G,'wheel_')&~np.char.startswith(G,'glass_'))
trees={}
def tree(names):
 key=tuple(names or [])
 if key not in trees:
  ii=np.flatnonzero(np.isin(G,names)) if names else fixed
  assert len(ii)>=4,key
  trees[key]=(ii,cKDTree(rest[ii]))
 return trees[key]
# Exhaustive mapped material families. Extended byte tags 64..71 are
# non-wheel classes; keep the original 0..7 and 8*wheel coding intact.
SPORT_PAINT=[230,43,20]  # canonical pre-Sport red paint code; selectable kit remains authoritative
METALS={'alloy','cast','chrome','coated','darkalloy','frame','gunmetal','iron','satin','steel','hot','brass','coil','friction','track'}
MATTE={'belt','black','blue','carpet','ceramic','graphite','nappa','pad','raised','rim','rubber','saddle','seal','shadow','suede','switch','tail','thread','tread','walnut','warning','prism'}
LOW_EMISSIVE={'cartography','dial','display','glyph','map'}
HIGH_EMISSIVE={'lcd','cyan'}
def material_code(name,forced,part,obj,parent,wheel,rgb):
 s=name.split('/')[-1].strip().lower()
 if wheel:return 1,rgb
 if forced==2:return 2,rgb
 if parent=='Tachometer' and obj.endswith('.Needle'):return 70,rgb
 if parent=='Speedometer' and obj.endswith('.Needle'):return 71,rgb
 if s=='pearl' and part>=329:return 1,SPORT_PAINT
 if s=='mirror':return 65,rgb
 if s=='instrumentglass':return 66,rgb
 if s in ('glass','privacy','lens'):return 67,rgb
 if s=='clearred':return 68,rgb
 if s=='lamp':return 5,rgb
 if s=='ruby' and obj.startswith('Optics.') and obj.endswith('.Brake'):return 4,rgb
 if s in HIGH_EMISSIVE:return 69,rgb
 if s in LOW_EMISSIVE:return 64,rgb
 if s=='amber':return (69 if obj.startswith('Cabin.') else 64),rgb
 if s=='red' and obj.startswith('Cabin.'):return 64,rgb
 if s=='tail' and obj.endswith('.LightPipe'):return 64,rgb
 if s in METALS:return 3,rgb
 if s in MATTE or s in ('red','ruby','pearl','none'):return 6,rgb
 raise ValueError(('unmapped material',name,obj))
material_counts=collections.Counter()
blobs=[];summary=[];glass={};islands=[[] for _ in range(10)]
partsets=[{341,335,331,332},{362,363,364,365},{333},{334,371,373},{337,344,354,376,78,34,36,38,91},{339,345,355,377,79,35,37,39,94},{358,346,378,84,53,55,57,93},{360,347,379,85,54,56,58,96},{380,348},{381,349}]; total=0; npoints=0; maxdist=0; maxquant=0; used=collections.Counter()
for ix,o in enumerate(json.loads((root/'objects.json').read_text())):
 z=np.load(root/f'o{ix:04}.npz');p=z['p']; n=z['n'];f=z['f'];name=o['name'];parent=o['parent']
 if not len(f):continue
 # Runtime-only inner cowl clearance: the wide, steered semi-slick reaches
 # the outboard dome lip at half bump. Move only the outermost lip inboard
 # with a smooth taper, preserving the central suspension mounting region.
 if name in ('Power.Cowl.DomeL','Power.Cowl.DomeR'):
  p=p.copy();n=n.copy();ax=np.abs(p[:,0]);t=np.clip((ax-.58)/.095,0.,1.);w=t*t*(3.-2.*t)
  # Correct the corner normal for the differentiable lateral warp.
  derivative=1.-.018*6.*t*(1.-t)/.095
  corner=f[:,3:6].ravel();point=f[:,:3].ravel()
  idx,first=np.unique(corner,return_index=True)
  n[idx,0]/=derivative[point[first]]
  n[idx]/=np.maximum(1e-10,np.linalg.norm(n[idx],axis=1,keepdims=True))
  p[:,0]-=np.sign(p[:,0])*.018*w
 part,names,forced=classify(name,parent,p.mean(axis=0))
 wheel=0
 if name.startswith('Wheels.'):
  wheel={'FL':1,'FR':2,'RL':3,'RR':4}[name.split('.')[1]]
  part=[338,340,359,361][wheel-1];names=None;forced=1
 # Fixed headlamp group must not inherit the old fender tear IDs 348/349.
 if name.startswith('Optics.') and part in (348,349):part=350+int(p.mean(axis=0)[0]>0)
 # Rear lamps on boot follow their parent; lamps attached to body stay fixed.
 if name.startswith('Optics.') and parent=='Body' and part in (364,365):part=372
 p=np.rint(p*10000)*.0001
 if 90<=part<=97:glass[part]=p.copy()
 ii,t=tree(names); ds,ixs=t.query(p,k=min(4,len(ii)));maxdist=max(maxdist,float(ds[:,0].max()) if not wheel else 0)
 weights=1/(ds*ds+.00020); weights/=weights.sum(axis=1)[:,None]
 q=np.floor(weights*4095).astype(np.int64);q[:,0]+=4095-q.sum(axis=1);maxquant=max(maxquant,float(np.abs(q/4095-weights).max()))
 for j,parts in enumerate(partsets):
  if part in parts:
   # Glass disappears from the collision shell when detached; do not
   # enlarge a separated door's physical hull with its vanished window.
   if not 90<=part<=97:islands[j].append(np.column_stack((p,ii[ixs],q)))
 # Weld identical positions within object. All hard edges retain their corner normals.
 pos=np.rint(p*10000).astype('<i2'); assert np.abs(p).max()<3.2767
 _,rev=np.unique(pos,axis=0,return_inverse=True)
 # explicit point list uses all vertices; each position owns its normalized skin.
 # vertex split key (point,normal). Invert triangle winding from Blender to game.
 normals=np.rint(n*127).clip(-127,127).astype(np.int16)
 pairs=np.column_stack((f[:,:3].reshape(-1),normals[f[:,3:6].reshape(-1)]))
 vs,inv=np.unique(pairs,axis=0,return_inverse=True);inv=inv.reshape(-1,3)
 assert max(len(p),len(vs),len(f))<65536,(name,len(p),len(vs),len(f))
 # Omit degenerate faces after position quantization.
 xyz=pos[f[:,:3]].astype(np.float64)
 keep=(np.linalg.norm(np.cross(xyz[:,1]-xyz[:,0],xyz[:,2]-xyz[:,0]),axis=1)>0)
 f=f[keep];inv=inv[keep]
 if not len(f):continue
 # Each chunk: part, point count, split-normal count, face count, then
 # point coordinates and four quantized weights, loop normals, face records.
 blob=bytearray(struct.pack('<4H',part,len(pos),len(vs),len(f)))+pos.tobytes()
 for js,ws in zip(ii[ixs],q):
  for j,w in zip(js,ws):
   if w:blob.extend(int(j|(w<<12)).to_bytes(3,'little'))
 for a,b,c,d in vs:blob.extend(struct.pack('<Hbbb',a,b,c,d))
 for tri,mi in zip(inv,f[:,6]):
  mn,rgb=o['materials'][mi] if mi<len(o['materials']) else ('None',[80]*3)
  m,rgb=material_code(mn,forced,part,name,parent,wheel,rgb)
  # The authored trip screen contains a demonstration "D 3 / 70".
  # Its labels/temperature stay modeled; only the changing gear and speed
  # glyphs are suppressed. The actual display face gets the live tag.
  if name=='Cabin.Binnacle.TripDisplay':
   mat=mn.split('/')[-1].strip()
   ys=pos[vs[tri,0],1]*.0001
   if mat=='Display':m=72
   elif mat=='Cyan' or (mat=='LCD' and ys.min()>.864):m=73
  material_counts[(mn,m+8*wheel)]+=1
  blob.extend(struct.pack('<3H4B',*tri,*rgb,m+8*wheel))
 blobs.append(blob);npoints+=len(pos);total+=len(f);used[part]+=len(f)
 summary.append(dict(name=name,parent=parent,part=part,groups=names,triangles=len(f),nearestMaxM=float(ds[:,0].max())))
payload=b''.join(blobs);(root/'sport-car.bin.gz').write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
atlas=[]
for j,old in enumerate(ast.literal_eval(re.search(r'const glassAtlas=\(\(\)=>\{\s*const panes=(\[.*?\]);',baseline,re.S).group(1))):
 p=glass[90+j];w,h,start,top,base,slope,*slot=old
 k=.468 if j==7 else .36 if j==0 else 1.
 u=p[:,0] if slope else p[:,2]
 proj=-k*p[:,1]+slope*p[:,2]
 u0=float(u.min()-.002);w=float(u.max()+.002-u0)
 v0=float(proj.min()-.002);h=float(proj.max()+.002-v0)
 top=-v0/k;base=0
 atlas.append([w,h,u0,top,base,slope,*slot])
(root/'atlas.json').write_text(json.dumps(atlas))
island_data=[]
for j,items in enumerate(islands):
 a=np.vstack(items); pts=a[:,:3]
 # retain axis extrema and fill a bounded representative contact set
 ix=list(dict.fromkeys([int(x) for x in np.r_[np.argmin(pts,axis=0),np.argmax(pts,axis=0)]]))
 dist=np.min(np.sum((pts[:,None,:]-pts[ix][None,:,:])**2,axis=-1),axis=1)
 while len(ix)<80:
  k=int(np.argmax(dist))
  if dist[k]<1e-10:break
  ix.append(k);dist=np.minimum(dist,np.sum((pts-pts[k])**2,axis=1))
 lo,hi=pts.min(0),pts.max(0)
 island_data.append(dict(center=((lo+hi)/2).tolist(),half=((hi-lo)/2).tolist(),points=[[round(float(v),4) for v in r[:3]]+[int(v) for v in r[3:]] for r in a[ix]]))
(root/'islands.json').write_text(json.dumps(island_data,separators=(',',':')))
report=dict(materials=[dict(name=n,tag=t,faces=count) for (n,t),count in sorted(material_counts.items())],objects=len(summary),triangles=total,positions=npoints,rawBytes=len(payload),maxNearestM=maxdist,maxWeightError=maxquant,parts=dict(used),objectsMapping=summary)
(root/'mapping.json').write_text(json.dumps(report,indent=2))
print({k:v for k,v in report.items() if k!='objectsMapping'})
