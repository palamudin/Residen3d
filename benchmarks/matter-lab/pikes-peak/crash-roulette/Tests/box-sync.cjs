'use strict';
// Exercise the browser input encoder, room playout queue and local hard sync.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const game=process.argv[2]||path.join(__dirname,'../Pikes-Peak-Residen3d.html');
const js=fs.readFileSync(game,'utf8').split('<script>')[1].split('</script>')[0];
const world=js.slice(js.indexOf('// PEAK WORLD BEGIN'),js.indexOf('// PEAK WORLD END'))+
 '\n'+js.slice(js.indexOf('function pineRecipes(){'),js.indexOf('// Build the needle field'));
const exactCode=js.slice(js.indexOf('  function exact(c,v){'),js.indexOf('  function resetPose(v){'));
const {room,client,wire,exact}=new Function(world+'\nconst gravel=false;\n'+exactCode+
 '\nreturn {room:peakRoom(()=>{}),client:new Car(),wire:peakWire,exact}')();
const ticks=n=>{for(let i=0;i<n;i++)room.step()};
const pair=c=>[c.box,c.engine];
const flags=(box,engine)=>4|((box+1)<<4)|((engine+1)<<7);
for(const key of ['driver','legacy'])room.accept(key,{t:'join',name:key,v:8,mode:0,s:688,fit:48});
const p=room.members.get('driver'),other=room.members.get('legacy');
assert.deepEqual(pair(p.c),[1,3]);
assert.equal(wire.size,99);
room.accept(p.key,{t:'start',meters:500,s:688,dir:1});

// Keep the browser in the countdown so only the real encoder runs.
const begin=js.indexOf('  function step(input){\n   if(!gen'),end=js.indexOf('  function show(now,delta)',begin);
assert(begin>=0&&end>begin);
const sent=[];
const input=new Function('car','gen','send','const tick=0,go=1,samples=[],lastState=null;let seq=0;\n'+
 js.slice(begin,end)+'\nreturn step')(client,p.gen,m=>sent.push(JSON.parse(JSON.stringify(m))));
const sequence=[[0,0],[1,6],[2,2],[3,1]];
for(const [box,engine] of sequence){
 client.box=box;client.engine=engine;
 input({handbrake:true,clutch:true,auto:true,analog:true,shift:-1});
}
assert.equal(sent.length,2);
assert.deepEqual(sent[1].v.map(a=>[a.length,a[3],a[4]]),[[5,159,-1],[5,943,-1],[5,447,-1],[5,335,-1]]);
// Drop the first send. The next packet has two redundant samples, each
// with the configuration from its own tick. Nothing applies on receipt.
room.accept(p.key,sent[1]);ticks(2);
assert.deepEqual(pair(p.c),[1,3]);
for(const setup of sequence){
 ticks(1);
 assert.deepEqual(pair(p.c),setup);
 assert.equal(p.c.speed,0);
 assert.deepEqual(pair(other.c),[1,3]);
}
assert.equal(p.recovered,2);
function packet(driver,n,samples){
 room.accept(driver.key,{t:'i',g:driver.gen,n,v:samples.map(f=>[0,.8,0,f,0])});
}
// A duplicate selector cannot reset the turbo spool. Countdown prevents
// the actual powertrain from integrating while we inspect the envelope.
p.c.boost=.71;
packet(p,6,[flags(3,1),flags(3,1)]);ticks(2);
assert.equal(p.c.boost,.71);
ticks(4);
assert.equal(p.guessed,4);
assert.deepEqual(pair(p.c),[3,1]);
assert.equal(wire.setup(p.c),48);
p.c.boost=0;

// Resume after countdown. Older senders keep their chosen box and default
// to the I6 turbo. Stale packets must not revert either selector.
ticks(470);
packet(p,32,[68,68]);packet(other,2,[4,4]);ticks(4);
assert.deepEqual(pair(other.c),[1,3]);assert.deepEqual(pair(p.c),[3,3]);
assert(p.c.top<other.c.top&&p.c.throttle>0);
packet(p,34,[flags(0,4),flags(0,4)]);packet(p,32,[68,68]);ticks(2);
assert.deepEqual(pair(p.c),[0,4]);
packet(p,38,[4,52,84,4]);
for(const box of [1,2,1,1]){ticks(1);assert.deepEqual(pair(p.c),[box,3])}
packet(p,42,[flags(3,6),-1,flags(0,0)+1024,flags(3,6)+.5]);
ticks(1);assert.deepEqual(pair(p.c),[3,6]);
for(let i=0;i<3;i++){ticks(1);assert.deepEqual(pair(p.c),[1,3])}
packet(p,44,[flags(3,1),flags(3,1)]);
packet(other,32,[flags(2,5),flags(2,5)]);ticks(4);
assert.deepEqual(pair(p.c),[3,1]);assert.deepEqual(pair(other.c),[2,5]);
assert.equal(wire.setup(p.c),48);

// On reconnect the join message sets the engine before the first snapshot.
room.accept(p.key,{t:'open'});
room.accept(other.key,{t:'leave'});
const join=js.match(/const m=\{t:'join',v:8,create,code,name,s,fit:[^;]+;/)[0];
const msg=new Function('car','peakWire',"const name='replacement',s=688,create=false,code='TRIAL123',i=0;"+join+"return m")(client,wire);
room.accept(other.key,msg);
const again=room.members.get(other.key);
assert.notEqual(again.gen,other.gen);
assert.deepEqual(pair(again.c),[3,1]);
room.accept(other.key,{t:'i',g:other.gen,n:2,v:[[0,0,0,flags(2,5),0]]});ticks(4);
assert.deepEqual(pair(again.c),[3,1]);
room.accept('invalid',{...msg,box:4,engine:7});
assert.deepEqual(pair(room.members.get('invalid').c),[1,3]);

// Restore authoritative envelopes with sub-0.1% quantisation error. Local
// swaps in flight, and positive legacy body flags, must not clobber them.
for(const [box,engine,boost,demand] of [[3,6,1,1],[3,1,.734,.45],[0,0,0,0]]){
 const c=again.c;c.box=box;c.engine=engine;c.boost=boost;c.demand=demand;
 const bytes=wire.frame([again],0,0,0,0,0,1,688);
 assert.equal(bytes.length,(8+99)*4);
 let snap;wire.read(new Float32Array(bytes.buffer),v=>snap=v);
 assert(snap.b[18]>1);
 client.box=box;client.engine=engine;client.boost=client.demand=.1;
 exact(client,snap);
 assert(Math.abs(client.boost-boost)<.001&&Math.abs(client.demand-demand)<.001);
 for(const [b,e,legacy] of [[(box+1)%4,engine,false],[box,(engine+1)%7,false],[box,engine,true]]){
  client.box=b;client.engine=e;client.boost=.123;client.demand=.456;
  if(legacy)snap.b[18]=1;
  exact(client,snap);
  assert.deepEqual(pair(client),[b,e]);assert.equal(client.boost,.123);assert.equal(client.demand,.456)
 }
}
console.log('Hosted powertrains passed. Paired and redundant inputs, loss, old and invalid flags, simultaneous drivers, reconnect and hard sync.');
