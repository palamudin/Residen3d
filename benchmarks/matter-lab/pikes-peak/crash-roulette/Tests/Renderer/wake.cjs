// Only with trusted Surface 06 / Convoy 07 builds. Replays the actual spray code.
const fs=require("node:fs"),assert=require("node:assert/strict");
function get(source){
 const text=fs.readFileSync(source,"utf8");
 const head=text.lastIndexOf("const ROUTE_NOTE =");
 const tail=text.indexOf("// The demo only commands pedals",head);
 const air=text.indexOf("class Spray{",tail);
 const end=text.indexOf("// World-space horizon cache.",air);
 assert(head>0&&tail>head&&air>tail&&end>air);
 return new Function("globalThis",text.slice(head,tail)+'\n'+text.slice(air,end)+';clearRuts();return {Car:globalThis.Car,Spray,scope:globalThis,coating}')({})
}
function run(env,mode,gravel,count,profile="roll",ticks=120,moving=false){
 const {scope,Car,Spray,coating}=env;coating.set(mode);
 function vehicle(id){
  const c=new Car();c.netId=id;c.reset(688+(id-1)*4);c.x=(id%2===0?-1:1);
  c.speed=c.longSpeed=(id>1||moving)?30:0;
  c.settle(gravel);
  for(const w of c.wheels)w.spin=c.speed/.35;
  return c
 }
 const local=vehicle(1),spray=new Spray();
 scope.peakRivals=Array.from({length:count},(_,i)=>{
  const c=vehicle(i+2);
  if(profile==='far')c.s+=100;
  if(profile==='brake')for(const w of c.wheels)w.spin=0;
  if(profile==='park')c.speed=c.longSpeed=0;
  if(profile==='air')c.grounded=0;
  if(profile==='reverse'){c.speed*=-1;c.longSpeed*=-1;for(const w of c.wheels)w.spin*=-1;}
  for(const w of c.wheels)Object.freeze(w);
  Object.freeze(c.wheels);return Object.freeze(c)
 });
 const tick=1/120;
 for(let i=0;i<ticks;i++){
  spray.tick(local,gravel,tick,i*tick);
  assert(spray.air.length<=1152&&spray.bits.length<=448);
 }
 spray.pack(true,.67);
 assert(spray.field.every(Number.isFinite)&&spray.buf.every(Number.isFinite));
 const n=spray.air.length,smoke=spray.air.filter(a=>a.kind===2).length;
 return {n,smoke,seed:spray.seed,stride:spray.stride.slice(0,16),buf:spray.buf,field:spray.field}
}
const target=get(process.argv[2]);
for(const [mode,gravel] of [[0,false],[0,true],[1,false],[2,false],[3,true],[4,true]]){
 const solo=run(target,mode,gravel,0,"roll",120,true);
 if(process.argv[3])assert.deepEqual(solo,run(get(process.argv[3]),mode,gravel,0,"roll",120,true));
 const peer=run(target,mode,gravel,1),rev=run(target,mode,gravel,1,'reverse'),park=run(target,mode,gravel,1,'park'),air=run(target,mode,gravel,1,'air'),far=run(target,mode,gravel,1,'far'),brake=run(target,mode,gravel,1,'brake');
 const group=run(target,mode,gravel,7,'roll',1200,true);
 if(gravel||mode)assert(peer.n>0&&rev.n>0);
 else assert(peer.smoke===0&&brake.smoke>0);
 assert(park.n===0&&air.n===0&&far.n===0);
 assert.equal(peer.seed,218);
 console.log('mode',mode,gravel?'gravel':'tarmac','peer',peer.n,'locked smoke',brake.smoke,'eight cars',group.n);
}
console.log('No remote writes, false smoke on clean rolling tyres, distant wakes, airborne wakes or budget overruns.');
