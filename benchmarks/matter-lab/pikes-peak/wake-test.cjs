// Isolate wake transport from steering. Also exercise the real tyre solver.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=['route','dem','table','world','frame','structure','physics','pilot','renderer']
 .map(x=>fs.readFileSync(path.join(__dirname,'source',x+'.js'),'utf8')).join('\n');
const {Car,Spray,rig,road,at,imprint,autopilot}=new Function(src+';return {Car,Spray,rig,road,at,imprint,autopilot}')();
const dt=1/120;
function drive(speed,gravel,sliding=false,offset=0,airborne=false,n=380,reverse=false){
 const c=new Car(),wake=new Spray();
 c.reset(11800);c.speed=reverse?-speed:speed;c.x=offset;c.grounded=airborne?0:4;
 for(let i=0;i<n;i++){
  c.s+=dt*c.speed;c.sampleRoad(gravel);
  for(const w of c.wheels){
   w.load=airborne?0:3250;w.scrub=sliding?8:0;w.sideSpeed=sliding?-5:0;w.watts=w.scrub*2300
  }
  wake.tick(c,gravel,dt,i*dt);
 }
 wake.pack();
 assert(wake.field.every(Number.isFinite)&&wake.buf.every(Number.isFinite));
 return {c,wake}
}
const clean=drive(40,false);
assert.equal(clean.wake.air.length,0,'Clean rolling tyres cannot smoke');
for(const q of [drive(0,true),drive(25,true,false,0,true)]){
 assert.equal(q.wake.air.length+q.wake.bits.length,0);
}
const right=drive(25,false,false,3.72),left=drive(25,false,false,-3.72);
for(const [run,sign] of [[right,1],[left,-1]]){
 const {air}=run.wake;
 const jets=air.filter(b=>b.kind===1&&b.age<.21);
 assert(jets.some(b=>b.tyre===(sign===1?1:0)));
 assert(jets.some(b=>b.tyre===(sign===1?3:2)));
 const outside=jets.filter(b=>b.tyre%2===(sign===1?1:0)).reduce((s,a)=>s+a.load,0);
 const inside=jets.reduce((s,a)=>s+a.load,0)-outside; console.log('edge',outside,inside); assert(outside>inside*2);
 assert(!air.some(b=>b.kind===2))
}
const rolling=drive(23,true),slide=drive(23,true,true),smoke=drive(23,false,true);
const mass=q=>q.wake.air.reduce((m,b)=>m+b.rho*b.rx*b.rx*b.ry,0);
assert(mass(rolling)>mass(drive(6,true)));
assert(mass(slide)>mass(rolling));
assert(!slide.wake.air.some(b=>b.kind===2));
assert(smoke.wake.air.length&&smoke.wake.air.every(b=>b.kind===2));
assert(drive(12,true,false,0,false,220,true).wake.air.length>0);
for(let k=0;k<7;k++){
 const camera=rig(rolling.c,{mode:k,zoom:1,rear:true},true,0);
 const forward=road(rolling.c.s).d;
 assert(camera.aim.reduce((n,f,i)=>n+forward[i]*f,0)<-.92);
 assert(camera.eye.every(Number.isFinite));
}
// An approximate transverse optical depth at 5 cm height intervals. Use
// height relative to each sample's sloping bed, free of perspective effects.
function profile(q){
 return [0,1,2,4,8,12].map(m=>{
  const h=new Float64Array(145),length=4.4;
  for(const b of q.wake.air){
   const dx=b.age*23-(m+.5)*length;
   if(Math.abs(dx)>length*.5)continue;
   for(let j=0;j<h.length;j++){
    const dh=(j*.05-b.p[1]+b.base)/b.ry;
    h[j]+=b.rho*b.rx*b.rx*Math.PI/3*Math.max(0,1-dh*dh)**3/length
   }
  }
  return {lengths:m,height:+(h.findLastIndex(x=>x>.10)*.05).toFixed(2),root:+h[5].toFixed(3),top:+h[60].toFixed(3)}
 })
}
const regular=profile(rolling),hot=profile(slide);
console.log('Cruise and heavy scrub',regular,hot);
assert(hot[4].height>hot[0].height&&hot[4].height>regular[4].height);
assert(hot[2].root>hot[2].top&&hot[4].root>hot[4].top);
const frozen=JSON.stringify(slide.wake.air);slide.wake.tick(slide.c,true,0,5);
assert.equal(JSON.stringify(slide.wake.air),frozen);
slide.c.speed=0;
for(let i=0;i<780;i++)slide.wake.tick(slide.c,false,dt,4+i*dt);
assert.equal(slide.wake.air.length+slide.wake.bits.length,0);
const car=new Car(),wake=new Spray();car.reset(11270,-1);car.speed=21;car.gear=3;car.settle(false);
for(let k=0;k<530;k++){
 car.step(dt,k<430?{...autopilot(car,road,false,dt),throttle:.22}:
  {throttle:k<452?0:.86,brake:k<452?.44:0,handbrake:k>455&&k<477,steer:-1},road,false);
 wake.tick(car,false,dt,k*dt)
}
assert(wake.air.some(a=>a.kind===2&&a.tyre>=2),'Rear handbrake scrub must smoke');
wake.clear();assert.equal(wake.air.length+wake.bits.length,0);
console.log('Rolling, load, slip, edge pickup, smoke, reversing, pause, release and reset passed.');
