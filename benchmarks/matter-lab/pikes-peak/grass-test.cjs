// node grass-test.cjs — exercise the terrain worker's entire route once.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const code=['route','dem','world'].map(name=>
 fs.readFileSync(path.join(__dirname,'source',name+'.js'),'utf8')).join('\n');
const {worldData,nearest,ground,treeRootPages}=new Function('terrainWorker',code+
 ';return {worldData,nearest,ground,treeRootPages}')(true);
const {blocks,field,plants,roots}=worldData(true);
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

// Decode the exact layout used by the meadow and terrain shaders. Check
// the entire stand, including instances that no driving camera can see.
const index=roots[0].buf,triples=new Float32Array(index.buffer);
assert(index instanceof Uint32Array&&index.length<=0x1000000);
function bin(table,a,b){
 const page=table[((b>>3)+24)*116+(a>>3)+88];
 return page?table[page+8*(b&7)+(a&7)]:0
}
let cursor=header,rootPages=0,occupied=0,largest=0;
for(const offset of index.subarray(0,header))if(offset){
 assert.equal(offset,cursor);
 cursor+=64;rootPages++
}
const start=cursor;
for(const word of index.subarray(header,start))if(word){
 const n=word&255;
 assert(n>0);
 assert.equal(word>>>8,cursor);
 occupied++;largest=Math.max(largest,n);cursor+=3*n;
}
assert.equal(cursor,index.length);
let source=0,expected=0,crossPage=0;
function checkDisc(x,z,r){
 const a0=Math.floor(x/8),b0=Math.floor(z/8);
 // Brute force all nine candidate bins. Intersect the root disc with
 // each square by clamping its centre to the nearest point in the bin.
 for(let b=b0-1;b<=b0+1;b++)for(let a=a0-1;a<=a0+1;a++){
  if(a< -704||a>=224||b< -192||b>=1440)continue;
  const dx=x-Math.min(a*8+8,Math.max(a*8,x)),dz=z-Math.min(b*8+8,Math.max(b*8,z));
  if(dx*dx+dz*dz>=r*r)continue;
  const desc=bin(index,a,b),last=(desc>>>8)+3*(desc&255);
  let found=0;
  for(let j=desc>>>8;j<last;j+=3)
   if(triples[j]===x&&triples[j+1]===z&&triples[j+2]===r)found++;
  assert.equal(found,1,'Missing or duplicated root overlap');
  expected++;
  if((a>>3)!==(a0>>3)||(b>>3)!==(b0>>3))crossPage++;
 }
}
for(const {buf} of plants)for(let i=0;i<buf.length;i+=8){
 const r=Math.fround(Math.max(1.55,Math.min(3.45,1.06+.105*(buf[i+3]*(.82+.36*buf[i+4])))));
 checkDisc(buf[i],buf[i+2],r);source++
}
const rocks=new Set();
for(let i=start;i<index.length;i+=3)if(triples[i+2]<0){
 const x=triples[i],z=triples[i+1],r=triples[i+2],id=x+','+z;
 assert(r<=Math.fround(-.76*.22)&&r> -8);
 if(!rocks.has(id)){checkDisc(x,z,r);rocks.add(id)}
}
assert(rocks.size>1000);
assert.equal(3*expected,index.length-start);
assert.equal(source,252527);assert(crossPage>1000);
console.log({source,rocks:rocks.size,rootPages,occupied,largest,crossPage,expected,rootBytes:index.byteLength});

// A sub-metre step across a page or bin seam must give the same set of
// competing trunks as a direct search. Cover signed coordinates and corners.
const patch=new Float32Array([[-63.94,-.07],[-64.34,.33],[-55.8,.5],[-65,2.92]]
 .flatMap(([x,z])=>[x,3000,z,18,.5,.32,1,.66]));
const mini=treeRootPages([{buf:patch}],[-64,0,.5]),f=new Float32Array(mini.buffer);
for(const x of [-66,-64.01,-64,-63.99,-61,-56.01,-56,-55.99])for(const z of [-1.5,-.01,0,.01,1.5]){
 const desc=bin(mini,Math.floor(x/8),Math.floor(z/8)),matched=[],direct=[];
 for(let k=0;k<(desc&255);k++){
  const i=(desc>>>8)+k*3;
  if(Math.hypot(x-f[i],z-f[i+1])<Math.abs(f[i+2]))matched.push(f[i+2]<0?'rock':f[i])
 }
 for(let i=0;i<patch.length;i+=8)
  if(Math.hypot(x-patch[i],z-patch[i+2])<2.95)direct.push(patch[i]);
 if(Math.hypot(x+64,z)<.5)direct.push('rock');
 assert.deepEqual(matched.sort(),direct.sort())
}
assert.throws(()=>treeRootPages([{buf:new Float32Array(256*8)}]),/eight-bit count/);

const count=new Uint32Array(9),positions=new Set();
let bytes=0;
for(const cell of blocks){
 const a=cell.buf;
 assert(a instanceof Float32Array&&a.length>0&&a.length%8===0);
 bytes+=a.byteLength;
 for(let i=0;i<a.length;i+=8){
  const x=a[i],y=a[i+1],z=a[i+2],h=a[i+3],species=a[i+6];
  assert(species===6||species===8,'Only woody plants belong in the static buffer');
  assert(!positions.has(x+','+z),'Duplicate plant heading');
  positions.add(x+','+z);count[species]++;
  assert(h>0&&Number.isFinite(a[i+7]));
  assert(a[i+4]>=0&&a[i+4]<=1&&a[i+5]>=0&&a[i+5]<=1);
  const dy=Math.max(Math.abs(y-cell.y),Math.abs(y+h-cell.y));
  assert(Math.hypot(x-cell.x,dy,z-cell.z)+h<=cell.r);
  const d=nearest(x,z)[0];
  assert(d>=(species===8?8.24:6.91),'Woody plant on the shoulder');
  assert(y<3840,'Woody growth above alpine zone')
 }
}
assert(count[6]>0&&count[8]>0);
console.log({cells:blocks.length,bytes,shrubs:count[6],saplings:count[8]});
