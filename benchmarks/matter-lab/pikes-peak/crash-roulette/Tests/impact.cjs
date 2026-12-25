// Force only the initial poses. Everything after the start runs in the actual
// room authority. Inspect the packets a remote client and late driver receive.
const assert=require('node:assert/strict'),fs=require('node:fs');
const js=fs.readFileSync(process.argv[2],'utf8').split('<script>')[1].split('</script>')[0];
const text=js.slice(js.indexOf('// PEAK WORLD BEGIN'),js.indexOf('// PEAK WORLD END'))+'\n'+js.slice(js.indexOf('function pineRecipes(){'),js.indexOf('// Build the needle field'));
let events=[],last;
const {room,wire,Car}=new Function('send',text+';return {room:peakRoom(send),wire:peakWire,Car}')((key,data)=>{
 if(typeof data==='string')events.push([key,JSON.parse(data)]);else if(data[0]===83)last=new Float32Array(data.buffer)
});
for(const [i,sign] of [[1,1],[2,-1]]){
 room.accept(i,{t:'join',v:8,name:'Driver '+i,s:688});
 const m=room.members.get(i),c=m.c;
 c.reset(688-sign*6,sign);c.speed=c.longSpeed=22;c.gear=3;c.settle(false);c.rigid=new Car.Body(c);m.running=true
}
for(let j=0;j<48;j++)room.step();
const hits=events.filter(([,o])=>o.t==='hit');
assert(hits.length>0);assert(hits[0][1].v>32);
const observed=[];
wire.read(last,v=>{assert(v.damage>.01);observed.push([v.id, v.damage,v.speed])});
assert.equal(observed.length,2);
const before=events.filter(a=>a[1].t==='dent').map(a=>a[1]);
assert(before.length>=2);
room.accept(3,{t:'join',v:8,name:'Observer'});
const seen=events.filter(a=>a[0]===3&&a[1].t==='dent').map(a=>a[1]);
for(const p of [1,2]){
 const actual=room.members.get(p).c;
 const peer=new Car();
 const relevant=m=>m.list[0][0]===p;
 assert.deepEqual(before.filter(relevant),seen.filter(relevant));
 for(const m of seen.filter(relevant)){
  for(const [id,gen,kind,pt,j,n] of m.list){peer.hitKind=kind;peer.dent(pt,j,n)}
  if(peer.structure.dirty)peer.structure.flush()
 }
 assert(peer.structure.version>0);
 const err=Math.max(...actual.structure.delta.map((x,i)=>Math.abs(x-peer.structure.delta[i])));
 console.log('late driver',p,'max absolute deformation error, m',err);
 assert(err<.002);
}
console.log(hits.length,'impacts, first closing speed',hits[0][1].v,'m/s. States',observed);
console.log('PASS. Shared damage packets and late-join structure replay.');
