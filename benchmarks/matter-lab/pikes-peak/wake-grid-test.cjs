// Host-side checks for the wake's integer layout, f32 address transform
// and tile bounds. Runs without a GPU or third-party packages.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync(__dirname+'/source/'+n,'utf8');
const game=['route','dem','table','world','frame','structure','physics','pilot','renderer']
 .map(n=>read(n+'.js')).join('\n');
const {Car,Spray,rig,road,imprint,autopilot}=new Function(game+';return {Car,Spray,rig,road,imprint,autopilot}')();
const shader=read('wake.wgsl');
const dims=shader.match(/const WSIZE=vec3i\((\d+),(\d+),(\d+)\)/).slice(1).map(Number);
const brick=shader.match(/let brick=vec3i\((\d+),(\d+),(\d+)\)/).slice(1).map(Number);
const pitch=['WNEAR','WFAR'].map(name=>shader.split('const '+name+'=vec3f(')[1].split(')')[0].split(',').map(Number));
const f=Math.fround;
const groups=dims.map((d,i)=>d/brick[i]);
const count=groups[0]*groups[1]*groups[2]*2;
assert.equal(count,12288);
const mark=(x,y,z)=>((z*groups[1]+y)*groups[0]+x);
assert.equal(mark(15,11,63),count-1);
// Every clipped source box has an integer width and height in the below
// range. The hardest cases are adjacent to integer boundaries in the
// last slice, where rounding errors in the reciprocal are largest.
for(let x=1;x<=dims[0];x++)for(let y=1;y<=dims[1];y++){
 const ix=f(1/x),iz=f(1/(x*y));
 const size=x*y*dims[2];
 for(let k=size-x*y;k<size;k++){
  const row=Math.trunc(f(f(k+.5)*ix)),z=Math.trunc(f(f(k+.5)*iz));
  assert.equal(k-row*x,k%x);
  assert.equal(row-y*z,Math.trunc(k/x)%y);
  assert.equal(z,dims[2]-1)
 }
}
function measure(spray,body){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const a of spray.air)for(let j=0;j<3;j++){
  const r=j===1?a.ry+.32:a.rx+.39;
  lo[j]=Math.min(lo[j],a.p[j]-r);hi[j]=Math.max(hi[j],a.p[j]+r)
 }
 const shift=body.map((v,i)=>{
  const limit=i===1?7:31;
  return Math.max(-limit,Math.min(limit,.5*(lo[i]+hi[i])-v))
 });
 const marks=new Uint8Array(count);
 for(let far=0;far<2;far++){
  const step=pitch[far],pad=far?2.25:.54;
  const center=body.map((v,i)=>v+(far?shift[i]:i===1?1.55:0));
  const origin=step.map((s,i)=>(Math.floor(center[i]/s)-.5*dims[i])*s);
  for(const a of spray.air){
   const raw=[a.rx,a.ry,a.rx];
   const radii=raw.map((v,i)=>Math.max(v,step[i]*1.31));
   if(raw.reduce((m,r,i)=>m*r/radii[i],a.rho)<.0002)continue;
   const mid=step.map((s,i)=>(a.p[i]-origin[i])/s-.5);
   const reach=step.map((s,i)=>(radii[i]+pad)/s);
   const low=mid.map((v,i)=>Math.max(0,Math.ceil(v-reach[i])));
   const high=mid.map((v,i)=>Math.min(dims[i],Math.floor(v+reach[i])+1));
   if(high.some((v,i)=>v<=low[i]))continue;
   const first=low.map((v,i)=>Math.floor(v/brick[i]));
   const extent=high.map((v,i)=>Math.ceil(v/brick[i])-first[i]);
   const start=far*groups[2];
   for(let k=0;k<extent[0]*extent[1]*extent[2];k++){
    const q=Math.floor(k/extent[0]);
    const index=mark(first[0]+k%extent[0],first[1]+q%extent[1],start+first[2]+Math.floor(q/extent[1]));
    assert(index>=far*count/2&&index<(far+1)*count/2);
    marks[index]=1
   }
   // Verify each addressed cell in the clipped box against the brick map.
   for(let z=low[2];z<high[2];z++)for(let y=low[1];y<high[1];y++)for(let x=low[0];x<high[0];x++){
    assert.equal(marks[mark(x>>3,y>>2,(z>>2)+start)],1)
   }
  }
 }
 return marks.reduce((n,x)=>n+x,0)
}
for(const gravel of [false,true]){
 const c=new Car(),spray=new Spray(),dt=1/120;
 c.reset(650);c.settle(gravel);
 const wanted=gravel?[100,600]:[10,38,116];
 for(let i=0;i<2600&&wanted.length;i++){
  c.step(dt,autopilot(c,road,gravel,dt),road,gravel);
  if(gravel)imprint(c,dt);
  spray.tick(c,gravel,dt,i*dt);
  if(spray.air.length<wanted[0])continue;
  const {p}=rig(c,{mode:0,zoom:1,orbit:0},gravel,i*dt);
  const active=measure(spray,p);
  assert(active>0&&active<count);
  console.log(gravel?'Gravel':'Tarmac',c.s.toFixed(1)+' m,',spray.air.length,'sources,',active,'of',count,'bricks');
  wanted.shift()
 }
 assert.equal(wanted.length,0)
}
console.log('Wake addressing and conservative brick coverage passed.')
