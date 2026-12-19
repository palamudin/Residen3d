// Reproducible controls and geometry checks for the exact browser solver.
const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname);
const {eventEngine,makeCells,newExperiment,eventLimit,makeMesh}=new Function(['core','cells','events','mesh'].map(k=>fs.readFileSync('src/'+k+'.js','utf8')).join('\n')+';return {eventEngine,makeCells,newExperiment,eventLimit,makeMesh}')();
const engine=eventEngine(fs.readFileSync('src/mechanics.wasm'));
let passes=0;
const run=(mesh,cfg,desc)=>{
 engine.init(mesh);
 let peakVolume=-1,minVolume=1,peakMotion=0,peakOffset=0,peakRadius=0,minRadius=100,previous=0,voidLoss=0,first=0;
 const rows=[engine.report.slice()];
 for(let i=1;i<=eventLimit;i++){
  engine.tick(cfg);
  const s=engine.report;
  assert.equal(s[0],i);
  assert(s.every(Number.isFinite));
  assert.equal(s[1],s[2]+s[3]+s[4]);
  assert(s[30]+s[31]<=mesh.particles.length);
  assert(Math.abs(s[25]+s[26]+s[27]+s[28]-s[29])<.00001);
  assert(s[1]>=previous&&s[1]<=mesh.bonds.length);
  assert(s[5]>=rows[i-1][5]&&s[6]<=rows[i-1][6]);
  assert(s[18]>=voidLoss-1e-6);
  if(s[1]&&!first)first=i;
  assert.equal(s[21],first);
  previous=s[1];voidLoss=s[18];peakVolume=Math.max(peakVolume,s[11]);minVolume=Math.min(minVolume,s[11]);
  peakMotion=Math.max(peakMotion,s[17]);peakOffset=Math.max(peakOffset,s[20]);
  peakRadius=Math.max(peakRadius,s[19]);minRadius=Math.min(minRadius,s[19]);
  rows.push(s.slice());
 }
 const r=rows.at(-1), before=engine.poses.slice(0,mesh.particles.length*16);
 assert(before.every(Number.isFinite));assert.equal(engine.dead.slice(0,mesh.bonds.length).filter(x=>x!==0).length,r[1]);
 console.log(desc.padEnd(32),r[1]+'/'+mesh.bonds.length,'broken,',r[5],'parts, first',first);
 passes++;
 return {rows,r,peakVolume,minVolume,peakMotion,peakOffset,minRadius,peakRadius,before}
};
for(let t=0;t<6;t++){
 const c=newExperiment(t);
 const mesh=makeCells(c.form,c.mat,c.seed,c.air),geo=makeMesh(engine,mesh);
 const check=new Uint8Array(mesh.bonds.length);
 for(const f of mesh.faces)if(f.j>=0)check[f.link]++;
 assert(check.every(x=>x===2),'Shared face mismatch');
 assert(geo.count<370000);
 console.log(c.name,mesh.particles.length,'cells,',geo.count/3,'triangles');
 const a=run(mesh,{...c,temp:20,travel:0,inlet:0,outlet:0},'  control, gravity only');
 assert.equal(a.r[1],0);
 const b=run(mesh,c,'  preset');
 assert(b.r[1]>0);
 if(t===0){
  const warm=run(mesh,{...c,temp:20},'  same press, room temperature');
  const dry=run(mesh,{...c,wet:0},'  dry timber');
  assert(b.r[1]>warm.r[1]*2);assert(b.r[9]>.85);assert(dry.r[9]===0);
  assert(dry.r[11]<0&&b.r[11]>0);
  const freeze=run(mesh,{...c,travel:0},'  stationary press, wet');
  const dryFree=run(mesh,{...c,travel:0,wet:0},'  stationary press, dry');
  const dense=run(makeCells(c.form,c.mat,c.seed,0),{...c,travel:0,air:0},'  stationary, no pores');
  assert(freeze.r[11]>0&&dryFree.r[11]<0&&dense.r[11]<0);
  assert(freeze.r[1]>dense.r[1]*5&&freeze.r[5]>1);
  console.log('  wet, dry free volume change (%)', (100*freeze.r[11]).toFixed(2),(100*dryFree.r[11]).toFixed(2));
  const again=run(mesh,c,'  repeat after two other loads');
  assert.deepEqual(again.rows,b.rows);assert.deepEqual(again.before,b.before);
 }
 if(t===1){assert(b.r[18]>0);assert(b.r[5]>100);assert(b.r[4]>0)}
 if(t===2){assert(b.peakOffset>2);assert(b.rows[120][20]>a.rows[120][20]*2)}
 if(t===3||t===4){
  const rev=run(mesh,{...c,inlet:c.outlet,outlet:c.inlet},'  same shell, opposite pressure');
  const [impl,burst]=t===3?[b,rev]:[rev,b];
  console.log('  radius at tick 100, in/out',impl.rows[100][19].toFixed(3),burst.rows[100][19].toFixed(3));
  assert(impl.rows[100][19]<.95&&burst.rows[100][19]>1.05);
  assert(impl.r[14]>.75&&burst.r[14]>.75);
  assert(impl.rows[25][13]<0&&burst.rows[25][13]>0)
 }
 if(t===5){assert(b.peakVolume>.08&&b.r[11]<.01&&b.r[8]<25);assert(b.r[1]>b.rows[100][1])}
}
console.log(passes,'runs passed.')
