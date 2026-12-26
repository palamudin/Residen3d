'use strict'
// Test-only conservative tagged cohort in the exact worker's operators.
// No worker/test modifications ship into the production page. A transfer
// removes the same tagged gas from the donor it gives to the receiver.
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict')
const page=fs.readFileSync(process.argv[2]||'Camp-Mlaska-32.html','utf8')
const match=key=>page.match(new RegExp('^const '+key+'=(.*);$','m'))[1]
const body=key=>JSON.parse(match(key))
const packing=new Function(page.slice(page.indexOf('function shorePacking('),page.indexOf('// Keep the solver clock'))+';return shorePacking')()
let model
const ws={postMessage(x){model=x}}
new Function('self',body('worldJS'))(ws)
const words=Uint8Array.from(zlib.gunzipSync(Buffer.from(JSON.parse(match('assets')).bed,'base64')))
ws.onmessage({data:words.buffer})
const bed=packing(model.packing)
let source=body('workerJS')
const hook=(before,after)=>{
 assert.equal(source.split(before).length,2,before)
 source=source.replace(before,after)
}
hook(' let d=m*drained[idx]',' let d=m*drained[idx],ddonor=idx')
hook('     d=u*skin/DX','     d=u*skin/DX;ddonor=donor')
hook('   df[i]-=f;df[r]+=f;',`   if(cohort){
   const f0=f*share(0,idx,fine[idx]),c0=c*share(1,idx,coarse[idx]),w0=w*share(2,idx,wet[idx]),d0=d*share(3,ddonor,drained[ddonor])
   fluxes[0][i]-=f0;fluxes[0][r]+=f0;fluxes[1][i]-=c0;fluxes[1][r]+=c0;
   fluxes[2][i]-=w0;fluxes[2][r]+=w0;fluxes[3][i]-=d0;fluxes[3][r]+=d0;
   }
   df[i]-=f;df[r]+=f;`)
hook(' function integrate(i,old,dt){',` function integrate(i,old,dt){
   if(cohort)for(let k=0;k<4;k++)cohort[k][i]=h[i]>.0001?max(0,(cohort[k][i]*old+dt*fluxes[k][i])/h[i]):0`)
hook(' function reset(){df.fill(0);dc.fill(0);dw.fill(0);dd.fill(0)}',` function reset(){
   df.fill(0);dc.fill(0);dw.fill(0);dd.fill(0)
   if(cohort)for(const f of fluxes)f.fill(0)
 } `)
hook('     f+=(born-skim)*share+split+d*sub;',`     if(cohort){
       const z=cohort[1][i]*stress/(1+stress)
       const age=cohort[3][i]*sub, young=cohort[2][i]*sub
       cohort[0][i]+=z+age;cohort[1][i]+=young-z;cohort[2][i]-=young;cohort[3][i]-=age
     }
     f+=(born-skim)*share+split+d*sub;`)
hook('   fine[i]=f-upF;coarse[i]=c-upC',`   if(cohort){
     const fup=cohort[0][i]*rf/(1+rf),cup=cohort[1][i]*rc/(1+rc)
     const sum=cohort[2][i]+fup+cup,old=sum*drain/(1+drain)
     cohort[0][i]-=fup;cohort[1][i]-=cup
     cohort[2][i]=(sum-old)*wetLife
     cohort[3][i]=(cohort[3][i]+old)*dryLife/(1+1.8*pop*drive)
   }
   fine[i]=f-upF;coarse[i]=c-upC`)
hook('tail=0,claim=false){','tail=0,claim=false,oldShare=0){')
hook('     wet[i]+=.54*amount;coarse[i]+=.28*amount;fine[i]+=.18*amount',`     if(cohort&&oldShare){
       cohort[2][i]+=.54*amount*oldShare;cohort[1][i]+=.28*amount*oldShare;cohort[0][i]+=.18*amount*oldShare
     }
     wet[i]+=.54*amount;coarse[i]+=.28*amount;fine[i]+=.18*amount`)
hook('       gas-=shed(a,b,origin[id],radius,spill,drive,tail,born>0)\n       roller[id]=max(0,gas)/(1+DT*(live?.85:8))',`       const tagShare=cohort&&gas>0?oldRoll[id]/gas:0
       const spent=shed(a,b,origin[id],radius,spill,drive,tail,born>0,tagShare)
       gas-=spent
       const loss=1+DT*(live?.85:8)
       roller[id]=max(0,gas)/loss
       if(cohort)oldRoll[id]=max(0,oldRoll[id]-spent*tagShare)/loss`)
