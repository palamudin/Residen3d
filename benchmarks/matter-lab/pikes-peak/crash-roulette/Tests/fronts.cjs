// Execute the release through its race loop. Only browser and GPU calls are mocked.
const fs=require('node:fs'),path=require('node:path');
process.argv[2]??=path.join(__dirname,'../Pikes-Peak-Residen3d.html');
process.argv[3]='?roulette=watch';
const shared=fs.readFileSync(path.join(__dirname,'Renderer/draw.cjs'),'utf8').split('(async()=>{\n await (0,eval)(js);')[0];
async function test(){
 const app=js.replace(' function frame(now){','globalThis.lab={rr,road,at,coating}; function frame(now){')
  .replace('  if(pulse){\n   q.writeBuffer(constants','  lab.wave=pulse?.slice();if(pulse){\n   q.writeBuffer(constants')
  .replace('peel(pass,fx,slot,fire){','peel(pass,fx,slot,fire){lab.draws++;')
  .replace('     pass.draw(6,n,0,offset);','     lab.sheets.add(offset);pass.draw(6,n,0,offset);');
 await (0,eval)(app);await clean();
 const {rr:r,at,road}=lab;
 lab.draws=0;lab.sheets=new Set;
 await step(32,125);assert(r.time>0);assert(r.view&&r.active);
 const initiator=r.drivers.find(d=>d.c!==frameCar);
 const pos=at(road(initiator.c.s),initiator.c.x);
 r.author=initiator.id;r.switchTo(4);
 for(const d of r.drivers)r.equip(d,(d.kit+1)%6);
 await step(1,20);const first=lab.wave;
 assert(first&&first.length===20&&first.every(Number.isFinite));
 assert(Math.hypot(...pos.map((q,i)=>q-first[i]))<.002);
 assert(first[3]>=1&&first[3]<2);
 assert(lab.sheets.has(98304)&&lab.sheets.has(0));
 assert(lab.draws>=2&&gpuSlots.some(a=>a.peel));
 r.director.shot(1);await step(3,32);
 assert.deepEqual(first.slice(0,3),lab.wave.slice(0,3));assert(lab.wave[3]>first[3]);
 const second=r.drivers.find(d=>d.id!==initiator.id);
 r.author=second.id;r.switchTo(1);await step(2,33);
 assert.equal(lab.wave[8],3);assert(lab.wave[11]>1);
 assert(lab.wave[7]>lab.wave[3]);assert.deepEqual(first.slice(0,3),lab.wave.slice(4,7));
 assert(lab.sheets.has(32768));
 for(const item of r.items)item.active=false;
 r.expiry=0;r.warning=-1;r.lockUntil=1000;
 await step(62,120);
 assert(!lab.wave||!lab.wave[3]);assert(gpuSlots.every(a=>!a.peel));
 assert(!failures.length);
 console.log('PASS. Remote origin, camera cut, snow burst, overlapping gravel, kit transition and expiry.');
}
eval(shared+'\n('+test.toString()+')().then(()=>process.exit(0),e=>{console.error(e.stack||e);process.exit(1)})')
