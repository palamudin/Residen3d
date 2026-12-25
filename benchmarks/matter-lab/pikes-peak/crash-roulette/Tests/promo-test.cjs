'use strict';
// Supply the trusted HTML, then the Surface 06 boot/smoke.cjs harness.
const fs=require('node:fs');
const harness=fs.readFileSync(process.argv[3]||'boot06/smoke.cjs','utf8');
const before=harness.slice(0,harness.indexOf(' if(!process.argv[3]){'));
const pre=before.replace('const js=html.split','let js=html.split').replace(' await (0,eval)(js);',`
 Object.defineProperty(E.prototype,'innerHTML',{set(html){
  const m=/id="(shot-[a-z]+)"/.exec(html);
  if(m)this.children=[new E('output'),nodes[m[1]]=new E('input',m[1])];
 }});
 const images=[],captured=[];
 globalThis.note=(lens,g,m,c)=>{captured.push([+g,m]);c.canvas.bank=10*Number(g)+m};
 const old=E.prototype.getContext;
 E.prototype.getContext=function(...args){
   const c=old.call(this,...args);c.canvas=this;
   if(this.id==='print')c.drawImage=(...a)=>images.push(a);
   return c;
 };
 js=js.replace('surfaceFrame(live,lens,g,m,entry.pic)','globalThis.note(lens,g,m,entry.pic);surfaceFrame(live,lens,g,m,entry.pic)')
      .replace('photo.open(session)','globalThis.readPose=()=>[car.s,car.x,car.yaw,car.heave,coating.mode,gravel];globalThis.pose=[model.s,model.x,model.yaw,model.heave];photo.open(session)');
 await (0,eval)(js);`);
process.argv[3]='?promo&weather=sleet&gravel&s=771';
new Function('require',pre+`
 await step(4);
 const pose=globalThis.readPose();
 console.log('pose',pose,'promo',globalThis.pose);
 assert.equal(pose[4],2);assert.equal(pose[0],771);assert.equal(globalThis.pose[0],252);
 assert.equal(nodes.photoCompare.value,'four');
 assert(!nodes.quad.hidden);
 assert.deepEqual(captured,[[1,4],[0,5],[1,0],[0,1]]);
 assert.deepEqual(images.slice(-4).map(c=>c[0].bank),[14,5,10,1]);
 const h=nodes.qDrag;
 const key=k=>h.onkeydown({key:k,preventDefault:noop,stopPropagation:noop});
 const check=(bank)=>{
   const [src,x,y,w,h,x2,y2,w2,h2]=images.at(-1);
   assert.equal(src.bank,bank);
   assert.deepEqual([x,y,w,h],[0,0,nodes.print.width,nodes.print.height]);
   assert.deepEqual([x2,y2,w2,h2],[x,y,w,h]);
 };
 key('Home');key('PageUp');check(1);
 key('End');check(10);
 key('PageDown');check(14);
 key('Home');check(5);
 key('Enter');
 h.setPointerCapture=noop;
 h.onpointerdown({button:0,pointerId:8,preventDefault:noop});
 h.onpointermove({pointerId:8,clientX:160,clientY:270});h.onpointerup();
 assert.deepEqual(images.slice(-4).map(a=>a.slice(1,5)),[[0,0,320,540],[320,0,960,540],[0,540,320,180],[320,540,960,180]]);
 assert.equal(captured.length,4);
 const choose=v=>{nodes.photoCompare.value=v;for(const f of nodes.photoCompare.events.change)f()};
 choose('road');await step(2);assert.deepEqual(images.slice(-2).map(c=>c[0].bank),[10,0]);
 choose('four');await step(2);assert.equal(captured.length,6);
 nodes.shotLight.selectedIndex=2;nodes.shotLight.events.change[0]();await step(2);
 assert.equal(captured.length,10);
 const pick=async(id,n)=>{nodes[id].value=String(n);nodes[id].events.change[0]();await step(2)};
 await pick('z0',9);assert.deepEqual(images.slice(-4).map(c=>c[0].bank),[14,5,10,1]);
 await pick('z1',6);assert.deepEqual(images.slice(-4).map(c=>c[0].bank),[14,3,10,1]);
 for(const [id,base] of [['z0',1],['z1',0],['z2',1],['z3',0],['leftWX',1],['rightWX',0]]){
   assert.deepEqual(nodes[id].options.map(o=>Number(o.value)),Array.from({length:7},(_,i)=>2*i+base));
   assert.equal(nodes[id].options[4].text,'Mud')
 }
 await pick('z1',8);assert.deepEqual(images.slice(-4).map(c=>c[0].bank),[14,4,10,1]);
 await pick('z3',8);assert.deepEqual(images.slice(-4).map(c=>c[0].bank),[14,4,10,4]);
 choose('road');await step(2);
 await pick('leftWX',9);await pick('rightWX',8);
 assert.deepEqual(images.slice(-2).map(c=>c[0].bank),[14,4]);
 assert.deepEqual(globalThis.readPose(),pose);
 choose('live');await step(2);check(10);
 assert.equal(nodes.shotSurface.options.length,15);
 const ids=Array.from({length:14},(_,i)=>i);
 for(const id of ['shotSurface','mix0','mix1','mix2','mix3']){
   const opts=nodes[id].options.filter(o=>Number(o.value)>=0);
   assert.deepEqual(opts.map(o=>Number(o.value)).sort((a,b)=>a-b),ids);
   assert.equal(opts.find(o=>o.value==='8').text,'Tarmac · Mud')
 }
 for(const v of ids){
   await pick('shotSurface',v);check((v%2)*10+(v>>1))
 }
 choose('grade');await step(2);assert.deepEqual(images.slice(-2).map(c=>c[0].bank),[16,16]);
 await pick('shotSurface',8);assert.deepEqual(images.slice(-2).map(c=>c[0].bank),[4,4]);
 choose('mix');await step(2);assert.deepEqual(images.slice(-4).map(c=>c[0].bank),[14,5,10,1]);
 await pick('mix1',7);assert.deepEqual(images.slice(-4).map(c=>c[0].bank),[14,13,10,1]);
 await pick('mix0',8);assert.deepEqual(images.slice(-4).map(c=>c[0].bank),[4,13,10,1]);
 assert(captured.some(([g,m])=>g===0&&m===4));
 nodes.resetPhoto.click();await step(2);assert.deepEqual(images.slice(-4).map(c=>c[0].bank),[14,5,10,1]);
 assert.deepEqual(globalThis.readPose(),pose);
 nodes.closePhoto.click();await step(2);
 assert(nodes.photo.hidden);assert.deepEqual(globalThis.readPose(),pose);
 console.log('PASS. All 14 surfaces, mud on both bases, single, grade, paired, quadrant and free mix, keyboard, touch, cache and restoration.');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});`)(require);
