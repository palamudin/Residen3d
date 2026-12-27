// Exercise the shipped packet codec and room logic without contacting a server.
const assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync(process.argv[2]||'Crash-Roulette.html','utf8');
function block(start,end){
 const i=src.indexOf(start),j=src.indexOf(end,i);assert(i>=0&&j>i);return src.slice(i,j)
}
const hooks=new Map(),queue=[];
function peakLink(room,h){
 assert.equal(room,'crash-roulette-arcade35:test');
 const key=String(hooks.size+1).padStart(12,'0');
 hooks.set(key,h);
 return {key,send(to,a){queue.push([to,key,a]);return true},close(){}}
}
function deliver([to,id,payload]){hooks.get(to).receive(id,payload)}
function flush(){while(queue.length)deliver(queue.shift())}
const rrLink=new Function('peakLink',`
 const lim=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),axangle=x=>x;
 const rrCast=Array.from({length:7},(_,i)=>({name:'Bot'+i}));
 const road={lengthMeters:20000,strokes:new Map(),resetObstacles(){}},Car={pair(){}};
 ${block('const peakWire=(()=>{','})();')}})();
 ${block('function rrLink(r,room,watch,tiles){','const rrStandard=race;')}
 return rrLink
`)(peakLink);
function participant(watch=false){
 const drivers=Array.from({length:7},(_,i)=>({
  id:i+1,rank:i+1,bot:i,held:-1,heldKit:-1,kit:i%6,c:{s:700,x:0,yaw:0,gear:1,
   wheels:Array.from({length:4},()=>({pressure:235})),structure:{time:0,version:0},
   hubMask:0,damage:0,reset(s){this.s=s}}
 }));
 const r={cues:[],pickup35(kit){this.cues.push(kit)},drivers,round:1,tick:100,surface:0,warning:-1,items:[{active:true,value:3}],
  sectors:{write(){},read(){},reset(){},rebuild(){}},
  equip(d,k,animate){d.kit=k;d.anim=animate},sync22(){}};
 r.net=rrLink(r,'test',watch,{reset(){},collect(){return []}});
 return r
}
const host=participant(),remote=participant(),watch=participant(true);
for(const [a,h] of hooks)for(const b of hooks.keys())if(a!==b)h.up(b);
flush();
function frame(){
 host.contactTick=++host.tick;assert.equal(host.net.tick(),true);flush()
}
const d=host.drivers[1];
d.held=5;d.heldKit=0;
frame();
assert.equal(remote.net.host,false);
assert.equal(remote.local.id,2);
assert.equal(watch.local,null);
assert.equal(remote.local.held,5);
assert.equal(remote.local.heldKit,0);
assert.equal(watch.drivers[1].heldKit,0);
assert.deepEqual(remote.cues,[]);assert.deepEqual(watch.cues,[]);
// Discard the first E packet. The next input has the same pickup token.
remote.local.useKit=true;
remote.net.tick();
const first=queue.shift();
remote.net.tick();
const retry=queue.shift();deliver(retry);
assert.equal(d.useKit,true);
// Mimic the one authority step and immediate pickup of another identical kit.
host.equip(d,d.heldKit,true);d.useKit=false;d.heldKit=0;
deliver(first);deliver(retry);
assert.equal(d.useKit,false);
remote.net.tick();remote.net.tick();
const late=queue.shift();
frame();deliver(late);
assert.equal(d.useKit,false);
assert.equal(remote.local.kit,0);assert.equal(remote.local.anim,true);
assert.equal(watch.drivers[1].kit,0);
remote.net.tick();remote.net.tick();flush();
assert.equal(d.useKit,false);
assert.deepEqual(remote.cues,[true]);assert.deepEqual(watch.cues,[]);
// Q and E still work if their first shared packet is lost.
remote.local.use=remote.local.useKit=true;
remote.net.tick();const lost=queue.shift();
remote.net.tick();remote.net.tick();flush();
assert.equal(d.use,true);assert.equal(d.useKit,true);
d.use=false;d.picked35=++host.tick;
deliver(lost);
remote.net.tick();remote.net.tick();flush();
assert.equal(d.use,false);
d.held=d.heldKit=-1;d.use=d.useKit=false;
frame();
assert.equal(remote.local.held,-1);assert.equal(remote.local.heldKit,-1);
assert.equal(watch.drivers[1].heldKit,-1);
assert.deepEqual(remote.cues,[true]);assert.deepEqual(watch.cues,[]);
// Both banks stay with the client's car when it takes over authority.
d.heldKit=5;d.held=0;host.drivers[0].heldKit=3;host.tick=262142;
host.author=2;host.drivers[2].heldKit=4;host.drivers[2].kitReady34=host.tick+40;
frame();
assert.deepEqual(remote.cues,[true,false,true]);assert.deepEqual(watch.cues,[]);
const own=remote.local;
assert.equal(own.heldKit,5);assert.equal(own.held,0);
assert.equal(remote.drivers[0].heldKit,3);
const [firstId,secondId]=hooks.keys();
hooks.get(secondId).down(firstId);
assert.equal(remote.net.host,true);assert.equal(remote.local,own);
assert.equal(own.id,1);assert.equal(own.heldKit,5);assert.equal(own.held,0);
assert.equal(remote.drivers[1].heldKit,-1);assert.equal(remote.drivers[1].bot,1);
assert.equal(remote.author,1);assert.equal(remote.drivers[2].heldKit,4);
assert.equal(remote.drivers[2].kitReady34,host.drivers[2].kitReady34);

