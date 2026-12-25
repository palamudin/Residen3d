// One independent instance per room. This code runs only on the authority.
function peakRoom(send){
 const members=new Map(),dt=1/120,tiles=peakTiles();
 clearRuts();buildGrit();road.bindTrees(forestOnly());prepareGranite()
 const tell=(k,o)=>send(k,JSON.stringify(o)),all=o=>tell('*',o);
 const listen=Object.assign(s=>road(s),road,{stepObstacles:null});
 const world=[], changes=[];
 let tick=0,serial=0,owner,base=false,go=0,finish=0,dir=1,start=0,order=0;
 const clamp=(x,l,h,d=0)=>Number.isFinite(x)?lim(x,l,h):d;
 const roster=()=>all({t:'roster',owner,drivers:[...members.values()].map(p=>[p.id,p.name,p.gen])});
 function roomSurface(mode,g){
  const m=lim(mode|0,0,6);base=!!g;coating.set(m);
  for(const p of members.values())p.c.settle(base)
 }
 // Only the latest surface pair for the coming tick matters. Do not
 // share the recover/start cooldown with a different control axis.
 let pendingSurface=-1;
 function flushSurface(){
  if(pendingSurface<0)return;
  const next=pendingSurface;pendingSurface=-1;
  if((next>>1)!==coating.mode||!!(next&1)!==base)roomSurface(next>>1,!!(next&1))
 }
 function assign(p,s,d,x=0){
  const c=p.c;
  p.gen=++serial;p.ack=0;p.next=0;p.max=0;p.last=null;p.q.clear();p.dents=[];
  p.result=p.event=p.gap=0;p.running=false;p.pad=0;p.hold=0;p.padAt=-300;
  c.reset(lim(s,0,END),d);c.x=x;c.netId=p.id;c.settle(base);c.prevS=c.s;c.prevX=c.x;c.prevYaw=c.yaw;c.rigid=new Car.Body(c)
 }
 function align(p,station,d){
  const others=[...members.values()].filter(o=>o!==p);
  for(let i=0;i<48;i++){
   const s=lim(station-d*7*Math.floor(i/2),2.5,END-2.5);
   const x=(i%2?1:-1)*1.52;
   if(!others.some(o=>Math.abs(o.c.s-s)<5.8&&Math.abs(o.c.x-x)<2.28))return assign(p,s,d,x);
   if(i%2&&(s===2.5||s>=END-2.5))station+=d*14
  }
  assign(p,lim(station+60*d,3,END-3),d,0)
 }
 function fill(a){
  if(!Array.isArray(a)||a.length!==5||!a.every(Number.isFinite))return null;
  const f=a[3]|0;
  return {steer:lim(a[0],-1,1),throttle:lim(a[1]),brake:lim(a[2]),handbrake:!!(f&1),clutch:!!(f&2),auto:!!(f&4),analog:!!(f&8),shift:Math.sign(a[4])}
 }
 function take(p){
  if(!p.next||tick<p.next)return null;
  // An early packet after starvation lets the receiver widen playout by
  // one pair. No input is replayed, including shift or handbrake edges.
  // Count these holds as forecasts rather than hiding them in the stats.
  if(p.hold>0){
   p.hold--;return predict(p)
  }
  if(p.ack>=p.max+8){p.next=0;return null}
  const t=++p.ack,got=p.q.get(t);p.q.delete(t);
  if(got){
   p.last=got.value;p.gap=0;if(got.spare)p.recovered++;
   return p.last
  }
  return predict(p)
 }
 function predict(p){
  const age=++p.gap,f=lim((8-age)/6),a=p.last;
  p.guessed++;
  if(!a||age>=8)return {auto:false,brake:age>36?1:0};
  return {steer:a.steer*f,throttle:a.throttle*f,brake:a.brake*f,analog:a.analog,auto:a.auto}
 }
 function commands(p,m){
  if(m.g!==p.gen||p.pause||!Number.isInteger(m.n)||m.n<=0||m.n>15000000||!Array.isArray(m.v)||!m.v.length||m.v.length>4)return;
  const n=m.n;
  if(n<=p.ack){p.late++;return}
  if(n<=p.max||p.next&&n>p.max+512)return;
  const values=m.v.map(fill);if(values.includes(null))return;
  if(!p.next||n>p.ack+24){
   // Re-anchor after suspension or a stopped input clock. Never consume a
   // sequence twice. Long silence has its own neutral braking clock.
   const first=Math.max(n-values.length,p.max);
   p.ack=Math.max(p.ack,first);p.next=tick+3+p.pad;p.q.clear();p.gap=0;p.hold=0;
   
  }
  if(p.gap&&p.pad<6&&tick-p.padAt>120&&n-p.ack<=3&&p.last){
   p.pad+=2;p.hold=2;p.padAt=tick
  }
  p.max=n;
  for(let j=0;j<values.length;j++){
   const i=n-values.length+1+j;
   if(i>p.ack&&!p.q.has(i))p.q.set(i,{value:values[j],spare:i<=n-2})
  }
  if(Array.isArray(m.a)){
   const [a,b,c,d]=m.a;
   p.c.assist=clamp(a,0,1,.85);p.c.flair=clamp(b,.45,1.55,1);
   p.c.targetSlip=clamp(c,.7,1.2,.95);p.c.coast=clamp(d,0,1.5,1)
  }
 }
 function drop(key){
  const p=members.get(key);if(!p)return;
  members.delete(key);
  if(owner===p.id){pendingSurface=-1;owner=members.values().next().value?.id}
  roster()
 }
 function accept(key,m){
  if(!m||typeof m!=='object')return;
  let p=members.get(key);
  if(m.t==='join'&&!p){
   const reject=why=>tell(key,{t:'error',why});
   if(m.v!==8)return reject('Open the same build as the host.');
   if(members.size>=8)return reject('Eight drivers already on the mountain.');
   if(go)return reject('Stage in progress. The host can reopen free drive.');
   if(!members.size){
    roomSurface(m.mode,m.base);dir=m.dir===-1?-1:1;
    start=clamp(m.s,0,END,dir===1?688:END);
    if(start<3&&dir<0)start=END-3;
    if(start>END-3&&dir>0)start=3;
   }
   let id=1;while([...members.values()].some(o=>o.id===id))id++;
   const lead=[...members.values()].find(o=>o.id===owner);
   owner??=id;
   const name=String(m.name||'').replace(/[^a-zA-Z0-9_. \-]/g,'').trim().slice(0,16)||'Driver '+id;
   p={id,name,key,c:new Car(),q:new Map(),known:new Map(),guessed:0,late:0,recovered:0,dropped:0,pause:false,seen:tick,action:-500};
   peakWire.select(p.c,m.fit);
   align(p,lead?.c.s??start,lead?.c.direction??dir);
   members.set(key,p);
   const dent=p.c.dent;
   p.c.dent=function(pt,j,n){dent.call(this,pt,j,n);
    if(n&&j>25){p.event++;changes.push([id,p.gen,this.hitKind,Array.from(pt),j,Array.from(n)])}
   };
   tell(key,{t:'welcome',id,mode:coating.mode,base,gen:p.gen,owner});roster();
   for(const o of members.values())for(const msg of o.dents)tell(key,msg);
   for(let i=0;i<world.length;i+=60)tell(key,{t:'props',past:true,list:world.slice(i,i+60)});
   snapshot(key);return
  }
  if(!p)return;
  p.seen=tick;
  if(m.t==='i'){commands(p,m);return}
  if(m.t==='fit'){
   if(peakWire.select(p.c,m.fit))p.c.settle(base);
   return
  }
  if(m.t==='ping'){tell(key,{t:'pong',n:Number(m.n)||0,tick});return}
  if(m.t==='leave'){drop(key);return}
  if(m.t==='pause'){
   if(p.pause===!!m.on)return;
   p.pause=!!m.on;p.next=0;p.q.clear();p.gap=0;p.last=null;p.hold=0;p.ack=Math.max(p.ack,p.max);return
  }
  if(m.t==='surface'){
   if(p.id===owner&&!go)pendingSurface=2*lim(m.mode|0,0,6)+Number(!!m.base);
   return
  }
  if(tick-p.action<10)return;
  p.action=tick;
  if(m.t==='recover'&&!p.result&&(!go||tick>=go)){
   align(p,p.c.s,p.c.direction);roster();snapshot('*');return
  }
  if(p.id!==owner)return;
  if(m.t==='open'){
   go=finish=0;order=0;for(const o of members.values())if(o.result)align(o,o.c.s,o.c.direction);
   roster();snapshot('*')
  }
  if(m.t==='start'){
   flushSurface();
   dir=m.dir===-1?-1:1;
   const distance=[500,1000,5000].includes(m.meters)?m.meters:END-32;
   start=lim(clamp(m.s,0,END,start),dir===1?32:distance,dir===1?END-distance:END-32);
   finish=lim(start+dir*distance,0,END);go=tick+480;order=0;
   let n=0;for(const o of members.values()){
    const j=n++;assign(o,start-dir*Math.floor(j/2)*6.6,(dir),dir*(j%2?1.54:-1.54));
    o.pause=false
   }
   roster();snapshot('*')
  }
 }
 const original=road.yieldObstacle,props=[];
 listen.yieldObstacle=(o,...a)=>{
  if(!o.broken){
   const k=o.kind==='tree'?['t',o.index,o.x,o.z]:o.id?['p',o.id]:['r',o.s0,o.side];
   props.push([tick,k,...a]);
  }
  return original(o,...a)
 };
 function snapshot(key){
  send(key,peakWire.frame([...members.values()],tick,coating.mode,base,go,finish,dir,start))
 }
 function step(){
  tick++;
  if(!members.size)return;
  flushSurface();
  listen.looseOnRoad=road.looseOnRoad;
  const moving=[];
  const pending=[];
  for(const p of members.values()){
   if(tick-p.seen>1200){drop(p.key);continue}
   if(p.result)continue;
   const c=p.c,cmd=take(p);
   if(go&&tick<go)continue;
   if(cmd&&(cmd.throttle||cmd.brake||cmd.steer||cmd.shift))p.running=true;
   if(p.running||Math.abs(c.speed)>.02){
    c.step(dt,cmd||{auto:false,brake:1},listen,base);
    if(!go&&!c.off)turnAtRoadEnd(c,road,base);
   }
   moving.push(c)
  }
  if(!go||tick>=go)peakContacts(moving,tick,(a,b,v)=>{
   a.netHit=b.netHit=tick;
   const A=membersBy(a.netId),B=membersBy(b.netId);
   A.event++;B.event++;all({t:'hit',a:A.id,b:B.id,v,tick})
  });
  road.stepObstacles(dt);coating.tick(dt);
  for(const c of moving){
   if(!Number.isFinite(c.s+c.x+c.speed+c.yaw+(c.runout??0))){const p=membersBy(c.netId);align(p,start,dir);roster();continue}
   if(c.off)continue;
   coating.mark(c,base);
   if(base&&coating.mode<2&&!c.wrecked&&c.grounded&&Math.abs(c.roll+c.tumbleRoll)<.3&&Math.abs(c.pitch+c.tumblePitch)<.3)imprint(c,dt);
   if(go&&dir*(c.s-finish)>=0)pending.push(c);
  }
  for(const c of pending.sort((a,b)=>dir*(b.s-a.s))){
   const p=membersBy(c.netId);p.result=tick-go;
   c.speed=c.longSpeed=c.throttle=c.brake=0;
   if(c.rigid){c.rigid.v.fill(0);c.rigid.L.fill(0)}
   for(const w of c.wheels)w.spin=0;
   all({t:'finish',id:p.id,seconds:p.result/120,place:++order})
  }
  if(changes.length){
   for(const p of members.values()){
    const list=changes.filter(v=>v[0]===p.id&&v[1]===p.gen);
    if(!list.length)continue;
    const msg={t:'dent',tick,list};all(msg);
    p.dents.push(msg);if(p.dents.length>196)p.dents.shift()
   }
   changes.length=0
  }
  if(props.length){
   all({t:'props',list:props.slice()});world.push(...props);props.length=0;
   if(world.length>4096)world.splice(0,world.length-4096)
  }
  if(tick%4===0)snapshot('*');
  if(tick%6===0)for(const p of members.values()){
   for(const packet of tiles.collect(p.c.s,coating.mode,base,p.known,16384))send(p.key,packet)
  }
 }
 function membersBy(id){return [...members.values()].find(p=>p.id===id)}
 return {accept,drop,step,members,get tick(){return tick},snapshot}
}
// Advance from the monotonic clock so a busy frame never determines how many
// times a car is simulated. No rollback or input replay happens here.
function peakClock(sim){
 let last=performance.now(),pending=0;
 return setInterval(()=>{
  const now=performance.now();pending+=Math.min(120,(now-last)*.12);last=now;
  while(pending>=1){sim.step();pending--}
 },4)
}
