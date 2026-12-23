// Exercise raw route geometry and actual car damage, without drawing a frame.
const assert=require('node:assert/strict'),fs=require('node:fs');
const code=['route','dem','table','world','frame','structure','physics','pines']
 .map(k=>fs.readFileSync(__dirname+'/source/'+k+'.js','utf8')).join('\n');
const {Car,road,at,forestOnly,nearest}=new Function(code+';return {Car,road,at,forestOnly,nearest}')();
const dt=1/120;
const groups=forestOnly(),grid=road.bindTrees(groups);
assert.equal(grid.count,252527);
let checked=0;
for(const g of groups){
 assert.equal(g.buf.length,8*g.roadStation.length);
 assert.equal(g.roadDistance.length,g.roadStation.length);
 for(let i=0;i<g.buf.length;i+=8){
  const [x,y,z,h]=g.buf.subarray(i,i+4);
  if(Math.abs(g.roadDistance[i/8])>32)continue;
  const root=grid.query(x,z,.001,[]).find(t=>t.x===x&&t.z===z&&t.height===h&&t.base===y);
  assert(root&&root.stem&&root.top<=root.base+h);
  const p=nearest(x,z,true);
  assert(Math.abs(p[0]-Math.abs(g.roadDistance[i/8]))<.002);
  assert(Math.abs(p[2]-g.roadStation[i/8])<.004);
  checked++
 }
}
assert(checked>1000);
console.log(grid.count,'trees indexed,',checked,'roadside roots verified');
// Once the renderer uploads a group it discards its reference to the array.
for(const g of groups)g.buf=null;
// A real 12 m stem by the first bend, no rail in front.
const car=new Car();
car.reset(19.98884);car.course=car.yaw=Math.PI/2;car.speed=40;car.gear=4;
for(let j=0;j<30&&!car.chassisJ;j++)car.step(dt,{},road,false);
assert.equal(car.hitKind,'tree');assert(car.crashing&&car.damage>0&&car.structure.version>0);
assert(car.chassisJ>600000&&Math.abs(car.speed)<10);
assert(Math.abs(car.hitX-6.92)<.25);
console.log('Real stem strike',Math.round(car.chassisJ),'J',car.hitS.toFixed(3),'m');
const flat=Object.assign(s=>({p:[0,0,-s],right:[1,0,0],d:[0,0,-1],grade:0,bank:0,width:5,curvature:0}),
 {lengthMeters:2000,trunks:road.trunks,obstacles:()=>[]});
function strike(offset,{height=12,base=-.69,direction=1,speed=34,side=1,lite=true,lift=0}={}){
 const tree=[side*8,base,-512,height,.5,.1,1,.1];
 road.bindTrees([{buf:Float32Array.from(tree)}],lite);
 const c=new Car();c.reset(512-5*direction,direction);c.x=side*8-offset;c.speed=speed;c.gear=4;
 c.step(dt,{},flat,false);c.rigid.y+=lift;
 for(let i=0;i<Math.ceil(9/speed/dt)&&!c.chassisJ;i++)c.step(dt,{},flat,false);
 return c
}
for(const direction of [-1,1])for(const side of [-1,1]){
 const square=strike(0,{side,direction}),graze=strike(.985,{side,direction}),miss=strike(1.2,{side,direction});
 assert.equal(square.hitKind,'tree');
 assert.equal(graze.hitKind,'tree');
 assert.equal(miss.chassisJ,0);
 assert(Math.abs(square.speed)<8&&Math.abs(graze.speed)>24);
 assert(graze.chassisJ<.3*square.chassisJ);
 assert(Math.abs(graze.yawRate)>.1);
}
assert.equal(strike(0,{base:4}).chassisJ,0);
assert.equal(strike(0,{height:4,lift:7}).chassisJ,0);
assert.equal(strike(0,{speed:76,height:3,lite:false}).hitKind,'tree');
assert.equal(strike(1.035,{height:3}).chassisJ,0);
assert.equal(strike(1.035,{height:20}).hitKind,'tree');
console.log('Paired direct, grazing and missed contacts, finite stems, trunk girth, high-speed sapling passed.');
