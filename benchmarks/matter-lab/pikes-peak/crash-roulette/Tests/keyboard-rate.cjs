'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const [old,newMain,direct]=process.argv.slice(2).map(f=>fs.readFileSync(f,'utf8'));
assert.equal(direct,newMain.replace("const rrLanding='home';","const rrLanding='roulette';"));
const cut=src=>src.slice(src.lastIndexOf('const ROUTE_NOTE ='),src.indexOf('// The demo only commands pedals'));
assert.equal(cut(old),cut(newMain),'vehicle dynamics, bots and controller algorithm unchanged');
const Car=new Function('globalThis',cut(newMain)+'\nreturn globalThis.Car')({});
function curve(ramp,analog=false,dir=1,dt=1/120, count=12){
 const car=new Car();
 car.keyRamp40=ramp;
 car.play39=true;
 car.longSpeed=car.speed=20;
 const seq=[];
 for(let j=0;j<count;j++){car.controller(dt,{steer:dir,analog},20,false);seq.push([car.stick,car.steer,car.steerLimit]);}
 return seq;
}
for(const dir of [-1,1]){
 const before=curve(200,false,dir),after=curve(20000/90,false,dir);
 for(let i=0;i<12;i++)assert(Math.abs(after[i][0]/before[i][0]-.9)<1e-12);
 assert.deepEqual(curve(200,true,dir),curve(20000/90,true,dir),'analog unchanged');
 const range=[50,90,100,150].map(v=>curve(20000/v,false,dir));
 assert(range.every((v,i)=>i===0||Math.abs(v[11][0])>Math.abs(range[i-1][11][0])));
 assert(Math.abs(curve(200,false,dir,1/120,600).at(-1)[1]-curve(20000/90,false,dir,1/120,600).at(-1)[1])<1e-9);
}
console.log('PASS 90% input ramp in both directions, range monotonic, full steering lock and analog unchanged.');