// Rebuild a three-driver race. One client crosses, another is still racing.
hooks.clear();
const main=participant(),winner=participant(),runner=participant();
for(const [a,h] of hooks)for(const b of hooks.keys())if(a!==b)h.up(b);
flush();
function publish(r){
 r.contactTick=++r.tick;assert.equal(r.net.tick(),true);flush()
}
const finished=main.drivers[1],racing=main.drivers[2];
for(const car of [finished,racing]){car.held=0;car.heldKit=3}
publish(main);
// The driver's final packet has throttle, shift, recover and both powers.
winner.local.use=winner.local.useKit=winner.local.recover=true;
winner.net.tick({throttle:1,steer:-1,shift:1});
const delayed=queue.shift();
finished.done=true;
deliver(delayed);
assert(!finished.use&&!finished.useKit&&!finished.recover);
winner.local.use=winner.local.useKit=winner.local.recover=true;
publish(main);
assert.equal(finished.remote,null);
assert(winner.local.done&&!winner.local.use&&!winner.local.useKit&&!winner.local.recover);
assert.equal(winner.local.held,-1);assert.equal(winner.local.heldKit,-1);
winner.local.use=winner.local.useKit=winner.local.recover=true;
winner.net.tick({throttle:1,steer:-1,shift:1});
assert(!winner.local.use&&!winner.local.useKit&&!winner.local.recover);
assert.equal(queue.length,0);
runner.local.use=true;runner.net.tick({throttle:.85});flush();
assert.equal(racing.use,true);
main.author=3;racing.use=false;
publish(main);
assert.equal(racing.remote.throttle,.85);assert.equal(winner.warning,-1);
// A finished peer can host the world while its own car is out of control.
hooks.get(secondId).down(firstId);
hooks.get([...hooks.keys()][2]).down(firstId);
assert.equal(winner.net.host,true);assert.equal(winner.local.done,true);
assert.equal(winner.author,3);
publish(winner);
runner.local.use=runner.local.useKit=true;runner.net.tick({throttle:.75});flush();
assert(winner.drivers[2].use&&winner.drivers[2].useKit);
publish(winner);
assert.equal(winner.drivers[2].remote.throttle,.75);
assert(winner.local.done&&!winner.local.use&&!winner.local.useKit);
// A packet from the preceding heat must not take over the fresh start.
runner.local.use=true;runner.net.tick({throttle:1});
const old=queue.shift();
const slot=winner.drivers[2];slot.use=slot.useKit=false;
winner.again=7;
deliver(old);
assert(!slot.use&&!slot.useKit);
publish(winner);
assert.equal(slot.remote,null);
assert(!runner.local.done&&runner.again);
assert.equal(runner.local.held,-1);assert.equal(runner.local.heldKit,-1);
runner.local.use=runner.local.useKit=true;
runner.net.tick({steer:.85,throttle:1});
assert.equal(queue.length,0);
winner.round++;winner.tick=-360;winner.again=0;
publish(winner);deliver(old);
assert(!slot.use&&!slot.useKit);
publish(winner);assert.equal(slot.remote.throttle,0);
console.log('PASS: room handshake, both banks, spectator, lost/duplicate Q and E, same-kit refill, simultaneous Q/E, finish lock, late packets, ongoing race and host migration.');
