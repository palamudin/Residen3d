// Run against the trusted release HTML with Node 22+. No browser or external package.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const s=fs.readFileSync(process.argv[2],'utf8');
const extract=s.slice(s.lastIndexOf('const ROUTE_NOTE ='),s.indexOf('// The demo only commands pedals'));
const {Car,road,coating:layer}=new Function('globalThis',extract+';return {Car:globalThis.Car,road,coating}')({});
const dt=1/120;
const input={steer:0,throttle:0,brake:1,shift:0,handbrake:false,clutch:false,analog:true,auto:true};
const straight=Object.assign(s=>({...road(s),grade:0,bank:0,curvature:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
function count(){
 let n=0,dose=0,peak=0;
 for(let j=570;j<=610;j++){
  const page=layer.page(0,j*4);
  if(!page)continue;
  for(const val of page.bytes){assert(val>=128);dose+=val-128;peak=Math.max(peak,val-128);if(val>128)n++}
 }
 return {n,dose,peak}
}
function pass(name,speed,brake,steer,throttle,handbrake=false){
 const c=new Car();c.reset(1568);c.speed=speed;c.gear=speed>19?4:speed>10?3:1;c.settle(false);
 for(let i=0;i<120;i++){
  c.step(dt,{...input,brake,steer,throttle,handbrake},straight,false);layer.mark(c,false)
 }
 const result=count();
 console.log(name,result);
 return result
}
layer.set(0);
assert.equal(pass('Coast',35,0,0,0).n,0);
assert.equal(pass('Rolling',17,0,.07,.45).n,0);
assert.equal(pass('Gentle brake',27,.12,0,0).n,0);
const first=pass('Brake',32,1,0,0);
assert(first.n>500&&first.peak>65);
const second=pass('Second pass',32,1,0,0);
assert(second.n===first.n&&second.dose>first.dose);
for(const args of [['Lateral scrub',23,0,.72,.75],['Handbrake',27,0,.1,0,true],['Brake and throttle',2,0,0,1,true],['Launch',0,0,0,1]]){
 layer.clear(false);
 const r=pass(...args);assert(r.n>6&&r.peak>10)
}
layer.clear(false);
const w={x:0,z:0,steer:0,kappa:1,slip:1,load:3800,scrub:19,watts:48000,grit:0};
const c={s:1568,x:0,yaw:0,prevS:1568,prevX:0,prevYaw:0,roll:0,pitch:0,tumblePitch:0,tumbleRoll:0,grounded:1,wheels:[w]};
for(const props of [{grounded:0},{wrecked:true},{prevS:1562},{off:true},{x:5,prevX:5}])layer.mark({...c,...props},false);
for(const props of [{lost:true},{load:0},...['rim','air','lost'].map(type=>({contact:{active:true,type,gap:0,s:1568,across:0}}))])layer.mark({...c,wheels:[{...w,...props}]},false);
layer.mark(c,true);
assert.equal(count().n,0);
for(let i=0;i<12;i++)layer.mark(c,false);
const rubber=()=>layer.sample(1568,0,false,true),hot=rubber();
assert(hot>.4&&count().n<32);
assert.equal(layer.sample(1568,0,false),0);
assert.equal(layer.sample(1568,0,true,true),0);
for(const m of [1,4,2,3,6]){layer.set(m);assert.equal(rubber(),0)}
layer.set(0);assert.equal(rubber(),hot);
layer.clear(false);assert.equal(count().n,0);
console.log('PASS. Stationary transfer, invalid contact rejection, material isolation, repeat passes and reset.');
