'use strict';
// Evaluate only assets and solver sections of a trusted packed release in Node.
const fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib'),path=require('node:path');
const [game,out]=process.argv.slice(2);
const h=fs.readFileSync(game,'utf8');
const sim=h.slice(h.lastIndexOf('const ROUTE_NOTE ='),h.indexOf('// The demo only commands pedals'));
const camera=h.slice(h.indexOf('const crashViews='),h.indexOf('function wakeScissor('));
const asset=z.gunzipSync(Buffer.from(h.match(/"car":\s*"([^"]+)"/)[1],'base64'));
const setup=h.slice(h.indexOf('let driveCarBytes;'),h.indexOf('// Build each aggregate plane'));
const {Car,road,mesh}=new Function('asset','globalThis',setup+'driveCarBytes=restoreBody(asset);'+sim+'\n'+camera+'\nreturn {Car:globalThis.Car,road,mesh:createBodyMesh(true)}')(asset,{});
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
