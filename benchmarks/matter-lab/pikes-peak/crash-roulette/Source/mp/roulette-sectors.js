// Flying start beyond the staggered grid. Each gate can only be stamped
// once per driver and heat. Escaping a ravine cannot rewind a sector clock.
function rrSectors(r){
 const lines=[700,1116,1534,r.finish];
 const out={reset,tick,show,read,write,rebuild,best:[],latest:null,battle:null,lines};
 let round,last,duels;
 function clear(){
  duels=[];last=-99;out.battle=null
 }
 function reset(){
  round=r.round;clear();out.best=[null,null,null];out.latest=null;
  for(const d of r.drivers){d.gates=[];d.splits=[]}
 }
 function tick(){
  let changed=false;
  for(const d of r.drivers){
   const k=d.gates.length,s=lines[k],z=d.c.s;
   if(k>=4||d.done&&r.time-d.result>.00834||d.c.off||d.until>r.time||z<s||d.before>=s||!(z>d.before))continue;
   const t=Math.fround(r.time-(z-s)/(z-d.before)/120);
   if(t>0&&(!k||t>d.gates[k-1])){d.gates.push(t);changed=true}
  }
  if(changed)rebuild()
 }
 // Rebuild from crossing order, so a spectator who arrives mid-heat
 // can recover the same record and margin without a replay.
 function rebuild(){
  out.latest=null;
  for(let k=1;k<=3;k++){
   let record=null;
   const rows=r.drivers.filter(d=>d.gates[k]).sort((a,b)=>a.gates[k]-b.gates[k]||a.id-b.id);
   for(const d of rows){
    const at=d.gates[k],time=d.splits[k-1]=Math.round((at-d.gates[k-1])*1000)/1000;
    if(record&&time>=record.time)continue;
    record={id:d.id,sector:k,time,at,gap:record?record.time-time:0,age:Math.max(0,r.time-at)}
   }
   out.best[k-1]=record;
   if(record&&record.at>=(out.latest?.at||0))out.latest=record
  }
 }
 function write(a,i){
  for(const d of r.drivers)for(let k=0;k<4;k++)a[i++]=d.gates[k]||0
 }
 function read(a,i){
  if(round!==r.round)reset();
  let changed=false;
  for(const d of r.drivers){
   const g=d.gates;let count=0;
   for(let k=0;k<4;k++){
    const t=a[i++];
    if(k!==count||!(t>(g[k-1]||0))||t>r.time+.002)continue;
    if(g[k]!==t){g[k]=t;changed=true}
    count++
   }
   if(g.length!==count){g.length=count;d.splits.length=Math.max(0,count-1);changed=true}
  }
  if(changed)rebuild()
 }
 function show(t){
  for(const b of out.best)if(b)b.age=Math.max(0,t-b.at);
  if(t<1.5){if(last!==-99)clear();return}
  if(t>=last-.15&&t-last<.049)return;
  if(t<last-.15||t-last>.4)clear();
  last=t;
  const cars=r.drivers;
  let pick=null,score=-1;
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
   const a=cars[i],b=cars[j],h=i*cars.length+j;
   const x=a.c.s-b.c.s,distance=Math.hypot(x,a.c.x-b.c.x);
   if(distance>15||a.done||b.done||a.until>t||b.until>t||
     a.c.off||b.c.off||a.c.crashing||b.c.crashing||a.c.wrecked||b.c.wrecked||Math.min(a.c.speed,b.c.speed)<4){
    duels[h]=null;continue
   }
   // Require a reversal of the lead beyond a metre either side of level.
   const q=duels[h]??={lead:0,at:-Infinity};
   if(Math.abs(x)>1){
    if(q.lead*x<0)q.at=t;
    q.lead=Math.sign(x)
   }
   const age=t-q.at,pass=age<2.2;
   const lead=(q.lead||x)>0?a:b,chase=lead===a?b:a;
   const merit=15-distance+(pass?8:0)+Math.min(5,Math.max(0,chase.c.speed-lead.c.speed))+(lead.rank===1?2:0);
   if(merit>score){
    pick={id:pass?lead.id:chase.id,other:pass?chase.id:lead.id,distance,pass,age};score=merit
   }
  }
  out.battle=pick
 }
 return out
}
