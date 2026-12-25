'use strict';
const fs=require('node:fs');
const html=fs.readFileSync(process.argv[2],'utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const tiles=html.slice(html.indexOf('async function makeRoadTile'),html.indexOf('// Compact distribution only.'));
const {coating,road,Car,makeRoadTile,rdata,imprint,clearRuts,rp}=new Function('globalThis',sim+tiles+';return {coating,road,Car:globalThis.Car,makeRoadTile,rdata,imprint,clearRuts,rp:typeof roadProfiles==="function"?roadProfiles():new Float32Array(20200*3)}')({});
const spine=new Float32Array(20200*12);
const norm=v=>v.map(x=>x/Math.hypot(...v));
for(let k=0;k<20200;k++){
 const r=road(k-24),[x,y,z]=r.right,[a,b,c]=r.d;
 spine.set([...r.p,rp[3*k],...r.right,rp[3*k+1],...norm([y*c-z*b,z*a-x*c,x*b-y*a]),rp[3*k+2]],k*12)
}
fs.writeFileSync('spine.bin',spine);
const sites={cracks:19670,milling:19536,reclaimed:8335};
const cases={cracks:[0,false],milling:[0,false],reclaimed:[0,true],rain:[1,false],slush:[2,false],ice:[6,false],mud:[4,false],snow:[3,false],deep:[5,false],dirt:[4,true],brake:[0,false],slide:[0,false],turn:[0,false],clear:[0,false],gravel:[0,true]};
global.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2};
const texture={createView(){}},device={createTexture(){return texture}};
for(const [name,[mode,gravel]] of Object.entries(cases)){
 if(process.env.CASES&&!process.env.CASES.split(',').includes(name))continue;
 const at=sites[name]||+(process.env.AT||1568),endAt=at+(+(process.env.AHEAD||4));
 const skin=Buffer.alloc(256*4096,128);const bind=coating.makeGPU(device,{writeTexture({origin:[x,y]},arr){skin.set(arr,y*256+x)}});
 coating.set(mode);coating.clear(gravel);
 const car=new Car();car.reset(at-14);car.speed=mode?17:29;car.gear=3;car.settle(gravel);
 if(gravel)clearRuts();
 for(let i=0;!sites[name]&&i<260&&car.s<endAt;i++){
  const drive={steer:.008,throttle:.28,auto:true};
  if(!mode&&car.s>at-9){
   if(name==='brake'||name==='gravel'){drive.throttle=0;drive.brake=1}
   if(name==='slide'){drive.steer=.37;drive.handbrake=true}
   if(name==='turn'){drive.steer=.88;drive.throttle=.79}
  }
  car.step(1/120,drive,road,gravel);coating.mark(car,gravel);
  if(gravel&&!mode)imprint(car,1/120);
 } 
 if(name==='gravel'){
  const l=Math.floor((at*12+48)/4096);
  for(let k=Math.max(0,l-1);k<=Math.min(63,l+1);k++){
   fs.writeFileSync('tracks-'+k+'.bin',rdata.subarray(k*4096*512,(k*4096+4097)*512));
  }
 }
 const frame=new Float32Array(408);bind.update(frame,gravel,at);

 const values=Array.from({length:100},(_,i)=>coating.sample(at,(i-50)*.025,gravel,true));
 console.log(name,car.s.toFixed(2),car.x.toFixed(2),car.grounded,car.wrecked,Math.max(...values),Math.min(...values));
 fs.writeFileSync('surfprobe-'+name+'.bin',skin);
 fs.writeFileSync('surfprobe-'+name+'.json',JSON.stringify({wx:Array.from(frame.subarray(176,180)),gravel:+gravel,at}));
}

;(async()=>fs.writeFileSync('road.bin',Buffer.concat([await makeRoadTile(false),await makeRoadTile(true)])))()
