// A held throttle across the timing beam, a cooled-down finisher and a late rear-end.
// Both Race and Watch use the same packed race step and car-to-car impulses.
const fs=require('node:fs'),path=require('node:path');
process.argv[2]??=path.join(__dirname,'../Pikes-Peak-Residen3d.html');
const pre=fs.readFileSync(path.join(__dirname,'smoke.cjs'),'utf8').split('(async()=>{\n await (0,eval)(js);')[0];
async function scenario(){
 await (0,eval)(js.replace(' function frame(now){','globalThis.testFinish={Car,rr,car}; function frame(now){'));
 await clean();if(failures.length)throw failures[0];
 nodes.rrEntry.click();nodes.rrRoom.value='';nodes.rrRace.click();
 const {Car,rr,car}=testFinish,[a,b,...rest]=rr.drivers;
 const start=(d,s,v,x)=>{
  d.bot=-1;d.done=false;d.result=0;
  const c=d.c;c.reset(s);c.speed=v;c.x=x;c.yaw=c.course=0;c.netId=d.id;
  rr.equip(d,0);c.settle(false);c.rigid=new Car.Body(c)
 };
 rr.time=20;rr.tick=2400;
 for(const d of rest)start(d,700+30*d.id,0,0);
 start(a,1949.94,16,0);start(b,1710,0,0);
 const stuck={auto:true,throttle:1,steer:1,brake:0,shift:1};
 const stepRace=(ticks)=>{
  for(let i=0;i<ticks;i++){
   rr.step(stuck);
   if(i%6===0)rr.show(performance.now(),.05)
  }
 };
 stepRace(1);assert(a.done&&rr.view&&a.result>20);assert.equal(rr.director.driver.id,a.id);
 const stamp=a.result;
 const entry=car.speed;assert(entry>15);
 a.use=a.recover=true;a.held=3;
 stepRace(111);assert.equal(rr.director.driver.id,a.id);
 assert(!a.use&&!a.recover&&a.held===3);assert.equal(car.throttle,0);
 assert.equal(rr.warning,-1);assert.equal(a.result,stamp);
 stepRace(850);assert.equal(a.rank,1);assert(car.gear>=0);
 assert(Math.abs(car.speed)<.65);assert(car.s>1953);
 assert(peakRivals.includes(car)||rr.focus===car);
 console.log('Finish locked at',stamp.toFixed(4),'with speed',entry.toFixed(2),'m/s. After 8 s',car.s.toFixed(2),'m,',car.speed.toFixed(3),'m/s.');
 const before=car.chassisJ,base=car.s;
 start(b,car.s-6,22,car.x);
 b.done=true;b.result=rr.time-.2;
 const second=b.result;
 rr.again=rr.time+6;
 stepRace(18);
 assert(car.chassisJ>before+5000&&b.c.chassisJ>5000);
 assert(car.speed>2||car.crashing);
 assert.equal(a.result,stamp);assert.equal(b.result,second);
 console.log('Late contact', (rr.time-stamp).toFixed(2),'s after first finish, damage energy',Math.round(car.chassisJ-before),Math.round(b.c.chassisJ),'J. First car moving again',car.speed.toFixed(2),'m/s.');
 stepRace(574);assert(rr.time<rr.again);assert(rr.round===1);
 assert(car.s>base+.1);assert(rr.drivers.every(d=>rr.focus===d.c||peakRivals.includes(d.c)));
 assert.deepEqual([a.rank,b.rank,a.result,b.result],[1,2,stamp,second]);
 stepRace(133);assert.equal(rr.round,2);
 assert(!a.done&&!b.done&&a.result===0&&b.result===0);assert(!rr.view);
 console.log('PASS. Controls cut, preserved momentum, camera follows through finish, no reverse, solid until reset and times locked.');
}
eval(pre+'\n('+scenario.toString()+')().then(()=>process.exit(0),e=>{console.error(e.stack||e);process.exit(1)})')
