// Get the state of the terrain scatter stream just after the trees.
// Headless/Lite can now skip every terrain and forest mesh. Verify
// contact-only and full generation are byte identical with --verify.
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(0,'utf8');
const scene=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('/* Virek 218 HT15 hillclimb edition.'));
if(process.argv.includes('--verify')){
 const {worldData}=new Function('terrainWorker',scene+';return {worldData}')(true);
 const full=worldData(true).geology[0].buf,fast=worldData(false,true).geology[0].buf;
 assert.equal(full.length,99041*18);
 assert(Buffer.from(full).equals(Buffer.from(fast)),'Different simulation and render rocks');
 console.log(full.length/18,'static colliders identical in render and contact-only mode');
}else{
 const code=scene.slice(0,scene.indexOf('function forestOnly()'));
 const getSeed=code.replace('return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)',
 'return Object.assign(()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),{state:()=>seed})');
 const tail=scene.slice(scene.indexOf('function forestOnly()'),scene.indexOf('return plants\n}',scene.indexOf('function forestOnly()')))+'return rand.state()}';
 const seed=new Function('terrainWorker',getSeed+tail+';return forestOnly()')(true);
 assert(Number.isInteger(seed));process.stdout.write(String(seed));
}
