// Test both lookups against the production terrain and sun directions.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const src=n=>fs.readFileSync(__dirname+'/source/'+n+'.js','utf8');
const {ground,peakSuns,mountainField,alpineTalus,prepareMountain}=new Function('terrainWorker',
 ['route','dem','world','renderer'].map(src).join('\n;\n')+
 ';return {ground,peakSuns,mountainField,alpineTalus,prepareMountain}')(true);
(async()=>{
 const {w,h,data,rock}=await prepareMountain();
 assert.equal(w*16,7424);assert.equal(h*16,13056);assert.equal(data.length,8*w*h);
 assert.equal(rock.length,512*512*4);
 assert.deepEqual(data,mountainField().data);assert.deepEqual(rock,alpineTalus());
 let shadow=[0,0,0],n=0,ridges=0,gullies=0,rc=0,gm=0,ao=0;
 const y=(x,z)=>ground(x*16-5624,z*16-1528,[1000,0]);
 for(let j=9;j<h-9;j+=5)for(let i=9;i<w-9;i+=5){
  const p=4*(j*w+i),q=4*w*h+p;
  for(let c=0;c<3;c++)shadow[c]+=data[p+c]<128;
  assert(data[p+3]>=120);
  const dx=(y(i-2,j)-y(i+2,j))/64,dz=(y(i,j-2)-y(i,j+2))/64;
  const expected=a=>Math.max(0,Math.min(255,255*(.5+a/3)));
  assert(Math.abs(data[q]-expected(dx))<.52&&Math.abs(data[q+1]-expected(dz))<.52);
  const tpi=(4*y(i,j)-y(i-7,j)-y(i+7,j)-y(i,j-7)-y(i,j+7))/448;
  if(tpi>.05){assert(data[q+3]>150);ridges++}
  if(tpi<-.05){assert(data[q+3]<105);gullies++}
  n++
 }
 assert(peakSuns.length===3&&shadow[1]>n*.10&&shadow[0]>shadow[2]&&shadow[1]>shadow[0]);
 assert(ridges>500&&gullies>500);
 for(let i=0;i<rock.length;i+=4){
  const d=(rock[i]/127.5-1)**2+(rock[i+1]/127.5-1)**2;
  assert(d<1.01);rc+=d;gm+=rock[i+2];ao+=rock[i+3]
 }
 const rms=Math.sqrt(rc/(512*512)),tone=gm/(255*512*512),ambient=ao/(255*512*512);
 assert(.2<rms&&rms<.35&&.46<tone&&tone<.54&&.85<ambient&&ambient<.97);
 console.log({cells:n,ridges,gullies,shadow,rms,tone,ambient})
})().catch(err=>{console.error(err);process.exitCode=1});
