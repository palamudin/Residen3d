// Run from this folder with Node 20+ after building the standalone file.
// Heating, formation, and canvas presentation are excluded from kernel timings.
const fs=require('node:fs'),assert=require('node:assert/strict');
const source=fs.readFileSync('index.html','utf8');
const engine=source.split('<script id="engine">')[1].split('</script>')[0];
const binary=Buffer.from(source.split('id="wasm">')[1].split('</script>')[0],'base64');
const kernel=new Function('binary',engine+'\n'+fs.readFileSync('src/rig.js','utf8')+';return {core:createCore(binary),rigs,grow,baseBytes,filmBytes,recipes,film,fields,surface,cachedGraph}') (binary);
const {core,rigs,grow,baseBytes,filmBytes,recipes,film,fields,surface,cachedGraph}=kernel;
const {wasm,heap}=core,commands=cachedGraph();
const bytes=(ptr,n)=>new Uint8Array(heap,ptr,n);
const out=(w,h)=>bytes(core.out,w*h*4);
const cam={angle:.635,el:.657,flat:false,repeat:false,channel:0};
const view=[1024,730,527,512,300];
const times=(f,n=12)=>{
  const arr=[];
  for(let i=0;i<n+3;i++){
   const t=performance.now();f(i);
   const dt=performance.now()-t;if(i>=3)arr.push(dt)
  }
  return arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)].toFixed(2)
};
fs.mkdirSync('studio-check',{recursive:true});
for(const mat of [0,3]){
 const cfg={...recipes[mat],seed:218,mat,cut:0,binding:100,cooling:48};
 const v=grow(cfg),bases=fields(v,cfg,1024),faces=bases.map((s,j)=>surface(s,null,j));
 const filmState=film(cfg,v);
 if(mat===3)for(let i=0;i<20;i++)filmState.step(cfg.heat,cfg.slope,48);
 core.upload(faces,bases);core.pack(filmState);
 const active=mat===3;
 fs.writeFileSync('studio-check/data'+mat,bytes(core.body,baseBytes));
 fs.writeFileSync('studio-check/hot'+mat,bytes(core.waterAddr,filmBytes));
 console.log(cfg.name);
 const set=(rig,angle=.635)=>core.packetFor({...cam,angle},rig,...view,active);
 set(rigs[0]);assert.equal(commands(core),2);wasm.calculate(2);
 set(rigs[1]);assert.equal(commands(core),1);wasm.calculate(1);
 wasm.render(1024,730,1);const cached=out(1024,730).slice();
 wasm.calculate(2);wasm.render(1024,730,1);assert.deepEqual(out(1024,730),cached);
 set(rigs[1],.43);assert.equal(commands(core),0);
 console.log('Median full lighting rebuild, ms',times(i=>{set(rigs[i%4]);wasm.calculate(2)}));
 console.log('Median relight with cached transfer, ms',times(i=>{set(rigs[i%4]);wasm.calculate(1)}));
 console.log('Median 1024x730 1 spp orbit raster, ms',times(i=>{set(rigs[2],.4+i*.025);wasm.render(1024,730,1)},6));
 set(rigs[0]);wasm.calculate(2);wasm.render(1024,730,4);
 const copy=out(1024,730).slice();
 for(let y=0;y<730;y+=37){
   const end=Math.min(y+37,730);wasm.band(1024,y,end,4);
   assert.deepEqual(out(1024,end-y),copy.subarray(y*4096,end*4096));
 }
 console.log('Band and lighting reuse checks passed');
 if(process.argv.includes('--preview')){
    const w=1080,h=818;
    core.packetFor({...cam,el:.598},rigs[mat===3?3:0],w,h,650,w*.5,h*.5-650*Math.cos(.598)*.125,active);
    wasm.calculate(1);wasm.render(w,h,8);
    fs.writeFileSync('studio-check/preview'+mat+'.rgba',out(w,h))
 }
 if(active){
   for(let j=0;j<3;j++){filmState.step(cfg.heat,cfg.slope,48);core.pack(filmState);
     fs.writeFileSync('studio-check/film'+j,bytes(core.waterAddr,filmBytes))}
 }
}
