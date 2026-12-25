'use strict';
// Evaluate only assets and solver sections of a trusted packed release in Node.
const fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib'),path=require('node:path');
const [game,out]=process.argv.slice(2);
const h=fs.readFileSync(game,'utf8');
const sim=h.slice(h.lastIndexOf('const ROUTE_NOTE ='),h.indexOf('// The demo only commands pedals'));
const camera=h.slice(h.indexOf('const crashViews='),h.indexOf('function wakeScissor('));
const asset=z.gunzipSync(Buffer.from(h.match(/"car":\s*"([^"]+)"/)[1],'base64'));
const setup=h.slice(h.indexOf('let driveCarBytes;'),h.indexOf('// Build each aggregate plane'));
const {Car,road,mesh,skinList,skinMatrices,glassAtlas}=new Function('asset','globalThis',setup+'driveCarBytes=restoreBody(asset);'+sim+'\n'+camera+'\nreturn {Car:globalThis.Car,road,mesh:createBodyMesh(true),skinList,skinMatrices,glassAtlas}')(asset,{});
function write(file,data){fs.writeFileSync(path.join(out,file),data)}
write('vertices',mesh.base);write('indices',mesh.detail||mesh.indices);
const spec=JSON.parse(h.match(/const spec=(\[\[0,0,4,2\].*?\]\]);/)[1]);
const data=[];
for(let k=0;k<=6;k++){
 const [tyre,susp,engine,gearbox]=spec[k]||spec[0],c=new Car();
 c.reset(688);c.tyreChoice=tyre;c.suspensionChoice=susp;c.engine=engine;c.box=gearbox;c.rrKit=k===6?undefined:k;
 c.settle(false);c.refit();
 const span=mesh.aero?.[k]||new Uint32Array();
 assert(span.length%3===0);
 write('extra'+k,new Uint32Array(span));
 data.push({k,tyre:c.kit.id,radius:c.kit.radius,lift:c.kit.lift,wide:h.includes("c.rrKit===3?.059")||h.includes("k===3?.85"),faces:span.length/3});
}
write('geometry.json',JSON.stringify(data));
console.info(mesh.base.length/10,'vertices,',(mesh.detail||mesh.indices).length/3,'triangles +',data.map(e=>e.faces));

// Optional inspection fixture. Keep this path out of normal kit previews.
// The actual game rig is evaluated in the panel kernels in impact.py.
if(process.argv[4]==='--impact'){
 const {plant}=require('../local-impact.cjs');
 const cases=process.argv.slice(5);
 write('rows',mesh.data);write('source',mesh.source);write('split',skinList(mesh.data,mesh.source));
 // Reuse the exact bent knuckle, crease and contact patch fields. As on a
 // peer, detached parts stay out of frame. Their torn attachments remain.
 const upload=h.slice(h.indexOf(' function uploadCorners('),h.indexOf(' function peerBlock('));
 const pack=Function('c','b','corners',`
   const altered=new WeakSet(), q={writeBuffer(){}},hubOffset=0;
   ${upload}
   uploadCorners(c,b,{});
 `);
 const summary=[];
 for(const name of cases){
  const {car:c}=plant(Car,road,name);
  const cage=c.structure;cage.flush();assert(cage.version);
  const frame=new Float32Array(408),corners=frame.subarray(344);
  const shifts=new Float32Array(cage.delta.length+9);
  shifts.set(cage.delta);shifts[cage.delta.length]=cage.roofSet||0;
  shifts.set(cage.glass,cage.delta.length+1);
  write('shifts-'+name,shifts);
  write('parts-'+name,skinMatrices(c,null,0,true,true));
  write('cracks-'+name,glassAtlas.refresh(cage)?.pixels||new Uint8Array(2048*2048));
  for(let i=0;i<4;i++){
   const w=c.wheels[i];
   frame.set([w.angle,w.steer,w.compression,w.set+(c.rrKit===3?.059*Math.sign(w.x):0)],84+i*4);
   frame.set(cage.hubs.subarray(i*3,i*3+3),116+i*4);
   frame[119+i*4]=w.spin??0;frame[172+i]=Math.max(0,w.load??3250);
  }
  pack(c,frame,corners);
  write('uniform-'+name,frame);
  summary.push({name,k:c.rrKit??6,tyre:c.kit.id,lift:c.kit.lift,
    rails:[98,6].map(i=>Math.hypot(...cage.delta.subarray(i*3,i*3+3))),
    attached:c.wheels.filter((w,i)=>!w.lost&&!(c.hubMask&(1<<i))).length,
    off:c.hubMask||0,shell:c.partMask||0});
 }
 write('impact.json',JSON.stringify(summary));
 console.log(summary);
}
