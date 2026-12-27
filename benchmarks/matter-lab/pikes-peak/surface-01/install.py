import sys,json
from pathlib import Path
p=Path(sys.argv[1])
src=p.read_text()
def once(text,a,b):
 assert text.count(a)==1,(a[:90],text.count(a))
 return text.replace(a,b,1)
def js(a,b):
 global src
 src=once(src,a,b)
line=next(l for l in src.splitlines() if l.startswith('const shader='))
wg=json.loads(line[len('const shader='):].removesuffix(';'))
def gpu(a,b):
 global wg
 wg=once(wg,a,b)
js('function pool37(s,x)', '''// Opt-in review build. Legacy comparison: append ?surface=stock.
const surfaceParams01=new URLSearchParams(location.search);
const sharedMud01=surfaceParams01.get('surface')!=='stock';
let sharedContact01=sharedMud01;
function mudNumbers01(s,x,pressure,cut,pool=pool37(s,x),clod=valnoise(8*x,5*s)-.5){
 const edge=1-smooth(5.45,5.95,Math.abs(x)),pack=lim(pressure),loose=Math.max(0,-pressure);
 const bed=.016+.014*(.5-pool)+.010*clod-.043*pack+(.099+.036*clod)*loose-cut;
 const water=.004+.008*pool;
 return {solid:bed*edge,level:Math.max(bed,water)*edge,water:Math.max(0,water-bed)*edge,pack,loose,edge};
}
function pool37(s,x)''')
js('  if(mode===4&&!g)return sealedContact(p,s,x,v,pressure);','''  if(mode===4&&!g)return sealedContact(p,s,x,v,pressure);
  if(sharedContact01&&mode===4&&g){
   const m=mudNumbers01(s,x,pressure,p.dirtBed);
   const wet=smooth(.0005,.012,m.water),deep=smooth(.005,.031,m.water);
   const speed=smooth(5,42,Math.abs(v)),rim=lim(m.loose*2.5);
   p.height=p.profile+m.solid; // water is not a supporting surface
   p.liftWX=m.solid+p.dirtBed;p.layer=m.water;p.sweep=m.pack;p.heap=(.099*m.loose)*m.edge;
   p.cut+=.043*m.pack*m.edge;
   p.grip*=1-m.edge*(.11+.18*wet+.17*deep*speed+.09*rim-.14*m.pack*(1-wet));
   p.extraDrag=m.edge*(.17+.54*wet+.47*deep*speed+.35*rim);
   p.rough=lim(p.rough*(1-.32*m.pack*m.edge)+.17*rim*m.edge);
   p.fines=lim(p.fines*(1-.35*m.pack*m.edge)+.24*rim*m.edge);
   return
  }''')
js(' return {cut,dirtBed:d,height:bed-d+profileAt(s,x,gravel),grit,fines,grip:', ' const profile=profileAt(s,x,gravel);\n return {cut,dirtBed:d,profile,height:bed-d+profile,grit,fines,grip:')
js('  if(mode===4&&!(key&1))return sealedLift(x,clear,sealedDepth(s,x));','''  if(mode===4&&!(key&1))return sealedLift(x,clear,sealedDepth(s,x));
  if(sharedMud01&&mode===4&&(key&1))return mudNumbers01(s,x,coating.sample(s,x,true,false,key),signedRut(s,x)).water;''')
js(" const params=new URLSearchParams(location.search),pace=drivePacing();",''' const params=new URLSearchParams(location.search),pace=drivePacing();
 // Bare standalone review opens directly on the wet gravel route.
 let surfaceBenchBusy01=false;''')
