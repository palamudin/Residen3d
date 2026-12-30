import re,base64,json,sys,pathlib
root=pathlib.Path(__file__).parent
src=pathlib.Path(sys.argv[1]); dest=pathlib.Path(sys.argv[2])
s=src.read_text()
def replace(a,b):
 global s
 if s.count(a)!=1:raise ValueError((a[:120],s.count(a)))
 s=s.replace(a,b,1)
# Replace only the embedded vehicle asset. Keep the other compressed assets and all game logic.
b64=base64.b64encode((root/'sport-car.bin.gz').read_bytes()).decode()
s,n=re.subn(r'("car":")[A-Za-z0-9+/=]+(")',lambda m:m[1]+b64+m[2],s,count=1);assert n==1
replace('driveCarBytes=restoreBody(assets.car);','driveCarBytes=assets.car;')
# Remove legacy HT22/23/24 fitting and the old generated dashboard.
a=s.index('/* Virek 218 HT23 hillclimb edition.')
b=s.index('// One rest mesh for WebGPU',a)
s=s[:a]+'''// Sport browser vehicle: prebound positional cage, authored corner normals.
function buildCar(tri){
 const packed=driveCarBytes;let cursor=0;
 const byte=()=>packed[cursor++];
 const index=()=>byte()|byte()<<8;
 const coord=()=> (index()<<16>>16)*.0001;
 const axis=()=> (byte()<<24>>24)/127;
 while(cursor<packed.length){
  const meshId=index(),points=new Array(index()),vertices=new Array(index()),nf=index();
  for(let i=0;i<points.length;i++)points[i]=[coord(),coord(),coord()];
  const weld=new Map();
  for(const p of points){
   const skin=[];let sum=0;
   while(sum<4095){
    const k=index()|byte()<<16,w=k>>>12;
    if(!w||skin.length>=16)throw Error('Invalid Sport weights');
    skin.push(k&4095,w/4095);sum+=w;
   }
   if(sum!==4095)throw Error('Sport skin sum');
   const key=p.join(',');p.skin=weld.get(key)||skin;weld.set(key,p.skin);
  }
  for(let i=0;i<vertices.length;i++){
   const p=points[index()];const v=[...p,axis(),axis(),axis()];if(![338,340,359,361].includes(meshId))v.skin=p.skin;vertices[i]=v;
  }
  for(let j=0;j<nf;j++){
   const a=vertices[index()],b=vertices[index()],c=vertices[index()],col=[byte()/255,byte()/255,byte()/255],tag=byte();
   if(!a||!b||!c)throw Error('Invalid Sport face');tri(a,b,c,col,tag&7,tag>>3,meshId);
  }
 }
 if(cursor!==packed.length)throw Error('Sport packet tail');
 return {wheelCenters:[[-.791,.35,1.365],[.791,.35,1.365],[-.791,.35,-1.365],[.791,.35,-1.365]],radius:.35};
}
;
'''+s[b:]
# Legacy ordinal masks and dashboard overlay must not read new topology.
replace('const capacity=runningGear?600000:400000,rows=runningGear?113000:97280;', 'const capacity=runningGear?620000:490000,rows=runningGear?320000:320000;')
replace('if(virekWheel22(f))','if(true)')
a=s.index(' const runs=new Uint32Array(400);');b=s.index(' if(runningGear){',a)
s=s[:a]+''' function bodyPanel(a,b,c,col,m,w,p){mask=0;addTriangle(a,b,c,col,m,w,p)}
'''+s[b:]
a=s.index('  buildCar((a,b,c,col,m,w,part)=>{');b=s.index(' // Bows, headers',a)
s=s[:a]+'''  buildCar(bodyPanel)
 }else{buildHT15Gear(addTriangle,()=>{},()=>{},choose,false);buildCar(bodyPanel)}
'''+s[b:]
# Keep the procedural contact tyres and brakes. Replace both generated rim
# LODs with the Sport's own radial-fit rotating alloy geometry.
replace('tyre(false);rim(false);brakes(false)','tyre(false);brakes(false)')
replace('tyre(true);rim(true);brakes(true)','tyre(true);brakes(true)')
# Retarget tear detection and detached collision envelopes to the actual
# Sport body. Keep the calibrated break work and the original cage solver.
parts=json.loads((root/'islands.json').read_text())
replace('const tearIds=new Uint8Array(394);','const sportIslands='+json.dumps(parts,separators=(',',':'))+';\n'+
'const sportHinges=[[0,.63,1.75],[0,.67,-1.77],[0,.923,1.044],[0,1.127,-1.647],[-.845,.711,.780],[.845,.711,.780],[-.846,.699,-.265],[.846,.699,-.265],[-.80,.88,.91],[.80,.88,.91]];\n'+
'skins.forEach((row,i)=>{row[0]=sportIslands[i].center;row[1]=sportIslands[i].half;row[3]=sportHinges[i]});\nconst tearIds=new Uint8Array(394);')
a=s.index('function releasedShape(c,i){');b=s.index('function pieceStep',a)
s=s[:a]+'''function releasedShape(c,i){
 const d=c.structure.delta;
 const lo=[9,9,9],hi=[-9,-9,-9],points=[];
 for(const v of sportIslands[i].points){
  for(let k=0;k<3;k++){
   let q=v[k];for(let j=0;j<4;j++)q+=d[3*v[3+j]+k]*v[7+j]/4095;
   lo[k]=Math.min(lo[k],q);hi[k]=Math.max(hi[k],q);points.push(q)
  }
 }
 const pivot=Vmul(Vadd(lo,hi),.5);
 for(let k=0;k<points.length;k++)points[k]-=pivot[k%3];
 return {pivot,h:Vmul(Vsub(hi,lo),.5),points:new Float32Array(points)}
}
'''+s[b:]
# The selected Sport cockpit uses the actual authored eye and steering hub.
replace('const height=1.162+.01*jog37[2],seat=-.170+.01*jog37[0]', 'const height=1.146+.01*jog37[2],seat=-.164+.01*jog37[0]')
# Update GPU cockpit steering pivot in both shader uses. The Lite cockpit
# uses its own projection path; verify there separately.
assert s.count('-.38,.892,.251')==2
s=s.replace('-.38,.892,.251','-.38,.871,.292')
s=s.replace('0.44025261','0.29847577').replace('0.89787395','0.95441718').replace('.89788','.95442').replace('.44024','.29848')
# Keep the supplied glazing support bounds, not HT15 projections.
atlas=json.loads((root/'atlas.json').read_text())
s,n=re.subn(r'(const glassAtlas=\(\(\)=>\{\s*const panes=)\[.*?\];',lambda m:m[1]+json.dumps(atlas,separators=(',',':'))+';',s,count=1,flags=re.S);assert n==1
# A new body mapping changes the network appearance contract. Don't silently
# connect with an old geometry binary.
s=s.replace('pikes08-upper-gears:','pikes08-upper-gears-sport:').replace("peakLink('upper-gears:","peakLink('upper-gears-sport:").replace('crash-roulette-arcade35-upper-gears:','crash-roulette-arcade35-upper-gears-sport:')
s=s.replace('Virek 218 HT23','Virek 218 Sport')
dest.write_text(s)
print(dest,len(s))
