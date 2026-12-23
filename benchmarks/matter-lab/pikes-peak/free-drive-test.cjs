// Simulate two complete out-and-back trips with the production route and car.
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=['route','dem','table','world','frame','structure','physics','pilot','roadend']
 .map(name=>fs.readFileSync(__dirname+'/source/'+name+'.js','utf8')).join('\n');
const {Car,END,road,imprint,clearRuts,autopilot,approachRoadEnd,turnAtRoadEnd}=new Function(code+';return {Car,END,road,imprint,clearRuts,autopilot,approachRoadEnd,turnAtRoadEnd}')();
const dt=1/120;
for(const g of [false,true]){
 clearRuts();
 const car=new Car();car.reset(0,1);car.settle(g);
 const cage=car.structure;
 let ticks=0,turns=0,maxDepth=0;
 while(ticks++<120*2200&&!(turns===2&&car.s>25)){
  const before=car.s;
  const input=approachRoadEnd(car,road,g,autopilot(car,road,g,dt));
  car.step(dt,input,road,g);
  if(turnAtRoadEnd(car,road,g)){
   turns++;
   assert.equal(car.s,turns===1?END:0);
   assert.equal(car.direction,turns===1?-1:1);
   assert.equal(car.structure,cage);
   console.log(g?'Gravel':'Tarmac',turns===1?'summit':'base',car.s,'m, tick',ticks);
  }
  if(g&&car.grounded)imprint(car,dt);
  maxDepth=Math.max(maxDepth,car.depth);
  assert(Math.abs(car.s-before)<1,'No jump across endpoints');
  assert(Number.isFinite(car.speed)&&Number.isFinite(car.s));
 }
 assert.equal(turns,2,'Turns, last station '+car.s);
 assert.equal(car.chassisJ,0);
 assert(car.s>25&&car.direction===1);
 assert(g?maxDepth>0:maxDepth===0)
}
console.log('Free Drive passed, including both return legs and departure from base.');
