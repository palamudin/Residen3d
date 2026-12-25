// Exercise the independently packed browser worker in a trusted build.
// Validate the real transfer list with structuredClone. One full world
// may use about a gigabyte of memory, so this runs independently.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib');
const html=fs.readFileSync(process.argv[2]||__dirname+'/../Pikes-Peak-Residen3d.html','utf8');
const packed=JSON.parse(html.split('const packed=')[1].split('\n')[0].replace(/;$/,''));
const code=z.gunzipSync(Buffer.from(packed.terrainSource,'base64')).toString('utf8');
let fromTerrain;
new Function('postMessage','let onmessage;\n'+code+'\nonmessage()')((data,transfer)=>{
 assert(transfer.includes(data.geology[0].buf.buffer));
 fromTerrain=structuredClone(data,{transfer}).geology[0].buf;
});
assert(fromTerrain.byteLength===99041*18);
const lite=new Function('let onmessage;\n'+code+'\nreturn worldData(false,true).geology[0].buf')();
assert(Buffer.from(fromTerrain).equals(Buffer.from(lite)));
console.log(fromTerrain.byteLength/18,'colliders transferred. Full and Lite terrain workers match.');
const data=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('/* Virek 218 HT15 hillclimb edition.'));
const {road,worldData}=new Function('terrainWorker',data+';return {road,worldData}')(true);
const table=worldData(false,true).geology[0].buf;
assert(Buffer.from(fromTerrain).equals(Buffer.from(table)));
road.bindRocks(table);
const all=road.rocksNear(0,0,14000,[]);
assert.equal(all.length,99041);
for(const rock of all){
 assert(rock.h>0&&rock.a>0&&rock.b>0&&Number.isFinite(rock.x+rock.y+rock.z));
}
for(let i=0;i<all.length;i+=787){
 const o=all[i],near=road.rocksNear(o.x+o.R*.9999,o.z,0,[]);
 assert(near.some(t=>t.x===o.x&&t.y===o.y&&t.z===o.z),'missing tile edge');
}
console.log('Authority matches the worker. All radii positive and broad phase preserved extreme side samples.');
