// Isolated effect consumers. Use the release's own surface grids and spray
// generator with one displaced contact, without requiring WebGPU.
const fs=require('node:fs'),assert=require('node:assert/strict');
const h=fs.readFileSync(process.argv[2]||__dirname+'/Pikes-Peak-Residen3d.html','utf8');
const head=h.lastIndexOf("const ROUTE_NOTE ="),tail=h.indexOf("// The demo only commands pedals",head);
const air=h.indexOf("class VergePrints{",tail),end=h.indexOf("// World-space horizon cache.",air);
assert(head>0&&tail>head&&air>tail&&end>air);
const {coating,clearRuts,imprint,signedRut,Spray,VergePrints,at,road}=new Function("globalThis",h.slice(head,tail)+'\n'+h.slice(air,end)+';return {coating,clearRuts,imprint,signedRut,Spray,VergePrints,at,road}')({});
const c={s:688,prevS:687.78,x:0,prevX:0,yaw:0,prevYaw:0,speed:26.4,longSpeed:26.4,roll:0,pitch:0,tumbleRoll:0,tumblePitch:0,grounded:1,kit:{width:.23},heave:0,lift:0};
const w={x:-.791,z:1.365,steer:0,set:0,compression:0,load:3200,road:0,scrub:8,slip:.65,watts:3000,fines:1,grit:0,sideSpeed:1};
const p=w.contact={active:true,x:-.275,z:w.z,s:c.s+w.z,across:-.275,y:.138,type:'tread',lanes:[1,1,1],gap:0,grip:1};
c.wheels=[w,...Array.from({length:3},()=>({...w,load:0,contact:null}))];
const center=p.s-.11;
function film(mode=5){
 coating.set(mode);coating.clear(true);coating.mark(c,true);
 assert.equal(coating.sample(center,w.x,true),0,'wet/snow/mud mark under stock hub');
 return coating.sample(center,p.across,true)
}
function bed(){
 clearRuts();imprint(c,1/120);
 assert.equal(signedRut(center,w.x),0,'rut under stock hub');
 return signedRut(center,p.across)
}
function grass(){
 const verge=new VergePrints();
 c.prevX=c.x=5.82-p.across;p.across=5.82;
 verge.tick(c);
 const [x,,z]=at(road(center),p.across,p.y);
 p.across=p.x;c.x=c.prevX=0;
 return verge.sample(x,z)
}
function wake(mode=5,g=true){
 const spray=new Spray();coating.set(mode);
 for(let i=0;i<12;i++)spray.wheelSources(c,g,1/120,c.speed,road(c.s),0,-1,0,1,1);
 const expected=at(road(p.s),p.across,p.y+.095);
 for(const particle of spray.air)assert(Math.abs(particle.p[1]-expected[1])<1e-6,'source elevation');
 return spray.air.length
}
for(let mode=1;mode<=6;mode++)assert(film(mode)>0,'no coating trace in mode '+mode);
assert(bed()>0&&grass()&&wake()>0);
assert(signedRut(center,p.across+.10)>0,'missing full-width gravel tread');
assert(wake(0,false)>0);
film();assert(coating.sample(center,p.across+.085,true)>0);
p.type='rim';p.lanes=[0,0,0];
assert(film()>0&&bed()>0&&grass()&&wake()>0&&wake(0,false)===0);
assert(signedRut(center,p.across+.10)<=0,'rim wrote full-width gravel tread');
assert(coating.sample(center,p.across+.085,true)<=0,'rim wrote full-size tread');
p.type='edge';p.lanes=[1,0,0];
const heavy=film();w.load=370;assert(film()<heavy);w.load=3200;
for(const [obj,key,value] of [[w,'lost',true],[w,'load',0],[p,'gap',.001],[p,'type','air'],[p,'type','lost']]){
 const old=obj[key];obj[key]=value;
 assert.deepEqual([film(),bed(),grass(),wake()],[0,0,0,0],key+'='+value);
 obj[key]=old
}
c.off=true;assert.equal(film(),0);assert.equal(bed(),0);
console.log('PASS. Loaded patch aligns six coatings, gravel, verge and spray. Narrow rim, no rubber smoke. No marks in air, lost, unloaded or across a gap.');
