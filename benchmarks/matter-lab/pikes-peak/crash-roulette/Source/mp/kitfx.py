"""Race-clock vinyl reveal, peeled Virek panels and trailing embers."""
from pathlib import Path
import json

def apply(s):
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    def src(ext):
        return '\n'.join(t.strip() for t in Path(__file__).with_suffix(ext).read_text().splitlines() if t.strip() and not t.lstrip().startswith('//'))
    i=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[i:])
    def shader(a,b):
        nonlocal w
        assert w.count(a)==1,(a,w.count(a))
        w=w.replace(a,b)
    shader('var enamel=rrVinyl(ink.xyz,kit);','''var enamel=rrVinyl(ink.xyz,kit);
  if(vinylFrom()>=0&&vinylAge()<.68){
   let age=vinylAge()-vinylTime(ink.xyz);
   let strip=1.-smoothstep(.003,.023,abs(age));
   enamel=mix(rrVinyl(ink.xyz,vinylFrom()),enamel,smoothstep(-.007,.007,age));
   enamel+=strip*vec3f(5.5,1.52,.21)+vec3f(2.2,2.,1.7)*pow(strip,5.);
  }''')
    s=s[:i]+json.dumps(w+'\n'+src('.wgsl')+'\n',ensure_ascii=False)+s[i+n:]
    edit('function equip(d,k){','function equip(d,k,animate=true){')
    edit('d.kit=c.rrKit=k;', '''if(!animate)c.vinyl=null;
  else if(c.rrKit!=null&&c.rrKit!==k&&r.time>=0)c.vinyl={at:r.time,from:c.rrKit};
  d.kit=c.rrKit=k;''')
    edit('r.equip(d,b.gen);','r.equip(d,b.gen,!!prior);')
    edit('equip(d,d.kit);','equip(d,d.kit,false);')
    edit('delete car.rrKit;', 'delete car.rrKit;delete car.vinyl;')
    edit('async function createGpuBody(device,create){',src('.js')+'\nasync function createGpuBody(device,create){')
    edit('let focusKit;', '''let focusKit;
 const paint=vinylAtlas(base,indices).map(a=>({v:create(a.byteLength,GPUBufferUsage.VERTEX,a),n:a.length/10,cache:new WeakMap()}));''')
    edit('  update(enc,cage,car,pose){\n   focusKit=car?.rrKit;', '''  peel(pass,fx,slot,fire){
   const buf=slot?slot.geometry:active,o=paint[+fire];
   let group=o.cache.get(buf);
   if(!group){
    group=device.createBindGroup({layout:fx.pip.getBindGroupLayout(1),entries:[{binding:0,resource:{buffer:buf}}]});
    o.cache.set(buf,group)
   }
   fx.use(pass,-1,slot);pass.setBindGroup(1,group);
   pass.setVertexBuffer(0,o.v);
   if(fire)pass.draw(42,o.n);else pass.draw(o.n)
  },
  update(enc,cage,car,pose,trim){
   focusKit=trim??car?.rrKit;''')
    edit('return 2+fairing(pass,slot.car.rrKit)','return 2+fairing(pass,slot.trim??slot.car.rrKit)')
    edit('return 1+fairing(pass,slot.car.rrKit)','return 1+fairing(pass,slot.trim??slot.car.rrKit)')
    edit("if(v==='precipitationVS')target.writeMask=7;", "if(v==='precipitationVS'||v==='vinylFireVS')target.writeMask=7;")
    edit('return {use(pass,stamp=-1,peer=null){','return {pip,use(pass,stamp=-1,peer=null){')
    edit(' const crowns=await makeCrownAtlas',""" const [vinyl,fire]=await Promise.all([make('vinylVS','vinylFS',geo,'shade',[0]),make('vinylFireVS','vinylFireFS',{...geo,stepMode:'instance'},'trail',[0])]);
 const crowns=await makeCrownAtlas""")
    edit(' function stageGrid(car,list,view,height){',""" let kitClock;
 function peelState(c){
  if(!c.vinyl||c.rrKit==null)return 0;
  const dt=kitClock-c.vinyl.at;
  return dt>=0&&dt<1.92?(c.vinyl.from+1+dt*.5)*.125:0
 }
 function peelTrim(c,v){return v&&v*8%1<.148?c.vinyl.from:c.rrKit}
 function stageGrid(car,list,view,height){""")
    edit('16*((car.rrKit??-1)+1);frame[181]', '16*((car.rrKit??-1)+1)+peelState(car);frame[181]')
    edit('16*((c.rrKit??-1)+1);b[182]', '16*((c.rrKit??-1)+1)+a.peel;b[182]')
    edit('  stageGrid(car,rivals,rigCam,h);', '''  kitClock=cam.roulette?.time;
  stageGrid(car,rivals,rigCam,h);
  const liveVinyl=peelState(car);
  for(const a of peers){a.peel=peelState(a.car);a.trim=peelTrim(a.car,a.peel)}''')
    edit("enc,car.structure,car,rigCam);","enc,car.structure,car,rigCam,peelTrim(car,liveVinyl));")
    edit('   fine.use(pass);pass.setIndexBuffer(fineIndex', '''   if(cam.roulette){
    for(let i=0;i<2;i++){
     const fx=i?fire:vinyl;
     if(liveVinyl&&!rearPass&&!rigCam.inCar){vehicle.peel(pass,fx,null,i);drawCount++}
     for(const a of peers)if(a.peel&&(rearPass?a.mirror:a.main)){
      vehicle.peel(pass,fx,a,i);drawCount++
     }
    }
   }
   fine.use(pass);pass.setIndexBuffer(fineIndex''')
    return s
