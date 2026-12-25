// Node 22+; only use a trusted release. Runs the real solver and storage helpers.
const fs=require('node:fs'),A=require('node:assert/strict');
const src=fs.readFileSync(process.argv[2]||'Pikes-Peak-Surface-07.html','utf8');
const sim=src.slice(src.lastIndexOf('const ROUTE_NOTE ='),src.indexOf('// The demo only commands pedals'));
const mem=src.slice(src.lastIndexOf('function packRuts(bytes)'),src.indexOf('// Wheel-scale relief ring.'));
const make=()=>new Function('globalThis',sim+';'+mem+';return {Car:globalThis.Car,road,coating,imprint,rdata,markRange,pendingPages,bedResidue,tiles:peakTiles(),memory:createMemory(()=>{})}')({});
const host=make(),guest=make();
let known=new Map(),calls=0,total=0,bank=0,gravel=true,t=688;
const set=(m,g)=>{bank=m;gravel=g;for(const p of [host,guest])p.coating.set(m)};
function send(k=known,cap=16384){
 const packets=host.tiles.collect(t,bank,gravel,k,cap);
 calls++;
 const bytes=packets.reduce((n,p)=>n+p.byteLength,0);total+=bytes;
 A(bytes<=cap);
 for(const p of packets)A(guest.tiles.receive(p));
 return packets
}
function press(p,at=t,back=false){
 const c=new p.Car();c.reset(at);c.prevS=at+(back?.22:-.22);c.prevX=c.x;c.prevYaw=c.yaw;c.settle(gravel);
 c.wheels.forEach(w=>w.load=3300);
 p.coating.mark(c,gravel);
 if(gravel&&bank<=1)p.imprint(c,1/120);
}
let samples=0;
function match(at=t,r=57){
 for(let j=Math.floor(at*12)-r;j<at*12+r;j++){
  if(gravel){
   const i=(j+48)*512;
   A(Buffer.compare(host.rdata.subarray(i,i+512),guest.rdata.subarray(i,i+512))===0,'gravel row '+j);samples+=512
  }
  if(bank)for(let i=-126;i<127;i++){
   A.equal(guest.coating.sample(j/12,i/20,gravel),host.coating.sample(j/12,i/20,gravel),'layer '+bank+' row '+j);samples++
  }
 }
}
set(1,true);press(guest);
const base=guest.rdata.slice(8250*512,8350*512),residue=guest.bedResidue.slice(),wet=guest.coating.page(3,1032).bytes.slice(),pending=[...guest.pendingPages];
A(base.some(v=>v!==128)&&wet.some(v=>v!==128));
guest.tiles.enter(guest.memory);guest.memory.clear();guest.memory.backup();A.equal(guest.pendingPages.size,0);
match();
let old,next;
for(const [m,g] of [[0,true],[1,true],[1,false],[2,false],[2,true],[3,false],[3,true],[4,false],[4,true],[5,false],[5,true],[6,false],[6,true]]){
 set(m,g);press(host);
 const first=send();A(first.length===1);match();
 press(host,t,true);const second=send();A(second.length===1);match();
 A(guest.tiles.receive(first[0]));match();
 A(guest.tiles.receive(second[0]));match();
 A(!guest.tiles.receive(second[0].subarray(0,second[0].length-1)));match();
 if(m===3&&!g){old=first[0];next=second[0]}
}
set(1,true);for(let i=0;i<15*120;i++)host.coating.tick(1/120);
A(send().length===1);match();
A.equal(guest.pendingPages.size,0);
guest.tiles.leave(guest.memory);A.equal(guest.coating.mode,1);
A.deepEqual(base,guest.rdata.subarray(8250*512,8350*512));A.deepEqual(residue,guest.bedResidue);
A.deepEqual(wet,guest.coating.page(3,1032).bytes);A.deepEqual(pending,[...guest.pendingPages]);
A(!guest.tiles.receive(old));
guest.tiles.enter(guest.memory);set(3,false);A(guest.tiles.receive(next));A(guest.tiles.receive(old));match();
guest.tiles.reset();known=new Map();set(1,true);
for(let i=0;i<145;i++)press(host,t+i*.34);
const lateBefore=total;for(let i=0;i<25;i++)send(known,4096);
match(t+24,348);
console.log('Late join, 58 m window, 4 KiB cap, bytes',total-lateBefore);
const start=total;
for(let i=0;i<240;i++){
 t+=.24;press(host);host.coating.tick(1/120);
 if(i%6===5)send()
}
match(t-20,420);
const hot=(total-start)/2;
t+=510;press(host);A(host.tiles.collect(t,bank,gravel,known,16384).length===1);
for(let i=0;i<145;i++)send();
match();
set(0,true);
const row=Math.floor(t*12/8)+6;
host.rdata.fill(168,row*4096,row*4096+4096);host.markRange(row*8,row*8+7);
A.equal(send(known,1024).length,0);A(send().length===1);match();
host.tiles.reset();send();match();
console.log({calls,total,samples,steadyBytesPerSecond:hot});
console.log('PASS. Late join, reverse, duplicate, out-of-order, truncation, lost bundle audit, raw fallback, rain clear, solo restore.');
