// node grass-test.cjs — exercise the terrain worker's entire route once.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const code=['route','dem','world'].map(name=>
 fs.readFileSync(path.join(__dirname,'source',name+'.js'),'utf8')).join('\n');
const {worldData,nearest}=new Function('terrainWorker',code+
 ';return {worldData,nearest}')(true);
const {blocks}=worldData();
const count=new Uint32Array(10);
let bytes=0,low=0,tall=0,alpine=0,short=0;
for(const cell of blocks){
 const a=cell.buf;
 assert(a instanceof Float32Array&&a.length>0&&a.length%8===0);
 bytes+=a.byteLength;
 for(let i=0;i<a.length;i+=8){
  const x=a[i],y=a[i+1],z=a[i+2],h=a[i+3],species=Math.floor(a[i+6]);
  assert(species>=4&&species<=9);
  count[species]++;
  assert(h>0&&Number.isFinite(a[i+7]));
  assert(a[i+4]>=0&&a[i+4]<=1&&a[i+5]>=0&&a[i+5]<=1);
  // All six vertices must remain inside the cell with the fan fully
  // spread and bent by wind. Include both ground and crown heights.
  const dy=Math.max(Math.abs(y-cell.y),Math.abs(y+h-cell.y));
  const extent=species===9?Math.hypot(.84,.84*4*(a[i+6]-9.5))+.3*h:h;
  assert(Math.hypot(x-cell.x,dy,z-cell.z)+extent<=cell.r);
  if(i===0||a[i-8]!==x||a[i-6]!==z){
   const d=nearest(x,z)[0];
   assert(d>=5.42,'Vegetation in the driving corridor');
   if(species===8)assert(d>=8.24,'Sapling on the shoulder');
  }
  if(y<3300){low++;tall+=h}
  if(y>3840){alpine++;short+=h;assert(species===5||species===7,'Woody growth above alpine zone')}
 }
}
for(let k=4;k<=9;k++)assert(count[k]>0,'Missing ground cover type '+k);
assert(low>alpine&&alpine>0&&tall/low>short/alpine);
console.log({cells:blocks.length,bytes,grasses:count[4],sedges:count[5],
 shrubs:count[6],flowers:count[7],saplings:count[8],grassStrips:count[9]});
