// Direct recorder URL and real draw-list preparation. GPU/Canvas are test doubles.
const FS=require('node:fs'),Path=require('node:path');
const low=process.argv[3]==='lite';
process.argv[2]??=Path.resolve(__dirname,'../Pikes-Peak-Residen3d.html');
process.argv[3]='?roulette=watch'+(low?'&lite':'');
const shared=FS.readFileSync(Path.join(__dirname,'Renderer',low?'lite.cjs':'draw.cjs'),'utf8').split('(async()=>{\n await (0,eval)(js);')[0];
async function test(){
 const app=js.replace(" function frame(now){","globalThis.viewRR=rr; function frame(now){")
  .replace("function rrPrimitives(r,s,triangle){","function rrPrimitives(r,s,triangle){globalThis.made=(globalThis.made||0)+1;");
 await (0,eval)(app);await clean();
 if(failures.length)throw failures[0];
 const r=globalThis.viewRR;
 assert(r.active&&r.view);assert(nodes.rrLive.hidden&&nodes.launch.hidden);
 await step(3,150);
 assert(globalThis.made>=1,'track markers absent');
 assert.equal(globalThis.peakRivals.length,6);
 const slots=globalThis.gpuSlots;
 if(slots){assert.equal(slots.length,6);assert(slots.every(p=>p.main))}
 else assert(images.length>=4,'Lite missed grid');
 await step(14,225);
 assert(r.drivers.some(d=>d.c.speed>.1));
 const director=r.director;
 const screen=nodes.scene;
 screen.setPointerCapture=()=>{};
 const scroll=deltaY=>screen.onwheel({deltaY,preventDefault(){}});
 const key=k=>{fire('keydown',k);fire('keyup',k)};
 const move=()=>{screen.onpointerdown({clientX:10,clientY:22,pointerId:7});screen.onpointermove({clientX:230,clientY:32,pointerId:7});screen.onpointerup()};
 for(let k=0;k<10;k++){
  key('Digit'+((k+1)%10));assert.equal(director.index,k);
  const dr=director.camera.drone,orig=dr.fov;
  scroll(-110);assert(dr.fov<orig);
  const hold=dr.fov;await step(4,30);assert.equal(dr.fov,hold);
  const angle=dr.aim.slice();
  move();
  if(k===7)assert.notDeepEqual(dr.aim,angle);else assert.deepEqual(dr.aim,angle);
  key('Backspace');assert.equal(dr.fov,orig)
 }
 key('KeyA');assert(director.autoMode);
 const before=globalThis.made;
 for(let n=0;n<8;n++){r.director.shot(1);await step(1,1000/480)}
 assert(globalThis.made>before);
 fire('keydown','Escape');assert(!nodes.rrPause.hidden);const t=r.tick;
 await step(3,125);assert.equal(t,r.tick);assert(!nodes.rrDeck.hidden);
 nodes.rrLens.selectedIndex=8;nodes.rrLens.onchange();assert(director.orbit);
 nodes.rrSubject.selectedIndex=2;nodes.rrSubject.onchange();assert.equal(director.driver.id,3);
 nodes.rrLens.selectedIndex=0;nodes.rrLens.onchange();assert(director.autoMode);
 nodes.rrResume.click();await step(3,100);assert(r.tick>t);
 r.stop();await step(2);assert.equal(globalThis.peakRivals.length,0);
 assert(!nodes.launch.hidden&&!r.active);
 console.log('PASS',process.argv[3],'camera and marker frames',globalThis.made,slots?'WebGPU recording stub':'Lite mock Canvas')
}
eval(shared+'\n('+test.toString()+')().then(()=>process.exit(0),e=>{console.error(e.stack||e);process.exit(1)})')
