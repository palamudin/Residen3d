'use strict';
// Run on a trusted game build. A deterministic transport schedules concurrent
// contacts before any client can see another player's writes.
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const read=f=>fs.readFileSync([path.join(__dirname,f),path.join(__dirname,'..','Source','mp',f)].find(fs.existsSync),'utf8');
const source=process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):read('Pikes-Peak-Residen3d.html');
const sim=source.slice(source.lastIndexOf('const ROUTE_NOTE ='),source.indexOf('// The demo only commands pedals'));
const turn=source.slice(source.lastIndexOf('function turnAtRoadEnd('),source.indexOf('\n}',source.lastIndexOf('function turnAtRoadEnd('))+2);
const shippedWire=source.slice(source.indexOf('const peakWire=(()=>{'),source.indexOf('// One independent instance per room.'));
const shippedMesh=source.slice(source.indexOf('function peakMesh(room,options={})'),source.indexOf('// The default button always opens a free drive.'));
const runtime=new Function('globalThis','peakLink','performance','Date','setInterval','clearInterval',sim+';'+turn+';'+shippedWire+';'+shippedMesh+`
const Car=globalThis.Car,car=new Car(),dt=1/120;
let gravel=false,paused=false,client;
function changeLayer(mode,g){
 if(client?.change(mode,g))return;
 gravel=g;coating.set(mode);car.settle(g)
}
client=peakMesh('test',{name:'Driver'});
function place(s=688,x=0,v=22){
 car.reset(s);car.x=x;car.speed=v;car.settle(gravel);car.rigid=new Car.Body(car)
}
function drive(n){
 for(let j=0;j<n;j++)client.step({steer:0,brake:0,throttle:.35,auto:true,shift:0})
}
function strip(bank,center=688){
 const bytes=[];
 for(let r=Math.floor(center*1.5)-10;r<=Math.floor(center*1.5)+24;r++){
  if(bank===1)bytes.push(rdata.subarray((r+6)*4096,(r+7)*4096));
  else bytes.push(coating.page(bank,r)?.bytes.subarray((r&3)*2048,((r&3)+1)*2048)||new Uint8Array(2048).fill(128))
 }
 return Buffer.concat(bytes)
}
return {car,client,place,drive,strip,coating,road,rivals:globalThis.peakRivals,
 fit(t,s){car.tyreChoice=t;car.suspensionChoice=s;car.settle(gravel)},
 get bank(){return coating.mode*2+Number(gravel)},pause(v){paused=v}}
`);
const queue=[],all=new Map(),stats={packets:0,bytes:0,max:0};
let clock=10000,block=false;
function join(k){
 const key=k.toString(16).padStart(12,'0');let hooks;
 const client=runtime({},(_,h)=>{
  hooks=h;
  return {key,close(){for(const p of all.values())p.hooks.down(key);all.delete(key)},
   send(to,data){
    if(block&&typeof data!=='string'&&data[0]===82)return false;
    const n=data.length;stats.bytes+=n;stats.packets++;stats.max=Math.max(n,stats.max);
    A(n<=16384);queue.push([key,to,data]);return true
   }}
 },{now:()=>clock},{now:()=>clock},()=>0,()=>{});
 client.hooks=hooks;client.place(688,0,0);
 for(const [id,p] of all){p.hooks.up(key);hooks.up(id)}
 all.set(key,client);return client
}
function send(){
 while(queue.length){
  const [source,dest,packet]=queue.shift();all.get(dest)?.hooks.receive(source,packet)
 }
}
function show(ms=60){clock+=ms;for(const p of all.values())p.client.show(clock,ms/1000)}
function flush(n=6){while(n--){show();send()}}
function match(b,s=688,allowEmpty=false){
 const rows=Array.from(all.values(),x=>x.strip(b,s));
 if(!allowEmpty)A(rows[0].some(v=>v!==128),'bank '+b+' missing marks');
 for(const r of rows)A.equal(Buffer.compare(rows[0],r),0,'different road for bank '+b);
 return rows[0]
}
function season(bank){for(const p of all.values())A.equal(p.bank,bank)}
const a=join(1),b=join(2),c=join(3);
flush();season(0);
for(const p of all.values()){
 A.equal(p.client.count,3);A.equal(p.rivals.length,0);
 A.equal(new Set(p.client.drivers.map(c=>c.netId)).size,3)
}
// A dry brake trace is a zero-index layer. Send it while the other cars
// remain stationary, then check that a late join receives it as well.
a.place(688,0,29);
for(let j=0;j<44;j++)a.client.step({steer:0,brake:1,throttle:0,auto:true,shift:0});
flush();const brakePrint=Buffer.from(match(0));
A(brakePrint.some(v=>v>178));A(brakePrint.every(v=>v>=128));
console.log('Shared asphalt braking cells',brakePrint.filter(v=>v>128).length);
// Concurrent requests resolve by logical clock then key. An identical
// physical strip can retain completely different pressure in other banks.
a.client.change(2,true);b.client.change(6,true);c.client.change(5,false);
flush();season(10);
for(const p of all.values())p.place(688,0);
a.drive(16);b.drive(9);c.drive(22);
const pre=[a,b,c].map(p=>p.strip(10));
const merged=Buffer.from(pre[0]);
for(const row of pre.slice(1))for(let j=0;j<row.length;j++){
 const x=row[j],u=merged[j];
 if(x>128?x>u:x<128&&u<=128&&x<u)merged[j]=x
}
show();queue.reverse();
const duplicate=queue.find(x=>x[2][0]===82);A(duplicate);
send();flush();
const pressure=match(10);
A.equal(Buffer.compare(pressure,merged),0,'three-way pointwise merge');
const [from,to,packet]=duplicate;
const target=all.get(to),traffic=target.client.roadBytes;
target.hooks.receive(from,packet.subarray(0,packet.length-1));
A.equal(target.client.roadBytes,traffic);
target.hooks.receive(from,packet);A.equal(Buffer.compare(pressure,match(10)),0);
a.place();a.drive(18);flush();
A(match(10).some((v,i)=>v>128&&v>pressure[i]),'pass over another driver must deepen a track');
const deep=match(10);
b.client.change(6,true);flush();season(13);b.place();b.drive(31);flush();match(13);
a.client.change(0,true);flush();season(1);
a.place(688,-1.2);b.place(688,0);c.place(688,1.2);
a.drive(44);b.drive(44);c.drive(44);
block=true;flush(3);block=false;flush(10);match(1);
A.equal(Buffer.compare(match(10),deep),0);
// Isolated newest peer receives every retained layer, including old writers
// after a disconnect. No dependency on the first driver remaining present.
a.client.close();flush();A.equal(c.client.count,2);A.equal(b.rivals.length,1);
b.car.wheels[0].pressure-=10;b.fit(7,8);b.pause(true);
const d=join(4);flush(16);season(1);match(1);match(10);match(13);
A.deepEqual(match(0),brakePrint);
// Late join while parked. Keep the sender's pressure loss and pins, then
// change one selector and release the other independently in a live room.
const seen=(viewer,owner)=>viewer.client.drivers.find(r=>r.netId===owner.car.netId);
for(const visitor of [d,c]){
 const r=seen(visitor,b);
 A.deepEqual([r.tyreChoice,r.suspensionChoice,r.kit.id],[7,8,7]);
 A.equal(r.kit.spring,b.car.kit.spring);A.equal(r.wheels[0].pressure,185);
 A.equal(visitor.car.kit.id,2)
}
b.fit(-1,1);flush(7);
A.equal(seen(d,b).kit.id,2);A.equal(seen(d,b).suspensionChoice,1);
A.equal(seen(d,b).wheels[0].pressure,195);
b.pause(false);b.fit(8,-1);flush(2);
A.equal(seen(d,b).kit.id,8);A.equal(seen(d,b).suspensionChoice,-1);
b.fit(-1,-1);flush(2);A.equal(seen(d,b).kit.id,2);
// Remove one pair from the mesh. Their remaining neighbour must bridge
// the independent weather and road updates, without recirculating them.
b.hooks.down(d.client.key);d.hooks.down(b.client.key);flush();
b.client.change(4,true);flush();season(9);b.place(1634);b.drive(32);flush(8);match(9,1634);
const dirt=match(9,1634);
b.client.change(4,false);flush();season(8);
A(match(8,1634,true).every(v=>v===128),'tarmac inherited mud pressure from gravel');
b.place(1634,-1.1);b.drive(32);flush(8);
const sealed=match(8,1634);
A(sealed.some(v=>v>128)&&sealed.some(v=>v<128),'tarmac must send sweeps and piled mud');
A.equal(Buffer.compare(match(9,1634),dirt),0,'tarmac marks altered gravel mud');
const idle=d.client.roadBytes;flush(8);A.equal(d.client.roadBytes,idle,'no pressure feedback');
b.hooks.up(d.client.key);d.hooks.up(b.client.key);flush(14);
const late=join(5);flush(20);season(8);
A.equal(Buffer.compare(match(8,1634),sealed),0,'late join missed tarmac mud');
A.equal(Buffer.compare(match(9,1634),dirt),0,'late join missed gravel mud');
late.client.close();flush();
b.client.change(1,false);flush();season(2);b.place();b.drive(20);
show();const rain=queue.find(x=>x[2][0]===82);A(rain);send();flush(2);
match(2);show(18000);send();flush(3);
A(match(2,688,true).every(v=>v===128));
all.get(rain[1]).hooks.receive(rain[0],rain[2]);
A(match(2,688,true).every(v=>v===128),'an expired rain packet must stay expired');
A.equal(Buffer.compare(match(8,1634),sealed),0,'rain expiry altered tarmac mud');
A.equal(Buffer.compare(match(9,1634),dirt),0,'rain expiry altered gravel mud');
console.log('Relayed tarmac and gravel mud, distinct banks, late join and rain expiry passed');
c.client.change(3,true);flush();c.place(2510,-1);c.drive(48);flush();match(7,2510);
const remote=b.rivals.find(r=>r.netId===c.car.netId);
A(remote&&Math.abs(remote.s-c.car.s)<5);
c.drive(7);flush(1);show(0);if(remote.kit)A.equal(remote.kit.name,c.car.kit.name);const prev=remote.s;show(50);A(remote.s>prev,'missing samples predicted');
show(700);const held=remote.s;show(800);A(Math.abs(remote.s-held)<.001,'bounded prediction');
send();flush();
// Coast out beyond the old 200 m rejection bound. The station is the
// departure tangent's anchor, while runout carries longitudinal travel.
c.place(19870,381,20);c.car.hubMask=9;c.car.partMask=521;
Object.assign(c.car,{off:true,runout:-413,crashing:true,lift:-82,grounded:0,roll:0,tumbleRoll:3.05});
Object.assign(c.car.rigid,{v:[6,-28,17],air:.5});
show(60);send();show(0);
A.equal(remote.off,true);A.equal(remote.s,19870);A.equal(remote.partMask,521);
A.equal(remote.hubMask,9);A.deepEqual(remote.wheels.map(w=>w.lost),[true,false,false,true]);
c.car.tumbleRoll=-3.05;show(60);send();show(0);
show(700); // let the presentation correction settle fully
A(Math.abs(remote.tumbleRoll+2.866815)<.001,'predict rotation over angular wrap');
A.equal(remote.s,19870);A(Math.abs(remote.runout-(-413+.16*17))<.001);
A(Math.abs(remote.x-(381+.16*6))<.001);A(remote.lift<-86);
const stopped=remote.runout;show(500);A(Math.abs(remote.runout-stopped)<.001);
for(const [id,to,pkt] of queue){
 if(id===c.client.key&&typeof pkt!=='string'&&pkt[0]===83){
  const f=new Float32Array(pkt.buffer,pkt.byteOffset,pkt.byteLength/4);
  f[19]=12000; // car.x, beyond the extended terrain limit
 }
}
send();show(0);A(Math.abs(remote.runout-stopped)<.001);A(remote.x<382);
c.place();Object.assign(c.car,{off:false,runout:0});flush(3);
A.equal(remote.off,false);A.equal(remote.hubMask,0);A.equal(remote.partMask,0);A.equal(remote.runout,0);A(remote.s<700);
d.client.close();c.client.close();flush();
A.equal(b.client.count,1);A.equal(b.rivals.length,0);b.client.close();
console.log('PASS · three writers on same strip, repeated pass, rain expiry, duplicate and malformed frames, backpressure, late join, departure, bounded prediction',stats)
