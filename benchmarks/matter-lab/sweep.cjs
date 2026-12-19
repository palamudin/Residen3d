// node sweep.cjs > moisture.csv
// Optional arguments are whole percentages of initial pore water saturation.
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'src',f));
const {eventEngine,makeCells,newExperiment,eventLimit}=new Function(['core','cells','events'].map(k=>read(k+'.js').toString()).join('\n')+';return {eventEngine,makeCells,newExperiment,eventLimit}')();
const sim=eventEngine(read('mechanics.wasm')),cfg={...newExperiment(0),travel:0};
const mesh=makeCells(cfg.form,cfg.mat,cfg.seed,cfg.air);
const levels=process.argv.length>2?process.argv.slice(2).map(Number):Array.from({length:21},(_,i)=>i*5);
if(!levels.every(x=>Number.isInteger(x)&&x>=0&&x<=100))throw Error('Choose whole saturation percentages between 0 and 100.');
console.log('seed,tick,ambientC,aerationPct,saturationPct,travelPct,cells,bonds,freeVolumeChangePct,contractingCells,expandingCells,brokenBonds,brokenPct,fragments,largestFragmentCells,firstBreakTick,meanSolidStrainPct,meanGasStrainPct,meanFrostStrainPct,meanCompactionStrainPct');
const pct=v=>(v*100).toFixed(4);
for(const wet of levels){
 const run={...cfg,wet};sim.init(mesh);
 for(let t=1;t<=eventLimit;t++)sim.tick(run);
 const r=sim.report;
 console.log([cfg.seed,r[0],cfg.temp,cfg.air,wet,cfg.travel,mesh.particles.length,mesh.bonds.length,pct(r[11]),r[30],r[31],r[1],pct(r[1]/mesh.bonds.length),r[5],r[6],r[21],...Array.from(r.subarray(25,29),pct)].join(','));
}