js('const rrLaunch=rrRoute(params,location.hash,rrLanding);','''if((rrLanding==='home'||params.has('surfaceBench')||params.has('surfaceProbe'))&&!location.hash&&
 [...params.keys()].every(k=>['surface','surfaceProbe','surfaceBench','lite','gpu','workers'].includes(k)))
 for(const [key,v] of Object.entries({free:'',gravel:'',weather:'Mud',s:'400',light:'1',preset:'Apex'}))params.set(key,v);
const rrLaunch=rrRoute(params,location.hash,rrLanding);''')
js("   if(photo?.active){requestAnimationFrame(frame);return}","   if(photo?.active||surfaceBenchBusy01){requestAnimationFrame(frame);return}")
# Browser-side diagnostic reads actual live game state, not a second solver.
js('  ready=true;$(\'hud\').hidden=false;', '''  ready=true;$('hud').hidden=false;
  if(params.has('surfaceProbe')||params.has('surfaceBench')){
   memory.beginComparison();
   if(coating.mode===4&&gravel)car.settle(true);
   started=false; // fixed-step tape only, while the normal renderer still updates
   globalThis.peakSurface01={
    get renderer(){return hasGPU?'WebGPU':'Lite'},
    get state(){return {s:car.s,x:car.x,speed:car.speed,lap:coating.mode,gravel,dt,shared:sharedMud01}},
    compare(s,x,speed){
     const raw=roadSurface(s,x,true),pressure=coating.sample(s,x,true,false,9),field=mudNumbers01(s,x,pressure,raw.dirtBed);
     coating.contact(raw,s,x,true,speed,9);
     return {s,x,pressure,...field,contactBed:raw.height-raw.profile,contactFilm:raw.layer,grip:raw.grip,drag:raw.extraDrag}
    },
    async renderBench(){
     if(surfaceBenchBusy01)throw Error('Surface capture already running');
     if(coating.mode!==4||!gravel||rr.active||race.active)throw Error('Start on local Mud + Gravel');
     surfaceBenchBusy01=true;
     try{
      const prior=sharedContact01;
      // Replay the stock contact law in both modes and leave the exact same pressure
      // history and model pose. Only the shader implementation differs during capture.
      sharedContact01=false;
      let tape;
      try{
       coating.clear(true);car.reset(400,1);car.settle(true);
       tape=this.tape(480);
      }finally{sharedContact01=prior}
      const startedWithGPU=hasGPU,rows=[],w=screen.width,h=screen.height;
      const fingerprint=[];for(let j=0;j<144;j++)fingerprint.push(Math.round(coating.sample(400+Math.floor(j/12),-1.65+(j%12)*.3,true)*4096));
      const begin=performance.now();
      if(hasGPU)await device.queue.onSubmittedWorkDone();
      await new Promise(requestAnimationFrame);
      for(let i=0;i<42;i++){
       await new Promise(requestAnimationFrame);
       if(hasGPU!==startedWithGPU||document.hidden)throw Error('Renderer changed or tab hidden');
       const camera=i>=21?'low':'chase';
       const lens={...cam,mode:0,raise:i>=21?-.26:0,orbit:i>=21?.17:0,zoom:1,air:0};
       const row={camera,i},before=performance.now();
       const stats=renderer.render(context?.getCurrentTexture().createView(),w,h,car,lens,true,0,0,row);
       row.cpuMs=performance.now()-before;
       if(hasGPU)await device.queue.onSubmittedWorkDone();
       row.wallMs=performance.now()-before;
       row.pressureWrites=stats?.pressureWrites??null;row.roadDraws=stats?.roadDraws23??null;row.mineralTiles=stats?.bedTiles??null;row.mineralUploadBytes=stats?.bedBytes??null;
       if(i%21>=5)rows.push(row);
      }
      const percentile=(key,p)=>{const xs=rows.map(key).filter(Number.isFinite).sort((a,b)=>a-b);return xs.length?xs[Math.ceil(xs.length*p)-1]:null};
      const summary={cpuP50:percentile(r=>r.cpuMs,.5),cpuP95:percentile(r=>r.cpuMs,.95),
       gpuP50:percentile(r=>r.gpu?.span,.5),gpuP95:percentile(r=>r.gpu?.span,.95),samples:rows.length,
       gpuSamples:rows.filter(r=>r.query==='ok').length};
      return {revision:'Surface 01',mode:sharedMud01?'shared':'stock',renderer:startedWithGPU?'WebGPU':'Lite',
       adapter:device?.adapterInfo?.description||null,w,h,preset:cam.preset,scale:cam.scale,
       station:car.s,across:car.x,pressureFingerprint:fingerprint,tape,summary,totalMs:performance.now()-begin,rows};
     }finally{surfaceBenchBusy01=false;redraw=true}
    },
    timing(n=100000){
     let checksum=0;const t=performance.now(),a=car.s;
     for(let j=0;j<n;j++){
      const s=a+((j*61)%900)*.013,x=((j*3)%160-80)*.029,p=roadSurface(s,x,true);
      coating.contact(p,s,x,true,17,9);checksum+=p.height+p.grip+p.extraDrag;
     }
     return {ms:performance.now()-t,n,checksum}
    },
    tape(n=360){
     if(coating.mode!==4||!gravel||n<1||n>1000)throw Error('Tape requires Mud + Gravel, 1–1000 ticks');
     let a=0,b=0,peak=0;const t=performance.now();
     for(let i=0;i<n;i++){
      car.step(dt,{throttle:.55,brake:0,auto:true},road,true);coating.tick(dt);coating.mark(car,true);
      for(const w of car.wheels){a+=w.layer||0;b+=w.grip||0;peak=Math.max(peak,w.layer||0)}
     }
     redraw=true;return {ms:performance.now()-t,meanDepthMM:1000*a/(4*n),peakDepthMM:1000*peak,meanGrip:b/(4*n),s:car.s,v:car.speed}
    }
   };
   if(params.has('surfaceBench')){
    const panel=document.createElement('button');
    panel.style.cssText='position:fixed;z-index:1001;top:12px;right:12px;padding:10px 14px;color:#fff;background:#202723;border:1px solid #b8c9af;cursor:pointer';
    panel.textContent='Run surface benchmark · '+(sharedMud01?'shared':'stock');
    panel.onclick=async()=>{
     panel.disabled=true;panel.textContent='Capturing matched frames…';
     try{
      const report=await peakSurface01.renderBench();
      panel.textContent='Download ready · reload to repeat';
      const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
      a.href=url;a.download='pikes-surface-01-'+report.mode+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
     }catch(e){panel.textContent=e.message;console.error(e)}
    };
    document.body.append(panel)
   }
  }''')
