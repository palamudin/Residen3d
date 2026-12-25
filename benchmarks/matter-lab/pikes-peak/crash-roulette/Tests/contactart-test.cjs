'use strict';
// Exercise one mounted wheel through free flight, contact, dent, rebound
// and separation. Use the packed uniforms and the real software vertex path.
const fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(process.argv[2],'utf8');
function part(a,b){const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j)}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);
const vertex=part('  const wheels=car.wheels.map((w,j)=>{','   const z=tz+vz[0]*a+vz[1]*b+vz[2]*c;');
const render=new Function('car','v','smooth',`
 const hubs=car.structure.hubs,cam={},clip=[];
 ${vertex}
 return [a,b,c]
 }
 return null;`);
let packet;
const q={writeBuffer(dest,offset,buf){assert.equal(offset,344*4);packet=buf.slice()}};
const upload=new Function('q','hubOffset',part(' const corners=new Float32Array(64)',' function peerBlock()')+'\nreturn uploadCorners')(q,344*4);
const car={structure:{hubs:new Float32Array(12)},wheels:Array.from({length:4},(_,i)=>({
 x:i%2?.791:-.791,z:i<2?1.365:-1.365,steer:0,angle:0,compression:0,knuckle:[0,0,0],load:3250
}))};
const w=car.wheels[0],frame=new Float32Array(280),uniform={};
const pos=()=>render(car,[w.x,0,w.z,0,-1,0,0,0,0,18],(a,b,t)=>{
 const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k)
});
w.contact={active:true,type:'air'};w.load=0;
for(const [radius,width,rim] of [[.338,.265,19],[.325,.220,15],[.355,.225,16],[.366,.255,16]]){
 car.kit={radius,width,rim};
 near(pos()[1],.348-radius-.008)
}
upload(car,frame,uniform);assert.equal(packet[8],-1);
w.patchLocal=[w.x,-.015,w.z];w.patchNormal=[0,1,0];
w.load=2400;w.contact.type='edge';
upload(car,frame,uniform);assert.equal(packet[8],1);
for(let i=0;i<3;i++){near(packet[i],w.patchLocal[i]);near(packet[i+4],w.patchNormal[i])}
near(pos()[1],-.015);
w.bendAngle=Math.PI;w.hubDamage=.95;
near(pos()[1],.348-.366-.008+.058); // Never snap a recessed sector onto the bed.
w.knuckle=[.02,.15,.07];w.camberBias=.48;w.steer=.24;w.angle=.29;
const free=pos();
w.patchNormal=[.6,.8,0];w.patchLocal=free.map((v,i)=>v+.023*w.patchNormal[i]);
const pushed=pos();
for(let i=0;i<3;i++)near(pushed[i],w.patchLocal[i]);
w.load=0;upload(car,frame,uniform);assert.equal(packet[8],-1);
for(let i=0;i<3;i++)near(pos()[i],free[i]);
w.lost=true;upload(car,frame,uniform);assert.equal(packet[3],2);assert.equal(pos(),null);
console.log('PASS. Contact plane, free radius, dent, inclined patch, unloaded and detached wheels in packed uniforms and Lite.');
// Interleaved 480 Hz frame. Production code reuses a mutable contact map.
const motion=new Function('lim','axangle',part('function makeMotionView(car){','function roadSurface(')+'\nreturn makeMotionView')(x=>x,x=>x);
const present=motion(car);
w.lost=false;w.load=1900;w.patchLocal=[.22,-.01,1.3];w.patchNormal=[0,1,0];
Object.assign(car,{s:10,x:0,yaw:0});
present.capture();
w.patchLocal[1]=-.03;w.patchNormal[0]=.6;w.patchNormal[1]=.8;w.load=1100;
const tween=present.view(.25).wheels[0];
near(tween.patchLocal[1],-.015);near(Math.hypot(...tween.patchNormal),1);near(tween.load,1700);
near(w.patchLocal[1],-.03);
present.capture();w.load=0;w.contact.type='air';w.patchLocal=w.patchNormal=null;
const air=present.view(.01).wheels[0];
assert.equal(air.patchLocal,null);assert.equal(air.load,0);
present.capture();w.load=730;w.contact.type='rim';w.patchLocal=[.19,-.06,1.3];w.patchNormal=[0,1,0];
const down=present.view(.01).wheels[0];
near(down.patchLocal[1],-.06);near(down.load,730);
console.log('PASS. Mid-tick plane interpolation, release and first contact on landing.');
