// Run against the trusted release HTML with Node 22+. No browser or external package.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const s=fs.readFileSync(process.argv[2],'utf8');
const extract=s.slice(s.lastIndexOf('const ROUTE_NOTE ='),s.indexOf('// The demo only commands pedals'));
const {Car,road,coating:layer,makeMotionView,roadSurface,imprint,layers,clearRuts}=new Function('globalThis',extract+';return {Car:globalThis.Car,road,coating,makeMotionView,roadSurface,imprint,layers,clearRuts}')({});
const dt=1/120;
const input={steer:0,throttle:0,brake:1,shift:0,handbrake:false,clutch:false,analog:true,auto:true};
const straight=Object.assign(s=>({...road(s),grade:0,bank:0,curvature:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
const results=['base,weather,kit,radius_mm,width_mm,rim_in,nominal_kPa,ride_mm,spring_ratio,bar_ratio,drive_mu,brake_mu,lateral_mu,alpha_deg,peak_drive_slip,peak_brake_slip,Crr,stop_m,stop_s,sprint3_kmh,coast3_kmh,peak_corner_g,track_depth_mm'];
const table={};
function one(m,g){
 layer.set(m);layer.clear(g);
 const k=Car.fitment(g);
 assert(k.curve[32]===1&&k.curve[65]<1&&k.curve[0]===0&&k.force[32]===1);
 const row=[g?'Gravel':'Tarmac',layers[m],k.name,Math.round(k.radius*1000),Math.round(k.width*1000),k.rim,k.kPa,Math.round(k.lift*1000),k.spring,k.bar,k.drive,k.brake,k.lat,k.deg,k.sx,k.sb,k.rr];
 const f=(x,n=2)=>Number(x.toFixed(n));
 for(const mode of ['brake','accelerate','coast','corner']){
  clearRuts();layer.clear(g);
  const c=new Car();c.reset(1568);
  c.speed=mode==='accelerate'?0:60/3.6;c.gear=c.speed?3:1;c.settle(g);
  assert.equal(c.kit,k);assert.equal(c.ride,k.lift);
  let t=0,d=0,ay=0,rut=0;
  const pedals={...input,brake:+(mode==='brake'),throttle:+(mode==='accelerate'),auto:true,steer:mode==='corner'?.65:0};
  const n=mode==='brake'?2200:mode==='corner'?104:360;
  while(t<n&&(mode!=='brake'||c.speed>.5)){
   c.step(dt,pedals,straight,g);t++;
   if(mode==='brake'){
    layer.tick(dt);layer.mark(c,g);if(g&&m<2)imprint(c,dt);
    for(const w of c.wheels)rut=Math.max(rut,w.rut)
   }
   d+=Math.hypot(c.s-c.prevS,c.x-c.prevX);
   ay=Math.max(ay,Math.abs(c.ay)/9.81);
   assert(Number.isFinite(c.speed+c.heave+c.rpm+c.roll+c.wheels[3].spin));
   assert(!c.wrecked&&!c.crashing,'unstable '+k.name+' '+mode+' tick '+t)
  }
  if(mode==='brake'){assert(t<n);row.push(f(d),f(t*dt,3));row.rut=rut}
  else if(mode==='corner')row.push(f(ay,3),f(row.rut*1000));
  else row.push(f(c.speed*3.6))
 }
 results.push(row.join(','));table[k.name]=row;
 console.log(row.slice(0,3).join(' / '),row.slice(-6).join(' '))
}
for(const g of [false,true])for(const m of [0,1,2,3,4,5,6])one(m,g);
for(const [a,b] of [['Semi-slick','Wet'],['Wet','Winter'],['Winter','Studs · ice'],['Gravel','Gravel · wet'],['Gravel','Mud terrain']]){
 assert(table[a][17]<table[b][17],a+' stop < '+b);
 assert(table[a][21]>table[b][21],a+' corner > '+b)
}
assert(table.Chains[22]>table.Winter[22]);
assert(table['Mud terrain'][20]<table.Gravel[20]);
if(process.argv[3])fs.writeFileSync(process.argv[3],results.join('\n')+'\n');
const c=new Car();layer.set(0);c.reset(784);c.speed=55/3.6;c.gear=3;c.settle(false);
const drive={...input,brake:0,throttle:.16};
c.step(dt,drive,straight,false);c.wheels[0].pressure-=24;
let peak=0,ungrounded=0;
for(const [m,g] of [[5,0],[0,0],[4,1],[6,0],[0,1],[0,0],[3,0],[2,0],[1,0],[5,1],[0,0]]){
 const old=[c.speed,c.s,c.x,c.yaw,...c.rigid.v,c.rigid.y];
 layer.set(m);c.settle(!!g);assert.deepEqual(old,[c.speed,c.s,c.x,c.yaw,...c.rigid.v,c.rigid.y]);
 assert.equal(c.wheels[0].pressure,c.kit.kPa-24);
 for(let j=0;j<125;j++){
  c.step(dt,drive,straight,!!g);peak=Math.max(peak,Math.abs(c.rigid.v[1]));
  assert(!c.crashing&&!c.wrecked);if(!c.grounded)ungrounded++
 }
 assert(Math.abs(c.ride-c.kit.lift)<.0001)
}
console.log('At-speed swap peak vertical speed',peak,'m/s, airborne ticks',ungrounded);
assert(peak<1.3&&ungrounded===0);
console.log('PASS. All 14 combinations, relative braking, cornering, rolling, ruts, no momentum reset, ride trim and puncture persistence.');
