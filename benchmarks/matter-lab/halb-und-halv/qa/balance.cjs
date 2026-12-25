'use strict';
const {sample,build}=require('./volume.cjs'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const js=['vendor/matterlab.js','dough.js','stage.js'].map(f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8')).join('\n');
const {makeDough,cutProfile}=Function(js+';return {makeDough,cutProfile}')();
let trials=0,maxError=0,halves=0;
for(let k=0;k<8;k++){
 const input=sample(k),volume=build(input),height=input.top.map((v,j)=>v-input.bottom[j]),bun={...input,height,volume};
 const {split}=makeDough({...bun,mass:volume.mass});
 for(const a of [0,.00001,.435,.739,1.21,Math.PI*.5,2.43,3.139,4.85]){
   const x=Math.cos(a),z=Math.sin(a);
   let previous=-.1;
   for(let i=-23;i<=23;i++){
      const d=i/23,{negative:l,positive:r,broken}=split(x,z,d),other=split(-x,-z,-d);
      assert(l>=0&&r>=0&&l>=previous);
      previous=l;
      assert(Math.abs(l+r-input.grams)<1e-9);
      maxError=Math.max(maxError,Math.abs(l-other.positive));
      assert(maxError<1e-8);assert.equal(broken,other.broken);trials++;
   }
   let lo=-1,hi=1;
   for(let i=0;i<26;i++){
     const d=(hi+lo)*.5;
     if(split(x,z,d).negative<input.grams/2)lo=d;else hi=d;
   }
   const d=(hi+lo)*.5,pair=split(x,z,d);
   assert(Math.abs(pair.positive-pair.negative)<.0001);
   const profile=cutProfile(bun,a,d);
   assert(profile.hi>0&&profile.depth(1)===0&&profile.effort>0);
   let prev=1;
   for(let j=0;j<=100;j++){
      const h=profile.depth(j/100);assert(h>=0&&h<=prev);prev=h
   }
   halves++;
 }
}
console.log({trials,halves,maxReversalErrorGrams:maxError});

// A diagonal from (0,0) reaches the corner after the old +/-1 search limit.
// Plant only material beyond that limit, at two distinct heights.
{
 const H=64,W=128,vox=new Uint8Array(W*W*H*2);
 for(const sign of [-1,1]){
   const center=H+sign*49, level=sign===1?37:12;
   for(let x=center-1;x<=center+1;x++)for(let z=center-1;z<=center+1;z++)
     vox[(x+(z+W*level)*W)*2]=255;
 }
 for(const theta of [-Math.PI/4,3*Math.PI/4]){
   const profile=cutProfile({volume:{W,H,vox}},theta,0);
   assert.equal(profile.lo,12);assert.equal(profile.hi,37);
 }
 console.log('Both ends of the diagonal register contact in both directions.');
}