# Reuse the original Matter Lab 2.5 mm mineral columns and guarded depth in exposed mud.
# A pressure slice serves the same numeric field as wheel contact; no second terrain state.
js('const m=key22==null?coating.mode:key22>>1,kind=m===3||m===5?3:m===6?2:!m&&gravel?1:0;',
'''const m=key22==null?coating.mode:key22>>1,mud01=sharedMud01&&m===4&&gravel;
const kind=m===3||m===5?3:m===6?2:(!m&&gravel||mud01)?1:0;''')
js('const stamp=bedMemory.stamp(j0,j0+H-1,gravel,m);',
'''let stamp=bedMemory.stamp(j0,j0+H-1,gravel,m);
if(mud01){
 let rev=0;
 for(let j=j0>>5;j<=(j0+H-1)>>5;j++)rev=Math.max(rev,coating.page(9,j*4)?.rev??0);
 stamp=16*rev+9;
}''')
js('bedMemory.fill(bytes,i0,j0,W,H,gravel,m);',
'''if(mud01){
 let k=0;
 for(let j=j0;j<j0+H;j++){
  const src=coating.page(9,j>>3)?.bytes;
  const row=(j&31)*256;
  for(let i=i0;i<i0+W;i++){
   const x=(i+256)*.5,t=x%1,v=x>=0&&x<255&&src?lerp(src[row+Math.floor(x)],src[row+Math.ceil(x)],t)-128:0;
   bytes[k++]=Math.max(0,v)*255/127;bytes[k++]=Math.max(0,v)*162/127;bytes[k++]=128;bytes[k++]=Math.max(0,-v)*225/127;
  }
 }
}else bedMemory.fill(bytes,i0,j0,W,H,gravel,m);''')
# Use the packed original pressure texture, without a new pass or lookup atlas.
gpu('var<private> clayBase37:f32;', '''const sharedMud01:bool=__SHARED_MUD_01__;
var<private> clayBase37:f32;
fn mudNumbers01(clod:f32,pool:f32,pressure:f32,cut:f32)->vec2f{
 let bed=.016+.014*(.5-pool)+.010*clod-.043*sat(pressure)+(.099+.036*clod)*max(0.,-pressure)-cut;
 return vec2f(bed,.004+.008*pool);
}''')
gpu('let bank=max(0.,-cut);\nlet h=clayBase37+', '''let bank=max(0.,-cut);
if(sharedMud01){
 let bed=mudNumbers01(c.x,pool,cut,tread(q.x,q.y+roadOrigin()));
 return vec4f(bed,c.yz*(.010+.036*bank));
}
let h=clayBase37+''')
gpu('if(!sealedMud){\nsilt.y*=.51;', '''if(!sealedMud){
silt.y*=.51;''') # reserved seam: keep legacy untouched
gpu('base=mix(base,sample.rgb*(1.+.31*columnStamp.z),strength);',
'''let colours=sample.rgb*(1.+.31*columnStamp.z);
let mineral01=select(colours,colours*vec3f(.83,.77,.69),sharedMud01&&zone.g>.5&&zone.wx.x==4.);
base=mix(base,mineral01,strength);''')
gpu('let run=select(clayBed37.y-clayBed37.x-residueFX-.002*torn37.x,trough+spill-residueFX,sealedMud);','''var run=select(clayBed37.y-clayBed37.x-residueFX-.002*torn37.x,trough+spill-residueFX,sealedMud);
if(sharedMud01&&!sealedMud){
 run=clayBed37.y-clayBed37.x;
 bed39.w*=1.-smoothstep(0.,.0014,run);
 let film=smoothstep(.0,.006,run);
 silt.y=film;
 silt.z=mix(.38,1.,film);
}''')
gpu('if(mud&&!sealedMud){\nlet bank37=clayBase37+', '''if(mud&&!sealedMud&&sharedMud01){
 let wall=clay37(vec2f(t.x,t.y-roadOrigin()),sealedPool(t.x,t.y),hit37/max(.001,edgeWeight(t.x)));
 step=wall.x-max(clayBed37.x,clayBed37.y)-run*rise;
}
if(mud&&!sealedMud&&!sharedMud01){
let bank37=clayBase37+''')
# Use bilinear pressure for the shared wet/dry boundary. Rut normals still use the filtered surface.
gpu('clayBed37=clay37(v.a.xy,pool37,stroke/max(.001,coat));','''var physicalPressure=stroke/max(.001,coat);
if(sharedMud01){physicalPressure=skinSample(acrossRoad,station)/max(.001,edgeWeight(acrossRoad));}
clayBed37=clay37(v.a.xy,pool37,physicalPressure);''')
js("code:shader.replace('// LOOKUP',roadLookupWGSL)","code:shader.replace('// LOOKUP',roadLookupWGSL).replace('__SHARED_MUD_01__',String(sharedMud01))")
js('6.25,a[3]*p+b[3]*q,a[4]*p+b[4]*q,.16,lerp(a[6],b[6],t),lerp(a[7],b[7],t),lerp(a[8],b[8],t)]','6.25,a[3]*p+b[3]*q,a[4]*p+b[4]*q,.16,lerp(a[6],b[6],t),lerp(a[7],b[7],t),lerp(a[8],b[8],t),(a[9]||0)*p+(b[9]||0)*q]')
# Lite stores wet depth as an interpolated vertex attribute instead of running the material solver for every pixel.
js('const deep=coating.mode===5,snowStill=coating.mode===3||deep,pavedMud=coating.mode===4&&!gravel;', 'const deep=coating.mode===5,snowStill=coating.mode===3||deep,pavedMud=coating.mode===4&&!gravel,shared=sharedMud01&&coating.mode===4&&gravel;')
js('       if(pavedMud){\n        const h=sealedLift', '''       if(shared){
        const mm=(a[9]*t+b[9]*u+c[9]*v)*d;
        const cover=smooth(.00005,.0016,mm),depth=smooth(0,.021,mm);
        const reflected=warm?76:53,glance=lim(.65-.55*iz);
        red=lerp(red*(.79-.09*pack),88+reflected*glance-19*depth,cover);
        green=lerp(green*(.78-.08*pack),63+(warm?43:57)*glance-11*depth,cover);
        blue=lerp(blue*(.77-.08*pack),47+(warm?24:72)*glance-6*depth,cover);
        shade=lerp(shade,.93,cover*.86);
       }else if(pavedMud){
        const h=sealedLift''')
