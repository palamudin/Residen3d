"""Bolt-on aero and recovery hardware for the Virek. Shared posed body and per-kit ranges."""
from pathlib import Path

def apply(s):
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    gear=Path(__file__).with_name('aero.js').read_text()
    gear='\n'.join(t.strip() for t in gear.splitlines() if t.strip() and not t.lstrip().startswith('//'))
    edit('rows=runningGear?113000:81920','rows=runningGear?113000:97280')
    edit('function buildHT15Gear(tri,detail,endRoad){','function buildHT15Gear(tri,detail,endRoad,choose,only){')
    edit(' const wheels=fn=>{for(wheel=1;wheel<=4;wheel++){',gear+"""
 if(only)return coachwork();
 const wheels=fn=>{for(wheel=1;wheel<=4;wheel++){""")
    edit('  for(let i=0;i<220;i++){','''  for(let n=0;n<(bolts?bolts.length:220);n++){
   const i=bolts?bolts[n]:n;''')
    edit(' floor(0,156,1667,shield',' choose(119);floor(0,156,1667,shield')
    edit('box(s*258,154,1340+29*j,107,16,5,iron,7)\n }','box(s*258,154,1340+29*j,107,16,5,iron,7)\n }\n coachwork();')
    edit('const faces=[[],[],[]],rest=new Float32Array(capacity*10)', '''let mask=0;
 const aero=Array.from({length:7},()=>[]),choose=m=>mask=m;
 const faces=[[],[],[]],rest=new Float32Array(capacity*10)''')
    edit('  faces[w||part<74?0:part<90||part>=102&&part<329?1:2].push(i,j,k);','''  if(mask){for(let t=0;t<7;t++)if(mask&(1<<t))aero[t].push(i,j,k)}
  else faces[w||part<74?0:part<90||part>=102&&part<329?1:2].push(i,j,k);''')
    # Authored triangle runs of the boot wing, front lip, side splitters
    # and valance. Use separate skins only on the reshaped crawler shell.
    edit(' let closeIndices=null,roadCount=0,detailCount=0;', ''' let closeIndices=null,roadCount=0,detailCount=0;
 const runs=new Uint32Array(400);
 function bodyPanel(a,b,c,col,m,w,p){
  const n=runs[p]++;
  mask=p===334&&n>=3299&&n<3515?64:
   p===341&&n>=3850?69:
   (p===369||p===370)&&n>=1011?(n>=1023?64:101):
   p===363?(n>=1400?64:119):
   p===341||p===362||p===335||p===331||p===332||p===364||p===365?119:0;
  if(mask===119&&p!==363){
   const front=p!==362&&p<364,y=front?.54:.68;
   if(Math.min(a[1],b[1],c[1])>=y)mask=0;
   else{
    const lift=v=>{
     if(v[1]>=y)return v;
     if(!v.up){
      const d=y-v[1],q=v.up=v.slice();
      q[1]+=d*(front?.49:.54);q[2]+=d*(front?-.2:.22);
      q.skin=v.skin.up??=v.skin.slice()
     }
     return v.up
    };
    mask=8;addTriangle(lift(a),lift(b),lift(c),col,m,w,p);mask=119
   }
  }
  addTriangle(a,b,c,col,m,w,p);mask=0
 }''')
    edit('},()=>{roadCount=faces[0].length});','},()=>{roadCount=faces[0].length},choose);')
    edit('   addTriangle(a,b,c,col,m,w,part)\n  })\n }else buildCar(addTriangle);','''   bodyPanel(a,b,c,col,m,w,part)
  })
 }else{buildHT15Gear(addTriangle,null,null,choose,true);buildCar(bodyPanel)}''')
    edit('return {base,vertices,indices,detail,detailCount,roadCount,frameCount,cabinCount,update,samples','return {aero,base,vertices,indices,detail,detailCount,roadCount,frameCount,cabinCount,update,samples')
    edit(' const {base,indices,detail,roadCount,detailCount,frameCount,cabinCount,data,samples,source}=createBodyMesh(true);',''' const {aero,base,indices,detail,roadCount,detailCount,frameCount,cabinCount,data,samples,source}=createBodyMesh(true);
 let focusKit;
 const pieces=aero.map(t=>create(t.length*4,GPUBufferUsage.INDEX,new Uint32Array(t)));
 function fairing(pass,k){
  if(!pieces[k])k=6;
  pass.setIndexBuffer(pieces[k],'uint32');pass.drawIndexed(aero[k].length);return 1
 }''')
    edit('  update(enc,cage,car,pose){','  update(enc,cage,car,pose){\n   focusKit=car?.rrKit;')
    edit('pass.drawIndexed(indices.length-cabinCount,1,cabinCount);\n    return 2','pass.drawIndexed(indices.length-cabinCount,1,cabinCount);\n    return 2+fairing(pass,slot.car.rrKit)')
    edit('pass.drawIndexed(indices.length+(close?detailCount-roadCount:0));return 1','pass.drawIndexed(indices.length+(close?detailCount-roadCount:0));return 1+fairing(pass,slot.car.rrKit)')
    edit('pass.drawIndexed((section===1?frameCount:section===2?cabinCount:indices.length)+(close?detailCount-roadCount:0))','''pass.drawIndexed((section===1?frameCount:section===2?cabinCount:indices.length)+(close?detailCount-roadCount:0));
   return section===1||section===2?1:1+fairing(pass,focusKit)''')
    edit('vehicle.draw(pass,cam.section,rigCam.inCar,rigCam.wheelDetail);drawCount++','drawCount+=vehicle.draw(pass,cam.section,rigCam.inCar,rigCam.wheelDetail)')
    edit('vehicle.draw(pass,cam.section);drawCount++','drawCount+=vehicle.draw(pass,cam.section)')
    edit('  const {vertices:v,indices:idx}=mesh;','''  const {vertices:v,indices,aero}=mesh;
  const trim=aero[car.rrKit]||aero[6];
  if(body.trim!==trim){
   body.trim=trim;body.pack=new Uint32Array(indices.length+trim.length);
   body.pack.set(indices);body.pack.set(trim,indices.length)
  }
  const idx=body.pack;''')
    return s
