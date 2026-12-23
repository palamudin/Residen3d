// Bake the relief normals and tyre response table directly from Ground 0.11.
const fs=require('node:fs'),{groundCore,grounds,groundApply,groundSample,groundCamera,groundCam}=new Function(fs.readFileSync(__dirname+'/terrain.js','utf8')+';return {groundCore,grounds,groundApply,groundSample,groundCamera,groundCam}')();
const core=groundCore(fs.readFileSync(__dirname+'/ground.wasm'));
const mask=new Uint8Array(512*512*4*2),fit=[];
for(let j=0;j<2;j++){
 const m=[7,3][j];core.reset(m,218,grounds[m][1][10],0);groundCamera(core,groundCam(),800,600,m,120);core.w.refresh(1);
 for(let z=0;z<512;z++)for(let x=0;x<512;x++){
  // crossfade the last 80 samples back into the leading border
  let a=x<80?(.5+.5*Math.cos(x/80*Math.PI)):0,b=z<80?.5+.5*Math.cos(z/80*Math.PI):0;
  const get=(x,z,k)=>core.atlas[(x%768+768*(z%768))*4+k],p=(x+z*512+j*512**2)*4;
  for(let k=0;k<4;k++){
   const v=(get(x,z,k)*(1-a)+get(x+512,z,k)*a)*(1-b)+(get(x,z+512,k)*(1-a)+get(x+512,z+512,k)*a)*b;
   mask[p+k]=Math.round(Math.max(0,Math.min(255,k===3?255*v:128+v*(k?135:195)*(j?.68:2))));
  }
 }
 if(j)for(let pressure=0;pressure<=450;pressure+=25){
  core.reset(3,218,3,0);groundApply(core,groundSample(3),pressure);core.w.relax(18);core.w.refresh(1);
  fit.push([+core.stats[6].toFixed(4),+core.stats[7].toFixed(4),+core.stats[22].toFixed(4)])
 }
}
fs.writeFileSync(__dirname+'/pavement',mask);
fs.writeFileSync(__dirname+'/table.js','const RESPONSE='+JSON.stringify(fit)+';\n');
