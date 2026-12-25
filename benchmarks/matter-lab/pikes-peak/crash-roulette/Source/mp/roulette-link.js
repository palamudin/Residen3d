// A room is its own race authority. All peers exchange join times so the
// oldest surviving peer can take over, including a broadcast-only peer.
function rrLink(r,room,watch,tiles){
 const grid=r.drivers,home=grid[0].c,peers=new Map(),born=Date.now();
 const events=['','hit','repair','road','car','finish','load'];
 const idle={throttle:0,steer:0,brake:.5,auto:true};
 let closed=false,note='',clock=0,serial=0,shift=0,sample,stamp,round=0;
 const link=peakLink('crash-roulette:'+room,{up,down,receive,status:s=>note=s,error:s=>note=s});
 const me={id:link.key,born,watch,seat:watch?0:1},hello=JSON.stringify(['rr',born,!!watch,Number(!!r.sectors)]);
 let owner=me;
 const host=()=>owner===me;
 function up(id){
  if(closed||peers.has(id))return;
  const p={id,seat:0,known:new Map(),cages:[],seq:0,last:-999,quota:1048576,at:clock};
  peers.set(id,p);p.sent=link.send(id,hello)
 }
 function down(id){if(peers.delete(id)&&!closed)elect()}
 function label(d,human){
  const bot=human?-1:d.id-1;
  if(d.bot!==bot){d.ai=null;d.use=d.recover=false}
  d.bot=bot;d.name=human?'Driver '+d.id:rrCast[bot].name;d.c.netId=d.id
 }
 function elect(){
  const list=[me,...peers.values()].filter(p=>p.born!==undefined)
    .sort((a,b)=>a.born-b.born||(a.id<b.id?-1:1));
  const changed=owner!==list[0];owner=list[0];
  if(changed){
   sample=null;shift=0;
   for(const p of peers.values()){p.known.clear();p.cages=[];p.input=null;p.last=-999}
   if(!host()){tiles.reset();r.local=null;return}
   // On migration the new driver's seat becomes seat one. Move the
   // complete driver, preserving the same Car object the renderer owns.
   if(!watch&&me.seat>1){
    const j=me.seat-1;[grid[0],grid[j]]=[grid[j],grid[0]];
    grid.forEach((d,i)=>{d.id=i+1;if(d.grudge===1)d.grudge=j+1;else if(d.grudge===j+1)d.grudge=1})
    r.sectors?.rebuild()
   }
  }
  if(!host())return;
  const used=new Set(watch?[]:[1]);me.seat=watch?0:1;
  for(const p of list.slice(1)){
   if(p.watch||!p.seat||used.has(p.seat))p.seat=0;else used.add(p.seat)
  }
  for(const p of list.slice(1))if(!p.watch&&!p.seat){
   const seat=grid.find(d=>!used.has(d.id));if(seat){p.seat=seat.id;p.cages=[];used.add(p.seat)}
  }
  r.local=watch?null:grid[0];
  for(const d of grid){
   d.remote=null;label(d,used.has(d.id))
  }
 }
 function controls(cmd){
  const d=r.local;if(!d)return;
  if(cmd.shift)shift=Math.sign(cmd.shift);
  if(clock%2&&!shift&&!d.use&&!d.recover)return;
  const f=+!!cmd.handbrake+2*!!cmd.clutch+4*!!cmd.auto+8*!!cmd.analog+16*!!d.use+32*!!d.recover;
  if(link.send(owner.id,JSON.stringify([++serial,cmd.steer||0,cmd.throttle||0,cmd.brake||0,f,shift]))){
   d.use=d.recover=false;shift=0
  }
 }
 function receive(id,a){
  const p=peers.get(id);if(!p||closed)return;
  const n=typeof a==='string'?a.length:a?.byteLength;
  p.quota=Math.min(1048576,p.quota+8192*(clock-p.at));p.at=clock;
  if(!n||n>p.quota)return;p.quota-=n;
  if(typeof a==='string'){
   if(a.length>160)return;
   let m;try{m=JSON.parse(a)}catch{return}
   if(!Array.isArray(m))return;
   if(m[0]==='rr'){
    if(p.born===undefined&&Number.isSafeInteger(m[1])&&m[1]>0&&typeof m[2]==='boolean'){
     p.born=m[1];p.watch=m[2];p.timed=m[3]===1&&!!r.sectors;elect()
    }
    return
   }
   if(!host()||!p.seat||m.length!==6||!m.every(Number.isFinite))return;
   const [seq,x,t,b,f,s]=m;
   if(!Number.isSafeInteger(seq)||seq<=p.seq||!Number.isInteger(f)||f<0||f>63)return;
   p.seq=seq;p.last=clock;
   p.input={steer:lim(x,-1,1),throttle:lim(t),brake:lim(b),analog:!!(f&8),auto:!!(f&4),handbrake:!!(f&1),clutch:!!(f&2),shift:Math.sign(s)||p.input?.shift||0};
   const d=grid[p.seat-1];
   if(f&16)d.use=true;if(f&32)d.recover=true;
   return
  }
  if(p!==owner||!(a instanceof Uint8Array))return;
  if(a[0]===67&&sample)return crush(a);
  if(a[0]===84&&sample){
   if(!tiles.receive(a))return;
   // The next authority must be able to redistribute received base rows.
   const view=new DataView(a.buffer,a.byteOffset,a.length);
   for(let i=2;i<a.length;i+=9+view.getUint16(i+7))
    if((a[i]&127)===1)peakBaseRev[view.getInt16(i+1)]=++peakBaseSerial;
   return
  }
  if(a[0]===83)read(a)
 }
 // Every 4th tick: a complete pose, race state and ownership table, so a
 // driver dropping into a live event needn't replay its history.
 const end=8+grid.length*peakWire.size,size=end+6+grid.length*4+r.items.length*2;
 const time=v=>Number.isFinite(v)?v:-999;
 // Peers with timing support receive one 16-byte gate table per car.
 // Legacy rooms keep their original snapshot layout.
 const extended=size+4*grid.length;
 function frame(timed=false){
  const list=[me,...peers.values()],a=new Float32Array(timed?extended:size),e=r.event;
  const bytes=peakWire.frame(grid.map(d=>({id:d.id,c:d.c,gen:d.kit,ack:d.held,guessed:d.rank,late:+!!d.pitting,
   result:d.result||0,event:d.grudge||0,pause:d.done,recovered:d.repaired||0,pad:d.bot+1})),
    r.tick,r.surface,r.round,r.warning,time(r.pendingAt),time(r.expiry),time(r.lockUntil));
  new Uint8Array(a.buffer).set(bytes);
  let i=end;
  a[i++]=e?.id||0;a[i++]=time(e?.time);a[i++]=Math.max(0,events.indexOf(e?.kind));
  a[i++]=r.author||0;a[i++]=r.first||0;a[i++]=r.again||0;
  for(const d of grid){
   const id=list.find(p=>p.seat===d.id)?.id;
   a[i++]=id?parseInt(id.slice(0,6),16):0;a[i++]=id?parseInt(id.slice(6),16):0;
   a[i++]=time(d.hitTime);a[i++]=d.until||0
  }
  for(const item of r.items){a[i++]=item.value+8*!!item.active;a[i++]=item.wake||0}
  if(timed)r.sectors.write(a,i);
  return new Uint8Array(a.buffer)
 }
 const valid=(n,l,h)=>Number.isInteger(n)&&n>=l&&n<=h;
 function read(bytes){
  const timed=bytes.length===extended*4;
  if(!timed&&bytes.length!==size*4)return;
  const a=new Float32Array(bytes.byteOffset%4?bytes.slice().buffer:bytes.buffer,bytes.byteOffset%4?0:bytes.byteOffset,timed?extended:size);
  for(const v of a)if(!Number.isFinite(v)||Math.abs(v)>1e8)return;
  const [,tick,surface,n,warning,pending,expiry,lock]=a;
  if(!valid(tick,-360,1e7)||!valid(n,1,1e6)||!valid(surface,0,5)||!valid(warning,-1,5)||
     sample&&(n<round||n===round&&tick<=stamp))return;
  const next=[];peakWire.read(a.subarray(0,end),b=>next.push(b));
  for(const [j,b] of next.entries()){
   if(b.id!==j+1||!valid(b.gen,0,5)||!valid(b.ack,-1,5)||!valid(b.guessed,1,grid.length)||!valid(b.event,0,grid.length)||
     b.s<0||b.s>road.lengthMeters+.01||Math.abs(b.x)>10000||Math.abs(b.speed)>250||Math.abs(b.yawRate)>100||
     Math.abs(b.b[0])>250||Math.abs(b.b[1])>300||Math.abs(b.b[2])>250||!valid(b.gear,-1,6))return;
  }
  for(let i=size-2*r.items.length;i<size;i+=2)if(!valid(a[i],0,13)||(a[i]&7)>5)return;
  if(n!==round&&sample){tiles.reset();sample=null}
  let i=end;
  const event={id:a[i++],time:a[i++],kind:events[a[i++]]};
  r.author=a[i++];r.first=a[i++];r.again=a[i++];
  for(const p of peers.values())p.seat=0;
  const old=me.seat;me.seat=0;
  for(const b of next){
   const id=[a[i++],a[i++]].map(x=>x.toString(16).padStart(6,'0')).join('');
   b.hitTime=a[i++];b.until=a[i++];
   const p=id===me.id?me:peers.get(id);
   if(p&&!p.watch&&!b.pad)p.seat=b.id
  }
  const slot=grid[(me.seat||1)-1],prev=grid.find(d=>d.c===home);
  if(slot!==prev){prev.c=slot.c;slot.c=home;sample=null}
  r.local=me.seat?slot:null;
  if(old!==me.seat)shift=0;
  r.tick=stamp=tick;r.time=tick/120;r.round=round=n;
  if(surface!==r.surface)r.switchTo(surface);
  r.warning=warning;r.pendingAt=pending;r.expiry=expiry;r.lockUntil=lock;
  r.event=event.kind?event:null;
  for(const d of grid)if(!sample||d.id===event.id)d.flash=d.id===event.id?r.event:null;
  for(const item of r.items){const f=a[i++];item.active=!!(f&8);item.value=f&7;item.wake=a[i++]}
  for(const b of next)restore(grid[b.id-1],b,sample?.[b.id-1]);
  if(timed)r.sectors?.read(a,size);
  else if(!sample)r.sectors?.reset();
  sample=next;age=0;follow(false)
 }
 let age=0;
 function restore(d,b,prior){
  const c=d.c;
  if(!prior){c.reset(b.s);d.ai=null;d.use=d.recover=false}
  const ds=b.off?c.runout-b.runout:c.s-b.s,dx=c.x-b.x,dy=axangle(c.yaw-b.yaw);
  const smooth=prior&&prior.off===b.off&&Math.hypot(ds,dx)<5;
  b.error=smooth?[ds,dx,dy]:[0,0,0];
  if(smooth&&b.crashing&&prior.crashing&&age>=2&&age<15){
   b.prev=prior;b.interval=age;delete prior.prev
  }
  label(d,!b.pad);d.held=b.ack;d.rank=b.guessed;d.pitting=!!b.late;d.done=!!b.park;
  d.result=b.result;d.repaired=b.recovered;d.grudge=b.event;d.hitTime=b.hitTime;d.until=b.until;
  if(!prior||d.kit!==b.gen)r.equip(d,b.gen);
  for(const k of peakWire.fields)c[k]=b[k];
  peakWire.select(c,b.fit);peakWire.damage(c,b);
  if(!b.b[18])c.rigid=null;
  else{
   const q=c.rigid??=new Car.Body(c);
   q.v=Array.from(b.b.subarray(0,3));q.L=Array.from(b.b.subarray(3,6));
   q.basis=[6,9,12].map(i=>Array.from(b.b.subarray(i,i+3)));
   q.y=b.b[15];q.flash=b.b[16];q.air=b.b[17];q.quiet=0;
   c.boost=(b.b[18]>>6&511)/511;c.demand=(b.b[18]>>15&511)/511
  }
  c.sampleRoad(gravel);
  for(let i=0;i<4;i++)Object.assign(c.wheels[i],b.wheels[i])
 }
 // Network the yielded skin only while it changes. Signed square-root
 // quantisation favours small dents, with room for 2.5 m of displacement.
 // Detached components use the normal visibility masks on remote cars.
 const offset=2+2*(12+8+4*6+4+3+8*4);
 function shape(d){
  const c=d.c,k=c.structure,data=new Uint8Array(offset+k.delta.length);
  data[0]=67;data[1]=d.id;
  const m=new Int16Array(data.buffer,2,(offset-2)/2);
  let j=0;
  function put(values){for(const v of values)m[j++]=Math.round(lim(v||0,-3.27,3.27)*10000)}
  put(k.hubs);put(k.glass);
  for(const w of c.wheels)put([...w.knuckle,w.hubDamage,w.toeBias,w.camberBias]);
  put(c.dents);put([k.maxFrame,k.frameSet,k.roofSet]);
  for(const pane of k.fractures){
   const o=pane?.origins.at(-1);put([o?.u,o?.v,o?.power,o?.angle])
  }
  for(let i=0;i<k.delta.length;i++){
   const x=lim(k.delta[i],-2.5,2.5);
   data[offset+i]=128+Math.round(Math.sign(x)*Math.sqrt(Math.abs(x)*.4)*127)
  }
  return data
 }
 function damage(p,cache){
  for(const d of grid){
   const c=d.c,k=c.structure,last=p.cages[d.id];
   if(last?.k===k&&last.version===k.version&&last.damage===c.damage)continue;
   const active=!!(k.version||c.damage||c.hubMask||c.partMask);
   if(active||last?.active){
    const bytes=cache[d.id]??=(active?shape(d):new Uint8Array([67,d.id]));
    if(!link.send(p.id,bytes))continue
   }
   p.cages[d.id]={k,version:k.version,damage:c.damage,active}
  }
 }
 function crush(a){
  const c=grid[a[1]-1]?.c;if(!c)return;
  if(a.length===2){
   c.structure=new c.structure.constructor();c.fragments=c.seams=c.breakDir=null;
   c.chassisJ=0;c.dents.fill(0);
   for(const w of c.wheels){w.knuckle.fill(0);w.hubDamage=w.toeBias=w.camberBias=0;w.shaft=1}
  }else{
   const k=c.structure;
   if(a.length!==offset+k.delta.length)return;
   const m=new Int16Array(a.byteOffset%2?a.slice().buffer:a.buffer,(a.byteOffset%2?0:a.byteOffset)+2,(offset-2)/2);
   let j=0;
   const get=()=>m[j++]/10000;
   for(let i=0;i<12;i++)k.hubs[i]=get();
   for(let i=0;i<8;i++)k.glass[i]=lim(get());
   for(const w of c.wheels){
    for(let i=0;i<3;i++)w.knuckle[i]=get();
    w.hubDamage=lim(get());w.toeBias=get();w.camberBias=get();
    w.shaft=w.lost?0:1-smooth(.36,.86,w.hubDamage)
   }
   for(let i=0;i<4;i++)c.dents[i]=get();
   k.maxFrame=get();k.frameSet=get();k.roofSet=get();
   for(let i=0;i<8;i++){
    const u=lim(get()),v=lim(get()),power=lim(get()),angle=get();
    const prev=k.fractures[i]?.origins.at(-1);
    if(power&&k.glass[i]>.02&&(!prev||Math.hypot(prev.u-u,prev.v-v)>.02))
     glassAtlas.strike(k,i,u,v,power,angle,(u*89021+v*35803)|0)
    if(k.glass[i]<.02)k.fractures[i]=null
   }
   for(let i=0;i<k.delta.length;i++){
    const x=(a[offset+i]-128)/127;
    k.target[i]=k.delta[i]=x*Math.abs(x)*2.5
   }
   k.version++;k.dirty=false
  }
  if(c.rigid)c.rigid.hull=Car.fittedShell(c)
 }
 // Keep presenting for 100 ms if an update arrives late. Correct only the
 // residual from the preceding display pose. Never run a second contact solver.
 function follow(advance=true){
  if(!sample||age>=12)return;
  const dt=age/120,fade=Math.exp(-24*dt);
  for(const b of sample){
   const c=grid[b.id-1].c,h=b.wrecked?0:dt,[s,x,y]=b.error;
   c.x=b.x+b.b[0]*h+x*fade;
   if(b.off){c.lift=b.lift;peakWire.fall(c,b,h,s*fade)}
   else c.s=lim(b.s+b.b[2]*h+s*fade,0,road.lengthMeters);
   if(b.prev)mixAttitude(c,b.prev,b,1+Math.min(1,age/b.interval));
   else if(!b.crashing)c.yaw=axangle(b.yaw+b.yawRate*h+y*fade);
   for(let i=0;i<4;i++)c.wheels[i].angle=b.wheels[i].angle+b.wheels[i].spin*h;
   if(advance)c.structure.time+=1/120
  }
  r.tick=stamp+age;r.time=r.tick/120;if(advance)age++
 }
 function tick(cmd={}){
  if(closed)return false;
  clock++;
  for(const p of peers.values())if(!p.sent)p.sent=link.send(p.id,hello);
  if(!host()){controls(cmd);follow();return false}
  if(round!==r.round){
   round=r.round;for(const p of peers.values()){p.known.clear();p.cages=[]}
   elect()
  }
  let shortFrame,timedFrame,cache;
  for(const p of peers.values()){
   if(p.born===undefined)continue;
   if(p.seat){
    const d=grid[p.seat-1];d.remote=clock-p.last<36?p.input:idle;
    if(d.remote?.shift)p.input={...p.input,shift:0}
   }
   if(clock%4)continue;
   let bytes=p.timed?(timedFrame??=frame(true)):shortFrame;
   bytes??=frame();if(!link.send(p.id,bytes))continue;
   if(!p.timed)shortFrame=bytes;
   if(clock%12===0){
    damage(p,cache??=[]);
    const d=p.seat?grid[p.seat-1]:grid[(clock/12)%grid.length];
    for(const row of tiles.collect(d.c.s,coating.mode,gravel,p.known,16384))
     if(!link.send(p.id,row))p.known.clear()
   }
  }
  return true
 }
 function close(){if(closed)return;closed=true;link.close();peers.clear()}
 elect();
 return {tick,close,get host(){return host()},get status(){
  const role=host()?'Host':!sample?'Joining':r.local?'Driver '+me.seat:watch?'Watching':'Grid full · watching';
  return role+' · '+(1+peers.size)+' online'+(!peers.size&&note?' · '+note:'')
 }}
}
