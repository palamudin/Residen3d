// Peer free drive. Every car has one writer. Road pressure is a pointwise
// join, so simultaneous writers can never erase another tyre in the row.
function peakMesh(room,options={}){
 const peers=new Map(),history=new Set(),wet=new Set(),gpu=new Uint8Array(32768);
 const rivals=globalThis.peakRivals??=[];
 const link=peakLink(room,{...options,up,down,receive}),key=link.key;
 const name=String(options.name||'').trim().slice(0,16)||key.slice(-4);
 let closed=false,applying=false,rx=0,roadBytes=0,steer=0,hand=0;
 let version=0,writer=key,dirtyGPU=false;
 let season=coating.mode*2+Number(gravel);
 const now=()=>performance.now(),epoch=()=>(Date.now()/250)>>>0;
 const valid=k=>typeof k==='string'&&/^[a-f0-9]{12}$/.test(k);
 function slots(){
  const keys=[key,...peers.keys()].sort();
  car.netId=keys.indexOf(key)+1;
  for(const p of peers.values()){p.c.netId=keys.indexOf(p.id)+1;p.hello=true}
 }
 function up(id){
  if(closed||!valid(id)||id===key||peers.has(id)||peers.size>=7)return;
  const p={id,c:new Car(),live:new Set(),sync:history.values(),remaining:history.size,batch:new Set(),
   state:null,delta:[],hello:true,weather:true,ping:0,clock:-Infinity,lastTx:-Infinity,
   lastRoad:-Infinity,quota:1048576,lastRx:now()};
  peers.set(id,p);slots();pump()
 }
 function down(id){
  if(!peers.delete(id))return;
  if(!closed){slots();show(now(),0)}
 }
 // Version zero is the same dry road on every machine.
 function apply(v,id,layer){
  if(v<version||v===version&&id<=writer)return;
  version=v;writer=id;season=layer;
  for(const p of peers.values())if(p.id!==id)p.weather=true;
  applying=true;
  try{
   if(coating.mode!==(layer>>1)||+gravel!==(layer&1))changeLayer(layer>>1,!!(layer&1))
  }finally{applying=false}
 }
 function change(mode,base=gravel){
  if(closed||applying)return false;
  apply(version+1,key,2*lim(mode|0,0,6)+Number(!!base));
  pump();return true
 }
 // +cuts outrank raised rims. On the same side, keep the deeper mark.
 // The next local contact starts with this value and can deepen it again.
 const wins=(v,u)=>v>128?v>u:v<128&&u<=128&&v<u;
 const bank=k=>k>>>16,row=k=>k<<16>>16;
 const tag=(b,r)=>b<<16|r&65535;
 const get=(b,r)=>b===1?rdata.subarray(r*4096,(r+1)*4096):
   coating.page(b,r)?.bytes.subarray((r&3)*2048,((r&3)+1)*2048);
 const water=b=>b===2||b===3;
 function record(k,source){
  history.add(k);if(water(bank(k)))wet.add(k);
  // Relay only where the writer lacks a direct data channel.
  for(const p of peers.values())if(p!==source&&!source?.neighbors?.has(p.id)){
   if(p.live.size<1024)p.live.add(k);
   else{p.sync=history.values();p.remaining=history.size;p.live.clear();p.live.add(k)}
  }
 }
 // One quarter-second recurrence shared with the solo solver. Applying
 // it before max() preserves the join even for a delayed snapshot.
 const decay=[Uint8Array.from({length:256},(_,i)=>i)];
 while(decay.at(-1)[255]>128)decay.push(decay.at(-1).map(v=>128+Math.floor(Math.max(0,v-128)*.91)));
 let clock=epoch();
 function age(){
  const t=epoch(),elapsed=t-clock|0;
  if(elapsed<=0)return;
  clock=t;
  const lut=decay[Math.min(elapsed,decay.length-1)];
  for(const k of wet){
   const b=bank(k),r=row(k),a=get(b,r);let alive=0;
   if(a){
    for(let j=0;j<a.length;j++)alive|=(a[j]=lut[a[j]])-128;
    coating.put(b,r,a,!alive)
   }
   if(!alive){wet.delete(k);history.delete(k);if(!get(b,r))pages.delete(tag(b,r>>2))}
  }
 }
 // Capture only tyre-adjacent strips, and compare only revised pages.
 // Never run a remote controller against our road or write its marks twice.
 const before=new Uint8Array(18*4096),packed=new Uint32Array(before.buffer),versions=new Uint32Array(18);
 function stampRoad(b,fn){
  const center=Math.floor(car.s*1.5)+(b===1?6:0),size=b===1?4096:2048;
  const first=Math.max(b===1?0:-32,center-9),last=Math.min(32767,center+8);
  const rev=r=>b===1?peakBaseRev[r]:coating.page(b,r)?.rev||0;
  for(let r=first;r<=last;r++){
   const i=r-first,o=i*size,a=get(b,r);versions[i]=rev(r);
   if(a)before.set(a,o);else before.fill(128,o,o+size)
  }
  fn();
  for(let r=first;r<=last;r++){
   const i=r-first;if(rev(r)===versions[i])continue;
   const a=get(b,r);if(!a)continue;
   const o=i*size,after=new Uint32Array(a.buffer,a.byteOffset,size/4);let changed=false;
   for(let word=0;word<after.length;word++)if(packed[(o>>2)+word]!==after[word])for(let j=word*4;j<word*4+4;j++){
    const u=before[o+j],v=a[j];
    if(v===u)continue;
    if(wins(v,u))changed=true;
    else if(u<128&&v<=128&&v>u){a[j]=129;changed=true}
    else a[j]=u
   }
   if(changed)record(tag(b,r))
  }
 }
 function mark(){coating.mark(car,gravel)}
 function rut(){imprint(car,dt)}
 function step(input){
  if(closed)return;
  age();steer=input.steer||0;hand=+!!input.handbrake;
  car.step(dt,input,road,gravel);
  if(car.off||turnAtRoadEnd(car,road,gravel))return;
  if(coating.mode)stampRoad(coating.mode*2+Number(gravel),mark);
  if(gravel&&coating.mode<=1&&!car.wrecked&&car.grounded>0&&
    Math.abs(car.roll+car.tumbleRoll)<.3&&Math.abs(car.pitch+car.tumblePitch)<.3)stampRoad(1,rut)
 }
 // 16 KiB ceiling, alternating live traffic and catchup. Both are
 // absolute samples. Backpressure retains keys, never an unbounded FIFO.
 const scratch=new Uint8Array(16384),view=new DataView(scratch.buffer);
 function output(p){
  let n=6;const sent=[];
  scratch[0]=82;scratch[1]=8;view.setUint32(2,clock);
  if(p.sync)while(p.batch.size<24){
   const next=p.sync.next();if(next.done||p.remaining--<=0){p.sync=null;break}
   p.batch.add(next.value)
  }
  function write(set,limit){
   for(const k of set){
    if(n>=limit||sent.length>=48)break;
    const a=get(bank(k),row(k));
    if(!a){set.delete(k);continue}
    if(n+6+a.length>scratch.length)break;
    const from=n;n+=6;
    for(let i=0;i<a.length;){
     if(a[i]===128){i++;continue}
     const start=i;
     while(i<a.length&&a[i]!==128&&i-start<255)i++;
     if(n+3+i-start>=from+6+a.length){
      scratch.set(a,from+6);n=from+6+a.length;break
     }
     view.setUint16(n,start);scratch[n+2]=i-start;n+=3;
     scratch.set(a.subarray(start,i),n);n+=i-start
    }
    if(n===from+6){set.delete(k);n=from;continue}
    view.setUint32(from,k);view.setUint16(from+4,n-from-6);sent.push(k)
   }
  }
  write(p.live,p.batch.size?6100:16384);write(p.batch,16384);
  if(n>6&&link.send(p.id,scratch.slice(0,n))){
   for(const k of sent){p.live.delete(k);p.batch.delete(k)}
  }
 }
 const blank=new Uint8Array(4096).fill(128),pages=new Set();
 function inputRoad(a,p){
  if(a.length<13||a.length>16384||a[1]!==8)return;
  const v=new DataView(a.buffer,a.byteOffset,a.byteLength),todo=[];
  for(let i=6;i<a.length;){
   if(i+6>a.length||todo.length>=48)return;
   const k=v.getUint32(i),b=bank(k),r=row(k),n=v.getUint16(i+4);
   const size=b===1?4096:2048; i+=6;
   if(b<1||b>13||r<(b===1?0:-32)||r>Math.ceil(road.lengthMeters*1.5)+24||
      !n||n>size||i+n>a.length)return;
   const end=i+n,runs=[];
   if(n===size)runs.push([0,i,size]);
   else for(let j=i,last=0;j<end;){
    if(j+3>end)return;
    const start=v.getUint16(j),count=a[j+2];j+=3;
    if(!count||start<last||start+count>size||j+count>end)return;
    runs.push([start,j,count]);last=start+count;j+=count
   }
   todo.push({k,b,r,runs});i=end
  }
  age();
  const elapsed=lim(clock-v.getUint32(2)|0,0,decay.length-1);
  for(const {k,b,r,runs} of todo){
   const rain=water(b);
   if(rain&&elapsed===decay.length-1)continue;
   const page=tag(b,r>>2);
   if(b!==1&&!pages.has(page)&&pages.size>=16384)continue;
   const data=get(b,r)||blank.slice(0,2048);let changed=false;
   for(const [start,j,count] of runs)for(let i=0;i<count;i++){
    const u=data[start+i],sample=a[j+i];
    const x=rain?decay[elapsed][Math.max(128,sample)]:b===1?lim(sample,88,240):Math.max(39,sample);
    if(wins(x,u)){data[start+i]=x;changed=true}
   }
   if(!changed)continue;
   if(b===1){gpu[r]=1;dirtyGPU=true}
   else{pages.add(page);coating.put(b,r,data,false)}
   record(k,p)
  }
  roadBytes+=a.length
 }
 function receive(id,a){
  const p=peers.get(id);if(!p||closed)return;
  const t=now(),n=typeof a==='string'?a.length:a?.byteLength;
  if(!n||n>16384)return;
  p.quota=Math.min(1048576,p.quota+(t-p.lastRx)*850);p.lastRx=t;
  if(n>p.quota)return;
  p.quota-=n;rx+=n;
  if(typeof a==='string'){
   if(n>192)return;
   let m;try{m=JSON.parse(a)}catch{return}
   if(!Array.isArray(m))return;
   const [kind,i,j,k]=m;
   if(kind==='W'&&Number.isSafeInteger(i)&&i>=0&&i<1e12&&valid(j)&&Number.isInteger(k)&&k>=0&&k<14)apply(i,j,k);
   if(kind==='N'&&typeof i==='string'){p.c.netName=i.slice(0,16);p.neighbors=new Set(m.slice(2,9).filter(valid))}
   if(kind==='P'&&Number.isFinite(i))link.send(id,JSON.stringify(['A',i]));
   if(kind==='A'&&i===p.clock)p.ping=lim(t-i,0,9999);
   return
  }
  if(!(a instanceof Uint8Array))return;
  if(a[0]===82)return inputRoad(a,p);
  if(a[0]!==83||n!==4*(8+peakWire.size))return;
  const f=new Float32Array(a.byteOffset%4?a.slice().buffer:a.buffer,a.byteOffset%4?0:a.byteOffset,n/4);
  if(f[1]!==8||f[2]<=p.seq)return;
  for(const x of f)if(!Number.isFinite(x)||Math.abs(x)>1e8)return;
  peakWire.read(f,b=>{
   const reach=b.off?10000:200;
   if(b.s<0||b.s>road.lengthMeters+.01||Math.abs(b.x)>reach||Math.abs(b.runout)>reach||Math.abs(b.speed)>250||
      Math.abs(b.b[0])>250||Math.abs(b.b[1])>300||Math.abs(b.b[2])>250||Math.abs(b.yawRate)>100)return;
   const c=p.c;
   if(!p.state){
    // Let a late driver read the ground under the car first.
    const center=Math.floor(b.s*1.5);
    for(let i=0;i<384;i++){
     const r=center+(i%2?1:-1)*Math.ceil(i/2);
     const surface=tag(season,r),grit=tag(1,r+6);
     if(season>=2&&history.has(surface))p.live.add(surface);
     if(gravel&&history.has(grit))p.live.add(grit)
    }
   }
   // Correct only the presentation error left at receipt. No local state
   // rewind, no prediction beyond a short missing-packet interval.
   const lead=b.park||b.wrecked?0:Math.min(.075,p.ping*.0005);
   const ds=(b.off?c.runout-b.runout:c.s-b.s)-b.b[2]*lead,dx=c.x-b.x-b.b[0]*lead;
   const blend=p.state&&p.state.off===b.off&&(!b.off||p.state.s===b.s)&&Math.hypot(ds,dx)<6;
   p.delta=blend?[ds,dx,axangle(c.yaw-b.yaw-b.yawRate*lead)]:[0,0,0];
   p.interval=t-p.when;
   p.prior=blend&&b.crashing&&p.state.crashing&&p.interval>=12&&p.interval<=120?p.state:null;
   p.seq=f[2];p.state=b;p.when=t;p.lead=lead;p.steer=lim(f[3],-1,1);p.hand=!!f[4]
  })
 }
 let serial=0;
 function pump(){
  if(closed)return;
  const t=now();age();
  let frame;
  for(const p of peers.values()){
   if(p.hello&&link.send(p.id,JSON.stringify(['N',name,...peers.keys()])))p.hello=false;
   if(p.weather&&link.send(p.id,JSON.stringify(['W',version,writer,season])))p.weather=false;
   if(t-p.clock>=1800){p.clock=t;link.send(p.id,JSON.stringify(['P',t]))}
   if(t-p.lastTx>=(paused?300:32)){
    frame??=peakWire.frame([{id:1,c:car,pause:paused,gen:0,ack:0,guessed:0,late:0,result:0,event:0,recovered:0,pad:0}],8,++serial,steer,hand,0,0,0);
    // peakWire coerces the base field to a number. It carries steering here.
    if(link.send(p.id,frame))p.lastTx=t
   }
   if(t-p.lastRoad>=50&&(p.live.size||p.sync||p.batch.size)){p.lastRoad=t;output(p)}
  }
 }
 function show(nowMs,delta=0){
  if(closed)return;
  pump();const t=now();
  rivals.length=0;
  for(const p of peers.values()){
   const b=p.state,c=p.c;if(!b)continue;
   const age=(t-p.when)/1000,h=b.park||b.wrecked?0:lim(age+p.lead,0,.16);
   const fade=Math.exp(-age*18),[ds,dx,dy]=p.delta;
   for(const k of peakWire.fields)c[k]=b[k];
   const v=b.speed,drag=(p.hand?6:9*lim(b.brake))*Math.sign(v);
   const accel=b.off?0:lim(5*lim(b.throttle)*(b.gear<0?-1:1)-drag,-10,10)*h*h*.5;
   const turn=b.off?0:lim(p.steer*.004*v,-.3,.3)*h*h;
   c.x+=b.b[0]*h+Math.sin(b.course)*accel+dx*fade;
   if(b.off)peakWire.fall(c,b,h,ds*fade);
   else c.s=lim(b.s+b.b[2]*h+Math.cos(b.course)*accel+ds*fade,0,road.lengthMeters);
   if(p.prior&&h)mixAttitude(c,p.prior,b,1+Math.min(1,h*1000/p.interval));
   else if(!b.crashing)c.yaw=axangle(b.yaw+b.yawRate*h+turn+dy*fade);
   for(let j=0;j<4;j++){
    const w=c.wheels[j],v=b.wheels[j];
    for(const k of peakWire.wheel)if(k!=='road'&&k!=='liftWX')w[k]=v[k];
    w.angle+=w.spin*h
   }
   if(!b.park)c.structure.time+=delta;
   // A tyre or suspension swap must be reflected on the first valid
   // frame, even when the ground sample interval hasn't elapsed.
   if(peakWire.select(c,b.fit)||p.layer!==season||t-p.sampled>=32){
    // Wire pressure already includes the sender's tyre change.
    if(typeof fitment==='function')c.kit=fitment(gravel,coating.mode,c);
    c.sampleRoad(gravel);p.sampled=t;p.layer=season
   }
   const overlap=o=>!!o.off===c.off&&Math.hypot(c.s-o.s,c.x-o.x,c.runout-(o.runout||0))<.55;
   if(!overlap(car)&&!rivals.some(overlap))rivals.push(c)
  }
  // Distant writers must not turn a 4 KiB rut into a 128 MiB GPU upload.
  if(dirtyGPU){
   const center=Math.floor(car.s*1.5)+6;
   for(let i=Math.max(0,center-288);i<=Math.min(32767,center+288);i++)if(gpu[i]){
    dirtyLow=Math.min(dirtyLow,i*8);dirtyHigh=Math.max(dirtyHigh,i*8+7);gpu[i]=0
   }
  }
 }
 slots();
 const timer=setInterval(pump,120);
 function close(){
  if(closed)return;
  pump();closed=true;clearInterval(timer);link.close();peers.clear();rivals.length=0;car.netId=0
 }
 return {step,show,change,close,key,get count(){return peers.size+1},get bytes(){return rx},
  get roadBytes(){return roadBytes},get ping(){return Math.round(Math.max(0,...Array.from(peers.values(),p=>p.ping)))},
  get drivers(){return [car,...Array.from(peers.values(),p=>p.c)]}}
}
