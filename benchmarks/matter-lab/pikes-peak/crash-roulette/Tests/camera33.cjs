// node camera33.cjs <trusted standalone>. Test the actual shot controller, camera transforms and exports.
const assert=require('node:assert/strict'),fs=require('node:fs');
const h=fs.readFileSync(process.argv[2]||0,'utf8');
function section(a,b){
 const i=h.indexOf(a),j=h.indexOf(b,i+1);
 assert(i>=0&&j>i,a);return h.slice(i,j)
}
const rr={tick:-180,drivers:[],sectors:{show(){}},pose:c=>c};
const config={Medium29:1,Lens29:0,Source30:4,Target:0};
const {plan29,setup29,lens29,row29,summarize29,droneRig}=new Function('rr','idx',
 section('const Vadd=(a,b)=>a','const END=19988.')+
 section('function droneRig(dr,center){','function rig(car,cam,gravel,time){')+
 `
 const road=s=>({p:[0,0,-s]}),at=(r,x,h)=>[x,h,r.p[2]];
 const fallLane=c=>road(c.s+c.runout);
 const blendFrames=true,carry=.5,dt=1,cam={},hasGPU=true,renderer={dust:{cloud28:null}};
 const surfaces=['Tarmac','Gravel'],summary=()=>({mean:0,p95:0,max:0});
 `+section("const names29=['Lead drone'"," function show29(runs){")+
 'return {plan29,setup29,lens29,row29,summarize29,droneRig}')(rr,id=>config[id]);
function plan(l){
 config.Lens29=l;
 const jobs=[];
 plan29((name,k,label,settings,seconds)=>jobs.push({settings,seconds,label}),jobs,{});
 return jobs
}
for(let id=0;id<=4;id++){
 const jobs=plan(id);
 assert.deepEqual(jobs.map(j=>j.settings.lens29),id===3?[1,1,2,2]:[id,id]);
 for(const j of jobs)assert.equal(j.seconds,20)
}
const prefix=section("if(k!=='camera')o[","=v;").split("o[")[1].slice(0,-1);
const csvKey=new Function('names29','q','k','return '+prefix);
function run(job,stride=1){
 const a={job,rows:[]};
 rr.tick=-180;rr.drivers=Array.from({length:7},(_,i)=>({id:7-i,rank:i+1,c:{s:100-4*i,x:0}}));
 setup29(a);
 const counts=[0,0,0,0],fov=[45,61,58,47],rank=new Set(),timeline=[];
 const special=job.settings.lens29===0;
 for(let t=-179;t<=2760;t++){
  rr.tick=t;rr.time=t/120;
  for(const d of rr.drivers){
   d.c.s+=.18;d.c.x=.35*Math.sin(t*.01+d.id);
  }
  if(t===640||t===1230||t===1700||t===2160){
   const [i,j]=t===640?[0,1]:t===1230?[3,5]:t===1700?[3,1]:[5,6];
   [rr.drivers[i].rank,rr.drivers[j].rank]=[rr.drivers[j].rank,rr.drivers[i].rank];
   rr.drivers.reverse()
  }
  if(t===1380){const c=rr.drivers.find(d=>d.id===4).c;c.off=true;c.runout=6}
  a.stepShot();
  if(t<=360||t%stride)continue;
  const [car,lens]=lens29(a),r={parts:{}};
  row29(a,r);a.rows.push(r);
  counts[r.view29]++;
  assert.equal(lens.opponents.length,6);assert.equal(lens.opponents.includes(car),false);
  assert.equal(r.fov29,fov[r.view29]);
  assert.equal(rr.drivers.find(d=>d.id===r.focus29).c,car);
  assert.equal(rr.drivers.find(d=>d.rank===1).id,r.leader29);
  const rig=droneRig(lens.drone,[0,0,0]);
  for(const v of [rig.top,rig.right,rig.aim])assert(Math.abs(Math.hypot(...v)-1)<1e-7);
  if(special){
   assert.equal(r.view29,t<=1200?0:t<=1920?2:3);
   if(r.view29===0){assert.equal(r.rank33,1);assert(r.aimZ29>.8)}
   if(r.view29===2){
    assert.equal(r.focus29,4);rank.add(r.rank33);
    assert.equal(r.aimY29,-1);
    assert.equal(r.eyeY29,39);
    assert(Math.abs(r.eyeZ29+car.s+(car.runout||0))<.2||t===1380)
   }
   if(r.view29===3){assert.equal(r.rank33,7);assert(r.aimZ29<-.8)}
   assert.equal(r.findScans29,0)
  }
  timeline.push([r.tick28,r.view29,r.focus29,r.rank33,r.eyeX29,r.eyeY29,r.eyeZ29])
 }
 if(special){
  assert(rank.size>1);assert.equal(a.cut29,3)
 }
 const shots=summarize29(a),names=['Lead drone','Plume wide','Mid-pack overhead','Tail drone'];
 assert.deepEqual(shots.map(q=>q.frames),counts.filter(Boolean));
 for(const q of shots){
  const id=names.indexOf(q.camera);assert(id>=0);
  assert.equal(csvKey(names,q,'frames'),['lead29_frames','wide29_frames','mid33_frames','tail33_frames'][id])
 }
 return {counts,timeline}
}
for(const stride of [1,2,15,30]){
 const [ref,auto]=plan(0);
 const baseline=run(ref,stride),current=run(auto,stride);
 assert.deepEqual(baseline,current);
 assert.deepEqual(current.counts,[840/stride,0,720/stride,840/stride])
}
assert.deepEqual(run(plan(1)[0]).counts,[2400,0,0,0]);
assert.deepEqual(run(plan(2)[0]).counts,[0,2400,0,0]);
assert.deepEqual(run(plan(4)[0]).counts,[1200,1200,0,0]);
console.log('PASS. 840 leader, 720 locked overhead, 840 tail. Rank changes and array reordering, all lenses, legacy splits, CSV keys, paired trajectories.');