js('    row.push(project(at(r,x,-.012*Math.abs(x)-depth+powder+profileAt(k,x,gravel)),x,k));xs.push(x)', '''    const m=shared&&Math.abs(x)<5.95?mudNumbers01(k,x,coating.sample(k,x,true),signedRut(k,x)):null;
    const v=project(at(r,x,-.012*Math.abs(x)+(m?m.level:-depth+powder)+profileAt(k,x,gravel)),x,k);
    v[9]=(m?m.water:0)*v[2];row.push(v);xs.push(x)''')
js('   if(refine&&pavedMud){\n    for(let c=-35;c<=35;c++)vertex(c*.15)', '''   if(refine&&shared){
    const j=Math.floor(k*12),a=coating.page(9,j>>3)?.bytes,b=coating.page(9,(j+1)>>3)?.bytes;
    const aa=(j&31)*256,bb=((j+1)&31)*256;
    for(let c=-106;c<=106;c++){
     const i=c+128;
     if(c%8===0||(a&&(a[aa+i-1]!==128||a[aa+i]!==128||a[aa+i+1]!==128))||
                 (b&&(b[bb+i-1]!==128||b[bb+i]!==128||b[bb+i+1]!==128)))vertex(c*.05)
    }
   }else if(shared){
    for(let c=-13;c<=13;c++)vertex(c*.4)
   }else if(refine&&pavedMud){
    for(let c=-35;c<=35;c++)vertex(c*.15)''')
# Shared MVP keeps the existing R37 authored tree, car, grade and reflected-sky assets.
src=once(src,line,'const shader='+json.dumps(wg,separators=(',',':'))+';')
Path(sys.argv[2]).write_text(src)
