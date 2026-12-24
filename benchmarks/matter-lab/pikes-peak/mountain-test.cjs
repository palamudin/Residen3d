// Node only. Exercise the same complete terrain packets as the WebGPU worker.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=['route','dem','world'].map(n=>fs.readFileSync(__dirname+'/source/'+n+'.js','utf8')).join('\n');
const {worldData,nearest,ground,scatterStep}=new Function('terrainWorker',code+
 ';return {worldData,nearest,ground,scatterStep}')(true);
// Reconstruct the lower and upper halves of each regular bed cell.
// The fine road mesh is separate. Granite must be outside its entire span.
function bed(x,z){
 const q=scatterStep(Math.floor(x/64)*64,Math.floor(z/64)*64);
 const X=q*Math.floor(x/q),Z=q*Math.floor(z/q);
 const u=(x-X)/q,v=(z-Z)/q;
 const A=ground(X+q,Z),B=ground(X,Z+q);
 return u+v<=1?ground(X,Z)*(1-u-v)+A*u+B*v:
               ground(X+q,Z+q)*(u+v-1)+A*(1-v)+B*(1-u)
}
const terrain=worldData(true).meshes;
let count=0,far=0,near=0,ledges=0,plates=0,quiet=0,rich=0;
let minShoulder=Infinity,bytes=0,vertices=0,triangles=0;
for(const tile of terrain){
 const {buf,ind,x,y,z,r,cat}=tile;
 bytes+=buf.byteLength;
 if(cat!==0)continue;
 let start=0,tileCount=0;
 while(start<ind.length&&buf[10*ind[start]+9]===0)start+=3;
 for(let j=start;j<ind.length;){
  // Each slab has one crown and a ring of bevels. Jointed blocks
  // use separate vertices on each face to retain the sharp normals.
  const k=10*ind[j],u=buf[k],v=buf[k+2],distance=nearest(u,v)[0];
  assert.equal(buf[k+9],8);
  const height=buf[k+1]-bed(u,v);
  assert(height>0&&height<32,'Invalid granite crown elevation');
  if(height>6)ledges++;
  if(height<.65)plates++;
  if(distance<65)near++;
  if(distance>120)far++;
  const stride=ind[j+1]-ind[j+2];
  assert(stride===7||stride===3);
  let edges=0;
  while(j<ind.length&&10*ind[j]===k){
   const edge=k+10*(stride*edges++ + 1);
   for(let i=edge;i<edge+stride*10;i+=10){
    assert.equal(buf[i+9],8);
    assert(Math.abs(Math.hypot(buf[i+3],buf[i+4],buf[i+5])-1)<1e-5);
    const dx=buf[i]-x,dy=buf[i+1]-y,dz=buf[i+2]-z;
    if(distance<30)minShoulder=Math.min(minShoulder,nearest(buf[i],buf[i+2])[0]);
    assert(dx*dx+dy*dy+dz*dz<=r*r,'Slab exceeds culling bound')
   }
   const b=edge+(stride===7?30:20);
   const a=buf[b],c=buf[b+2];
   assert(buf[b+1]<bed(a,c)+.003,'Rock foot above the soil');
   j+=15
  }
  assert(stride===7?edges===6||edges===10:edges===4);
  vertices+=1+stride*edges;
  tileCount++;count++
 }
 triangles+=(ind.length-start)/3;
 if(y>3600&&!tileCount)quiet++;
 if(tileCount>100)rich++;
}
assert(near>1000&&far>5000&&minShoulder>7.22);
assert(quiet&&rich&&ledges>100&&plates>1000);
assert(bytes<=256*1024**2,'Combined terrain exceeds baseline WebGPU buffer limit');
console.log({count,vertices,triangles,ledges,plates,near,far,minShoulder,quiet,rich,bytes});