hook(' const state=[fine,coarse,wet,drained,source',` let cohort=null, oldRoll=null,fluxes=null
 const share=(k,i,total)=>total>1e-10?min(1,cohort[k][i]/total):0
 function mark(){
   cohort=[fine,coarse,wet,drained].map(a=>Float64Array.from(a))
   oldRoll=Float64Array.from(roller);fluxes=cohort.map(x=>new Float64Array(x.length))
 }
 function traceDry(i){if(cohort)for(const a of cohort)a[i]=0}
 function tracePores(i,ratio){
   if(cohort){cohort[2][i]*=1+.75*ratio;cohort[3][i]*=1+.94*ratio}
 }
 function traceRead(){
   let tagged=0,total=0,taggedSurface=0,totalSurface=0,wetCells=0,filmCells=0,taggedDominant=0,mismatch=0
   const stocks=[fine,coarse,wet,drained]
   for(let j=0;j<NZ;j++)for(let k=0;k<NX;k++){
     const i=j*stride+k+1,depth=h[i],z=GATE+k*DX
     let a=0,b=0
     for(let p=0;p<4;p++){
       const val=cohort[p][i],all=stocks[p][i]
       mismatch=max(mismatch,val-all)
       tagged+=depth*val;total+=depth*all
       if(p>=2){a+=val;b+=all}
     }
     if(z> -1.6&&z<2.3&&depth>.003){
       wetCells++;taggedSurface+=depth*a;totalSurface+=depth*b
       if(depth*b>.00035){filmCells++;if(a>.5*b)taggedDominant++}
     }
   }
   for(let i=0;i<roller.length;i++){tagged+=oldRoll[i]/DX;total+=roller[i]/DX}
   const area=1000*DX*DZ
   return {old:tagged*area,total:total*area,oldSurface:taggedSurface*area,surface:totalSurface*area,wetCells,filmCells,taggedDominant,mismatch}
 }
 const state=[fine,coarse,wet,drained,source`)
hook('breakWave,setShingle,shingleBirth,births','breakWave,setShingle,shingleBirth,births,mark,traceDry,tracePores,traceRead')
hook('if(depth<=.0001&&foam)foam.fine[i]=foam.coarse[i]=foam.wet[i]=foam.drained[i]=0','if(depth<=.0001&&foam){foam.fine[i]=foam.coarse[i]=foam.wet[i]=foam.drained[i]=0;foam.traceDry(i)}')
hook('           const ratio=loss/depth','           const ratio=loss/depth;foam.tracePores(i,ratio)')
const instance=()=>new Function(source+';return {w,roll,cycle,DT} '+ '')()
const carry=(a,n)=>{for(let tick=a.w.tick+1;tick<=n;tick++){a.cycle.step(a.DT);a.w.step();if(!(tick&1))a.roll.step();a.w.foam.breakWave(tick,a.roll)}}
const high=instance(),off=instance()
function prepare(a){
 a.w.opt.first=a.w.opt.power=1.42;a.w.opt.level=.00;a.w.foam.setShingle(bed)
 // Eight wave arrivals before marking. The tide clock stays deterministic.
 carry(a,4000);a.w.foam.mark()
}
prepare(high);prepare(off)
const marked=high.w.foam.traceRead()
assert(marked.total>10&&Math.abs(marked.old-marked.total)<.001)
assert.deepEqual(marked,off.w.foam.traceRead())
off.w.opt.entrainment=0
const rows=[]
for(let t=21;t<=48;t++){
 carry(high,200*t);carry(off,200*t)
 const a=high.w.foam.traceRead(),b=off.w.foam.traceRead()
 assert(a.mismatch<.003&&b.mismatch<.003,JSON.stringify({t,a,b}))
 assert(Math.abs(a.old-b.old)<.25*marked.old) // different roller saturation can alter existing-film exchange
 assert.deepEqual(high.w.pack(),off.w.pack())
 rows.push({t,on:a,off:b,source:high.w.foam.births()})
}
const last=rows.at(-1),mean=(rows,fn)=>rows.reduce((s,r)=>s+fn(r),0)/rows.length

const stable=rows.filter(r=>r.t>=30)
const coverage=mean(stable,r=>r.on.filmCells/Math.max(1,r.on.wetCells))
const sourceOffCoverage=mean(stable,r=>r.off.filmCells/Math.max(1,r.off.wetCells))
console.log(JSON.stringify({marked,initialSource:rows[0].source,coverage,sourceOffCoverage,rows,last},null,2))
assert(last.on.old/last.on.total<.12, 'old foam must turn over without losing the whole white region')
assert(last.off.total/marked.total<.15,'retained stock must decay when the source stops')
assert(coverage>.12&&coverage<.97&&coverage>sourceOffCoverage+.08)
