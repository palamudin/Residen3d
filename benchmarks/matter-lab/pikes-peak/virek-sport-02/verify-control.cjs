const fs=require('fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const old=fs.readFileSync('../Pikes-Peak-Sport.html','utf8');
const files=['Pikes-Peak-Sport-02.html','Crash-Roulette-Sport-02.html'];
const results=[];
const seg=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const func=(s)=>seg(s,'    controller(dt,input,v,g){','    step(dt,input,road,g){');
const helpers=`const {abs,min,max,sign,atan,exp}=Math;
const cap=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lim=cap,lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,t)=>{t=cap((t-a)/(b-a));return t*t*(3-2*t)};
const chase=(x,target,dt,seconds)=>target+(x-target)*exp(-dt/seconds);
`;
const makeController=s=>vm.runInNewContext(helpers+'({'+func(s)+'}).controller');
function vehicle(rate){
 return {keyRamp40:20000/rate,play39:true,slide:0,stick:0,longSpeed:20,kit:{rad:.22},targetSlip:.95,frontGrip:1,lock:()=>.42,yawRate:0,vLat:0,assist:.85,steer:0,wheels:[{z:1.365,x:-.791,set:0,toeBias:0,hubDamage:0}]};
}
for(const file of files){
 const s=fs.readFileSync(file,'utf8'),before=makeController(old),after=makeController(s);
 assert.equal(func(s),func(old),'controller code changed outside ramp setting');
 for(const dir of [-1,1]){
  const a=vehicle(90),b=vehicle(72),input={steer:dir,analog:false};
  before.call(a,1/120,input,20,false);after.call(b,1/120,input,20,false);
  assert(Math.abs(b.stick/a.stick-.8)<1e-12);
  results.push({file,dir,firstKeyboardStickOld:a.stick,firstKeyboardStickNew:b.stick,ratio:b.stick/a.stick});
  const p=vehicle(90),q=vehicle(72);
  for(let i=0;i<120;i++){before.call(p,1/120,{steer:dir,analog:true},20,false);after.call(q,1/120,{steer:dir,analog:true},20,false);}
  assert.equal(p.steer,q.steer);assert.equal(p.stick,q.stick);assert.equal(p.steerLimit,q.steerLimit);
  const c=vehicle(90),d=vehicle(72);c.play39=d.play39=false;
  for(let i=0;i<120;i++){before.call(c,1/120,{steer:dir,pilot:true,wheelAngle:.15*dir},20,false);after.call(d,1/120,{steer:dir,pilot:true,wheelAngle:.15*dir},20,false);}
  assert.equal(c.steer,d.steer);
 }
 const setup=seg(s," const handling39=$('arcade39'),turn40=$('keyRamp40');"," try{if(localStorage.getItem('peak-handling')==='0')");
 for(const [saved,expected] of [[undefined,72],['90',72],['50',40],['150',120]]){
  const map=new Map(saved===undefined?[]:[['peak-key-rate',saved]]);
  function boot(){
   const elems={arcade39:{value:'1'},keyRamp40:{value:72},rrTurn43:{value:72},keyRateValue:{},rrRateValue:{}},car={};
   const ctx={$:id=>elems[id],car,localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}};
   vm.runInNewContext(setup,ctx);
   assert.equal(elems.keyRateValue.value,expected+'%');assert.equal(elems.rrRateValue.value,expected+'%');
   assert.equal(car.keyRamp40,20000/expected);
  }
  boot();boot();assert.equal(map.get('peak-key-rate-sport2'),String(expected));
 }
}
fs.writeFileSync('keyboard-check.json',JSON.stringify({results,gamepadParity:true,aiParity:true,savedRateMigration:true},null,2));
console.log(results)
