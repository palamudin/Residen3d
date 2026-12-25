'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'..');
const root=fs.existsSync(path.join(base,'r2','volume.js'))?path.join(base,'r2'):base;
const source=['vendor/matterlab.js','volume.js'].map(n=>fs.readFileSync(path.join(root,n),'utf8')).join('\n');
const build=Function(source+';return buildCrumb')();
function sample(kind,seed=218,N=257){
 const top=new Float32Array(N*N),bottom=top.slice(),filling=top.slice(),grams=110;
 for(let j=0,k=0;j<N;j++)for(let i=0;i<N;i++,k++){
  const x=2*i/(N-1)-1,z=2*j/(N-1)-1,r=Math.hypot(x,z),t=r/.94,s=kind===0||kind===2||kind===3;
  if(r>=.94 || kind===5&&r<.35)continue;
  const seam=Math.cos(2*Math.PI*3.6*t+Math.atan2(z,x)),d=s?Math.pow(.5+.5*seam,9):0;
  const f=(kind===1||kind===4)?Math.min(1,Math.max(0,(.46-Math.hypot(x+.1,z))*9)):d;
  const dough=Math.pow(1-t*t,.48);
  top[k]=.11+dough*(.56-.092*d-.12*f);
  bottom[k]=.11*(1-dough);filling[k]=f;
 }
 return {kind,seed,N,top,bottom,filling,grams};
}
module.exports={sample,build};
if(require.main===module){
 for(let k=0;k<8;k++){
   const data=sample(k),start=performance.now();
   const {W,H,vox,mass,stats}=build(data),ms=performance.now()-start;
   assert.equal(vox.length,W*W*H*2);
   assert.equal(mass.length,data.N**2);
   assert(Math.abs(mass.reduce((a,b)=>a+b)-data.grams)<1e-7);
   const {fillDensity,porosity,fillingGrams}=stats;
   assert(porosity>.03&&porosity<.95);
   assert(stats.gasCells>1000);
   if([0,1,2,3,4,6].includes(k))assert(fillingGrams>2);
   for(let i=0;i<mass.length;i++)if(!data.top[i])assert.equal(mass[i],0);
   let sum=0,gel=0,transitions=0,inside=0;
   for(let z=0;z<W;z++)for(let x=0;x<W;x++){
     // N = W+1 gives an exact four-source average at voxel centers.
     const j=z*data.N+x;
     const midpoint=grid=>H*.25*(grid[j]+grid[j+1]+grid[j+data.N]+grid[j+data.N+1]);
     const lo=Math.fround(midpoint(data.bottom)),hi=Math.fround(midpoint(data.top));
     let solid=false;
     for(let y=0,i=2*(x+W*z);y<H;y++,i+=2*W*W){
       const occ=vox[i]/255,g=vox[i+1]/255;
       if(y+.5<lo||y+.5>hi||hi<=lo){
         if(occ||g)assert.fail('Ingredient outside the pastry');
         continue;
       }
       if(solid&&occ<.5)transitions++;
       solid=occ>=.5;
       inside++;
       sum+=occ*(1+g*(fillDensity-1));gel+=occ*g*fillDensity;
     }
   }
   assert.equal(inside,stats.enclosed);
   assert(transitions>10000,'Missing pore walls in vertical sections');
   assert(Math.abs(fillingGrams-data.grams*gel/sum)<1e-6);
   if(k===1)assert(mass.reduce((a,b,j)=>a+(j%data.N<128?b:0),0)>55);
   if(k===0){
    const repeat=build(data);assert.deepEqual(vox,repeat.vox);assert.deepEqual(mass,repeat.mass)
   }
   console.log({kind:k,ms:ms.toFixed(0),porosity:porosity.toFixed(3),fill:fillingGrams.toFixed(1),gasCells:stats.gasCells});
 }
}
