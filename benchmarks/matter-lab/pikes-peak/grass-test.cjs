// node grass-test.cjs — exercise the terrain worker's entire route once.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const code=['route','dem','world'].map(name=>
 fs.readFileSync(path.join(__dirname,'source',name+'.js'),'utf8')).join('\n');
const {worldData,nearest,ground}=new Function('terrainWorker',code+
 ';return {worldData,nearest,ground}')(true);
const {blocks,field}=worldData(true);
const bed=field[0].buf,header=116*204;
assert(bed instanceof Uint32Array);
let end=header,samples=0;
const spans=new Set();
for(const tile of bed.slice(0,header).sort()){
 const n=tile&63;
 spans.add(n);
 assert.equal(tile>>>6,end,'Gap or alias in the root height pages');
 end+=2*(n+1)**2;
}
assert.deepEqual([...spans].sort((a,b)=>a-b),[4,16,32]);
assert.equal(end,bed.length);
// Sample actual grid corners and interiors on each LOD, including negative coordinates.
for(let page=0;page<header;page+=11){
 const n=bed[page]&63;
 for(const [i,j] of [[0,n],[n,0],[n/2,n/2]]){
  const x=(page%116-88+i/n)*64,z=(Math.floor(page/116)-24+j/n)*64;
  const near=nearest(x,z),k=(bed[page]>>>6)+2*(j*(n+1)+i);
  const h=1024+(bed[k]&2097151)/512;
  assert(Math.abs(h-Math.max(1024,ground(x,z,near)))<=1/1024);
  assert(Math.abs((bed[k]>>>21)/32-Math.min(63.96,near[0]))<=1/64);
  if(near[0]<12){
   assert(Math.abs(1024+(bed[k+1]&2097151)/512-near[1])<=1/1024);
   assert((bed[k+1]>>>21)>0);
  }
  samples++;
 }
}
console.log({pages:header,soilBytes:bed.byteLength,samples});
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
