'use strict';
const js=require('node:fs').readFileSync(process.argv[2]||'mp/Pikes-Peak-Residen3d.html','utf8').split('<script>')[1].split('</script>')[0];
const src=js.slice(js.indexOf('// PEAK WORLD BEGIN'),js.indexOf('// PEAK WORLD END'))+'\n'+js.slice(js.indexOf('function pineRecipes(){'),js.indexOf('// Build the needle field'));
const assert=require('node:assert/strict'),messages=[],snaps=[],tiles=[];
let bytes=0;
function send(k,v){if(typeof v==='string')messages.push([k,JSON.parse(v)]);
 else if(v[0]===83)snaps.push(v);else if(v[0]===84){tiles.push(v);bytes+=v.byteLength}else throw Error('packet type')}
const now=performance.now();
const {r,w,coating}=new Function('send',src+'\nreturn {r:peakRoom(send),w:peakWire,coating}')(send);
console.log('ready ms',performance.now()-now);
const add=n=>r.accept('d'+n,{t:'join',name:'Player'+n,v:8,mode:3,s:688});
add(1);add(2);
let [p,b]=[...r.members.values()];assert.equal(p.c.s,b.c.s);assert.notEqual(p.c.x,b.c.x);
let cmd=(p,n,x=0,gas=1)=>r.accept(p.key,{t:'i',g:p.gen,n,v:Array(Math.min(n,4)).fill([x,gas,0,4,0])});
function ticks(n){for(let j=0;j<n;j++)r.step()}
for(let i=2;i<=300;i+=2){if(i!==100)cmd(p,i);cmd(b,i,0,.40);ticks(2)}
console.log('lead',p.c.s,'second',b.c.s,'spares',p.recovered,'predicted',p.guessed,'data',bytes);
assert.equal(p.recovered,2);assert.equal(p.guessed,0);
assert(p.c.s>692&&p.c.s>b.c.s&&bytes>0);
for(const s of snaps)w.read(new Float32Array(s.buffer),c=>assert(Number.isFinite(c.s+c.yaw+c.wheels[2].angle)));
r.accept(b.key,{t:'surface',mode:4,base:true});assert.equal(coating.mode,3);
r.accept(p.key,{t:'surface',mode:4,base:true});
for(let i=302;i<=344;i+=2){if(i!==310&&i!==312&&i!==314)cmd(p,i);ticks(2)}
assert.equal(coating.mode,4);assert.equal(p.guessed,4);
r.accept(p.key,{t:'start',meters:500,s:688,dir:1});assert.equal(p.c.s,688);
add(3);assert.equal(r.members.size,2);ticks(360);assert.equal(p.c.speed,0);
for(let i=2;i<=240;i+=2){cmd(p,i);ticks(2)}
assert(p.c.s>688);
r.accept(p.key,{t:'open'});for(let i=3;i<=8;i++)add(i);
assert.equal(r.members.size,8);ticks(12);
r.accept(p.key,{t:'start',meters:500,s:1000,dir:-1});
ticks(480);const from=new Map([...r.members.values()].map(o=>[o,o.c.s]));let begin=performance.now();
for(let j=2;j<=420;j+=2){for(const o of r.members.values())cmd(o,j,0,.9);ticks(2)}
console.log('8 cars, 420 ticks',performance.now()-begin,'ms, packets',snaps.length,'tiles',tiles.length);
// Rows start at 1000, 1006.6, 1013.2 and 1019.8 m. Check every
// driver's progress from its own grid slot and then the common line.
for(const o of r.members.values())assert(from.get(o)-o.c.s>20);
for(let j=422;j<=444;j+=2){for(const o of r.members.values())cmd(o,j,0,.9);ticks(2)}
for(const o of r.members.values())assert(o.c.s<994);
// A departure beyond a timed finish cannot win by its frozen anchor.
// Hold the car still for this test of just the authority's finish rule.
Object.assign(p.c,{s:499,off:true,runout:510,x:267,step(){}});
ticks(1);assert.equal(p.result,0);
r.snapshot(p.key);
const floats=new Float32Array(snaps.at(-1).buffer);
assert.equal(floats.length,8+8*99);
let anchor;
w.read(floats,v=>{if(v.id===p.id)anchor=v});
assert.equal(anchor.off,true);assert.equal(anchor.runout,510);assert.equal(anchor.s,499);
const old=floats.slice();
old[18+w.fields.indexOf('off')]=1; // legacy crashSide, with a heading float
w.read(old,v=>{if(v.id===p.id){assert.equal(v.off,false);assert.equal(v.runout,0)}});
Object.assign(p.c,{off:false,runout:0,x:0});
ticks(1);assert(p.result>0);
r.drop(p.key);r.accept(b.key,{t:'open'});
r.accept('d9',{t:'join',name:'Player9',v:8,fit:48});assert.equal(r.members.size,8);
const n=r.members.get('d9'),c=n.c;
assert.deepEqual([c.tyreChoice,c.suspensionChoice,c.kit.id],[7,3,7]);
r.accept(n.key,{t:'pause',on:true});
for(const fit of [-1,100,1.5,'0',null])r.accept(n.key,{t:'fit',fit});
assert.equal(w.setup(c),48);
const wheel=c.wheels[0];wheel.pressure=130;
n.pad=6;
for(let i=1;i<=100;i++){
 const fit=i%100;
 r.accept(n.key,{t:'fit',fit});r.snapshot(n.key);
 let found=false;
 w.read(new Float32Array(snaps.at(-1).buffer),v=>{
  if(v.id!==n.id)return;
  found=true;
  assert.equal(v.pad,6);assert.equal(v.fit,fit);
  assert.equal(v.wheels[0].pressure-v.wheels[0].heldLoss,c.kit.kPa-65);
  assert.equal(v.wheels[0].pressure,wheel.pressure);
  assert.equal(v.wheels[0].heldLoss,wheel.heldLoss||0)
 });
 assert(found)
}
r.accept(n.key,{t:'fit',fit:48});assert.equal(wheel.pressure,130);
r.accept(n.key,{t:'recover'});assert.equal(w.setup(c),48);
assert.equal(c.wheels[0].pressure,195);
// Check each layer, plus two control edges in a single physics tick.
for(let mode=0;mode<7;mode++)for(const base of [false,true]){
 r.accept(b.key,{t:'surface',mode,base});ticks(1);r.snapshot(b.key);
 const frame=new Float32Array(snaps.at(-1).buffer);
 assert.equal(coating.mode,mode);assert.equal(frame[2],mode);assert.equal(frame[3],+base);
}
r.accept(b.key,{t:'surface',mode:4,base:true});
r.accept(b.key,{t:'surface',mode:4,base:false});ticks(1);r.snapshot(b.key);
assert.deepEqual(Array.from(new Float32Array(snaps.at(-1).buffer).slice(2,4)),[4,0]);
console.log('room simulation OK')
