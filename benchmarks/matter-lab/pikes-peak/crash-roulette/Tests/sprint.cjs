// End-to-end authority test on an ephemeral loopback socket. Run from any
// directory with the unmodified 08 game and server.cjs next to this script.
// An optional --eight flag fills the grid. The first positional argument
// can specify a directory containing the game and the server.
// Each virtual driver sees only track geometry and received wire snapshots.
// All commands use the same ordinary pedal, steering and gear input as play.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {once}=require('node:events'),fs=require('node:fs'),{setTimeout:wait}=require('node:timers/promises');
const eight=process.argv.includes('--eight'),size=eight?8:2;
const baseDir=path.resolve(process.argv.slice(2).find(s=>s!=='--eight')||__dirname);
const html=fs.readFileSync(path.join(baseDir,'Pikes-Peak-Residen3d.html'),'utf8');
const js=html.split('<script>')[1].split('</script>')[0];
const geometry=js.slice(js.indexOf('// PEAK WORLD BEGIN'),js.indexOf('road.lengthMeters=END;',js.indexOf('// PEAK WORLD BEGIN')));
const packets=js.slice(js.indexOf('const peakWire='),js.indexOf('function peakRoom(send)'));
const {road,wire}=new Function(geometry+'\n'+packets+'\nreturn {road,wire:peakWire}')();
const child=spawn(process.execPath,['server.cjs'],{cwd:baseDir,env:{...process.env,PORT:'0',TLS_KEY:'',TLS_CERT:'',PUBLIC_ORIGIN:''}});
child.stderr.pipe(process.stderr);
const deadline=setTimeout(()=>{child.kill();console.error('Stage timed out');process.exitCode=1},70000);
const peers=[],code='TEST0688';
let error,url;
const send=(p,m)=>p.ws.send(JSON.stringify(m));
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
async function until(test,message,ms=6000){
 const end=performance.now()+ms;
 while(!test()){
  if(error)throw error;
  if(performance.now()>end)throw Error(message);
  await wait(10)
 }
}
function pedal(p,c){
 const v=Math.max(0,c.speed),target=eight?24-.90*p.id:p.id===1?22:18.5;
 const lane=p.id%2?-1.50:1.50;
 const k=road(c.s+.32*v).curvature;
 const look=Math.max(6,v),omega=1.78;
 const demand=k-(2*omega*c.course+(c.x-lane)*omega*omega/look)/look;
 const slip=.006*clamp(demand*v*v,-9,9);
 const wheel=Math.atan(2.73*demand)+clamp((v-4)/6)*
  (.13*(demand*v-c.yawRate)+.81*(slip-1.365*demand-c.slide));
 const maxRate=Math.min(.48*v,11.5*c.grip/Math.max(2,v));
 const rack=.58+clamp((v-3.8)/8.2)**2*(3-2*clamp((v-3.8)/8.2))*
  (Math.atan(2.73*maxRate/Math.max(2,v))+.57*.12*.95*clamp(.78+.22*c.grip,.68,1)-.58);
 const steering=Math.sign(wheel)*clamp(Math.abs(wheel)/rack)**(1/1.32);
 const drive=1.95*(target-v)+9.81*road(c.s).grade+v*v*.0005+.25;
 return [steering,clamp(drive/8),clamp(-drive/10),12,0]
}
async function join(name,create=false,late=false){
 const ws=new WebSocket(url);ws.binaryType='arraybuffer';
 const p={ws,name,finish:[],frames:0,peak:0,n:0};
 peers.push(p);
 ws.onmessage=({data})=>{
  try{
   if(typeof data==='string'){
    const m=JSON.parse(data);
    if(m.t==='error')p.reason=m.why;
    if(m.t==='welcome')p.id=m.id;
    if(m.t==='roster'){p.owner=m.owner;p.count=m.drivers.length}
    if(m.t==='finish')p.finish.push(m);
    if(m.t==='pong')p.pongs=(p.pongs||0)+1;
    return
   }
   if(new Uint8Array(data)[0]!==83)return;
   const a=new Float32Array(data);
   assert(!p.tick||a[1]>=p.tick,'reversed snapshot');
   p.frames++;p.tick=a[1];p.go=a[4];p.end=a[5];p.dir=a[6];p.start=a[7];
   wire.read(a,c=>{
    if(c.id!==p.id)return;
    p.state=c;
    if(!p.go)return;
    assert.equal(p.end,1188);assert.equal(p.dir,1);assert.equal(p.start,688);
    if(!p.started){p.started=performance.now();p.firstTick=p.tick}
    if(p.tick<p.go){assert.equal(c.speed,0);assert(Math.abs(c.s-(688-6.6*Math.floor((p.id-1)/2)))<.001)}
    if(c.speed>1)p.moving=true;
    if(c.result)assert(c.s>=1188);
    assert(Number.isFinite(c.s+c.x+c.speed+c.yaw));
    assert(!c.wrecked,'driver wrecked');
    p.peak=Math.max(p.peak,Math.abs(c.x))
   })
  }catch(e){error=e}
 };
 ws.onerror=()=>{error=Error('Socket failed '+name)};
 await once(ws,'open');
 send(p,{t:'join',v:8,create,code,name,mode:0,base:false,s:688,dir:1});
 await until(()=>p.id||p.reason,'No welcome for '+name);
 if(late){assert.match(p.reason,eight?/eight drivers/i:/stage in progress/i);return p}
 assert(p.id,p.reason);
 p.keep=setInterval(()=>{if(ws.readyState===1)send(p,{t:'ping',n:performance.now()})},850);
 p.input=setInterval(()=>{
  if(ws.readyState!==1||!p.started||!p.go||!p.state||p.state.result)return;
  const n=2*Math.floor((performance.now()-p.started)*.06);
  if(n<=p.n)return;
  const control=pedal(p,p.state);
  const v=n===2?[control,control]:[p.previous||control,p.previous||control,control,control];
  p.previous=control;p.n=n;
  send(p,{t:'i',g:p.state.gen,n,v,a:[0,1,.95,1]});
 },4);
 return p
}
async function leave(p){
 const closed=once(p.ws,'close');send(p,{t:'leave'});assert.equal((await closed)[0].code,1000);
 clearInterval(p.keep);clearInterval(p.input)
}
async function main(){
 url=String((await once(child.stdout,'data'))[0]).match(/http:\/\/127\.0\.0\.1:\d+/)[0].replace('http','ws')+'/race';
 const a=await join('North',true),b=await join('South');
 const grid=[a,b];
 for(let i=3;i<=size;i++)grid.push(await join('Driver '+i));
 await until(()=>grid.every(p=>p.count===size&&p.state),'missing roster');
 assert.equal(a.owner,a.id);assert.equal(b.owner,a.id);
 send(a,{t:'start',meters:500,s:688,dir:1});
 await until(()=>grid.every(p=>p.go),'missing grid');
 assert.equal(a.go,b.go);assert(a.go-a.firstTick>=470);
 await join('Late',false,true);
 send(b,{t:'open'});
 await until(()=>grid.every(p=>p.moving),'drivers did not move after countdown',9500);
 assert(grid.every(p=>p.go&&p.pongs));
 console.log(size,'drivers on the 688 m grid. Late join refused. All cars stayed put through countdown.');
 await until(()=>grid.every(p=>p.finish.length===size&&p.state.result),'missing finish',48000);
 for(const p of grid){
   assert.deepEqual(p.finish,a.finish);
   assert.deepEqual(p.finish.map(f=>[f.id,f.place]),grid.map((q,i)=>[q.id,i+1]));
   const record=p.finish.find(f=>f.id===p.id);
   assert.equal(record.seconds,p.state.result/120);
   assert(p.frames>450&&p.peak<3.65&&p.state.ack>1500);
   console.log(p.name,record.place,record.seconds.toFixed(3)+'s',p.frames,'snapshots',p.state.ack,'inputs consumed',p.state.guessed,'forecast ticks, peak lateral',p.peak.toFixed(2)+'m')
 }
 await leave(a);
 await until(()=>b.owner===b.id&&b.count===size-1,'owner did not transfer');
 send(b,{t:'open'});
 await until(()=>!b.go,'new host cannot reopen free drive');
 const c=await join('Return');
 await until(()=>c.count===size&&b.count===size&&c.owner===b.id,'rejoin failed');
 await leave(c);for(const p of grid.slice(1).reverse())await leave(p);
 console.log('All clocks and placings agreed. Host transfer, free drive, rejoin and player exits passed.')
}
main().catch(e=>{
 console.error(e);
 for(const p of peers)if(p.state)console.error(p.name,p.tick,p.state.s,p.state.x,p.state.speed,p.state.damage,p.finish);
 process.exitCode=1
}).finally(()=>{
 clearTimeout(deadline);
 for(const p of peers){clearInterval(p.input);clearInterval(p.keep);p.ws.close()}
 child.kill()
});
