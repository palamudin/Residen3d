// Deterministic film gates for a passing pack, a spin and a roadside repair.
// Runs the release camera/rig/terrain directly without a GPU.
const fs=require('node:fs'), assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(process.argv[2]||path.join(__dirname,'../Pikes-Peak-Residen3d.html'),'utf8');
const sim=source.slice(source.lastIndexOf('const ROUTE_NOTE ='),source.indexOf('// The demo only commands pedals'));
const camera=source.slice(source.indexOf('const crashViews='),source.indexOf('function wakeScissor('));
const director=fs.readFileSync(path.join(__dirname,'../Source/mp/roulette-director.js'),'utf8');
const sandbox={innerWidth:1920,innerHeight:1080};
const{Car,rrDirector,rig,dot3,Vsub,ground}=new Function('globalThis',sim+'\n'+camera+'\nlet gravel=false;\n'+director+'\nreturn {Car:globalThis.Car,rrDirector,rig,dot3,Vsub,ground}')(sandbox);
// The opening crane must hold all seven cars through the countdown.
{
 const r={time:-3,drivers:Array.from({length:7},(_,i)=>{
  const c=new Car();c.reset(688-6.2*Math.floor(i/2)-(i%2)*.86);c.x=i%2?1.67:-1.67;
  c.settle(false);c.rigid=new Car.Body(c);return {id:i+1,c,rank:i+1}
 })};
 const dir=rrDirector(r);
 for(let j=0;j<=360;j++){
  r.time=j/120-3;dir.update(1/120);
  const m=rig(dir.driver.c,dir.camera,false,r.time);
  for(const d of r.drivers){
   const v=Vsub(rig(d.c,{poseOnly:true},false,r.time).center,m.eye);
   assert(Math.abs(dot3(v,m.top))<.72*dot3(v,m.aim)*m.angle)
  }
 }
}
function run(aspect,hz,mode){
 sandbox.innerWidth=sandbox.innerHeight*aspect;
 const race={time:0,drivers:[],start:688,finish:1950};
 for(let id=0;id<6;id++){
  const c=new Car();c.reset(688);c.settle(false);c.rigid=new Car.Body(c);
  race.drivers.push({id,c,rank:id+1})
 }
 const dir=rrDirector(race),seen=new Set();
 let count=0,last,margin=0,peak=0,jump=0,old=0,stamp=0,min=10;
 for(let i=0;i<hz*50;i++){
  const t=i/hz;race.time=t;
  for(const d of race.drivers){
   let r=d.id;
   const spin=d.id===1&&t>=10&&t<11.2;
   Object.assign(d.c,{s:688-r*4.12+24*t+r*.11*t+3*Math.sin(t*.63+r),x:1.4*(r%2?-1:1)+1.3*Math.sin(t+r),
     speed:24+r*.11+1.9*Math.cos(t*.63+r),tumbleRoll:spin?15*(t-10):0,lift:spin?.38*(1-Math.cos(21*(t-10))):0,
     crashing:spin,yaw:spin?11*(t-10):.05*Math.sin(t)});
   d.pitting=d.id===3&&t>16&&t<18;
   d.done=t>47&&d.id===0
  }
  if(i===10*hz)race.event={id:1,kind:'hit',time:t};
  if(i===16*hz)race.event={id:3,kind:'repair',time:t};
  if(i===24*hz)race.event={id:4,kind:'road',time:t};
  if(i===31*hz)race.event={id:4,kind:'car',time:t};
  if(i===47*hz)race.event={id:0,kind:'finish',time:t};
  dir.update(1/hz);
  if(mode&&i===0){dir.target(1);assert.equal(dir.driver.id,1);assert(!dir.autoMode)}
  if(mode&&i%(5*hz)===0)dir.shot(1);
  const m=rig(dir.driver.c,dir.camera,false,t);
  if(dir.cut!==old){
   if(old)min=Math.min(min,t-stamp);
   stamp=t;
   old=dir.cut;last=null;seen.add(dir.label);
   if(hz===60&&aspect>1.7)console.log(t.toFixed(2),dir.label,dir.driver.id);
  }
  assert(m.eye.every(Number.isFinite)&&m.aim.every(Number.isFinite));
  const mounted=dir.index===8||dir.index===9;
  if(!mounted)assert(m.eye[1]>ground(m.eye[0],m.eye[2])+.39);
  if(mounted){
   const expected=rig(dir.driver.c,dir.index===8?{mode:5}:{mode:2,rear:true},false,t);
   assert.deepEqual(m.eye,expected.eye);assert(dot3(m.aim,expected.aim)>.9999);
  }
  if(last){
   assert.equal(last.angle,m.angle,'uncommanded optical zoom');
   if(dir.index===2||dir.index===3)assert.deepEqual(m.eye,last.eye,'tripod translated');
   if(dir.index===2)assert.deepEqual(m.aim,last.aim,'wide panned')
  }
  assert(Math.abs(dot3(m.right,m.aim))<1e-6);
  assert(Math.abs(Math.hypot(...m.aim)-1)<1e-5);
  const v=Vsub(m.center,m.eye),depth=dot3(v,m.aim);
  if(mounted){last=m;continue} // A tailgate looks away, not at its own car.
  assert(depth>0,'behind '+dir.label+' '+t);
  const extent=Math.max(Math.abs(dot3(v,m.right))/aspect,Math.abs(dot3(v,m.top)))/(depth*m.angle);
  if(extent>margin){margin=extent;if(extent>.85)console.log('edge',t,dir.label,dir.driver.id,extent.toFixed(3))}
  if(extent>1)count++;
  if(last){
   const speed=Math.acos(Math.min(1,dot3(last.aim,m.aim)))*hz*180/Math.PI;
   const movement=Math.hypot(...Vsub(last.eye,m.eye))*hz;
   if(speed>peak)peak=speed;
   if(movement>jump)jump=movement;
  }
  last=m
 }
 console.log({aspect,hz,manual:mode,margin,peak,jump,count,shots:seen.size,cuts:dir.cut,min});
 assert.equal(count,0,'subject lost');
 assert(seen.size>=6);
 if(!mode)assert(min>=1);
 dir.auto();assert(dir.autoMode);
 dir.target(-1);const id=dir.driver.id;
 race.drivers=race.drivers.filter(d=>d.id!==id);dir.update(1/hz);
 assert(dir.driver.id!==id&&dir.autoMode)
}
run(16/9,60,false);run(16/9,60,true);run(4/3,120,false);run(.75,60,true);run(16/9,480,false);
