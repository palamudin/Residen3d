'use strict';
const fs=require('node:fs');
const harness=fs.readFileSync(process.argv[3]||'boot06/smoke.cjs','utf8');
const before=harness.slice(0,harness.indexOf(' if(!process.argv[3]){'));
const pre=before.replace('const js=html.split','let js=html.split').replace(' await (0,eval)(js);',`
 Object.defineProperty(E.prototype,'innerHTML',{set(html){
  const m=/id="(shot-[a-z]+)"/.exec(html);
  if(m)this.children=[new E('output'),nodes[m[1]]=new E('input',m[1])];
 }});
 const captures=[];
 globalThis.checkSurface=(lens,g,wx)=>captures.push([g,coatingMode(),lens.deepSnow,wx]);
 js=js.replace('session.capture({...lens,deepSnow:wx===5},g,ctx)','globalThis.coatingMode=()=>coating.mode;globalThis.checkSurface({...lens,deepSnow:wx===5},g,wx);session.capture({...lens,deepSnow:wx===5},g,ctx)')
 .replace(' const mainSplit=', ' globalThis.testCar=()=>[car.s,car.x,coating.mode,gravel];const mainSplit=');
 await (0,eval)(js);`);
process.argv[3]='?menu&s=1249&weather=mud&gravel';
new Function('require',pre+`
 await step(4);
 const state=testCar();assert.deepEqual(state,[1249,0,4,true]);
 const expected=[[true,4,false,4],[false,5,true,5],[true,0,false,0],[false,1,false,1]];
 assert.deepEqual(captures,expected);assert.equal(nodes.mountainShot.children.length,4);
 assert(!nodes.menuQuad.hidden&&!nodes.launch.hidden);
 const h=nodes.menuDrag,move=(x,y)=>h.onpointermove({pointerId:3,clientX:x,clientY:y});h.setPointerCapture=noop;
 h.onpointerdown({pointerId:3,button:0,preventDefault:noop});
 for(let i=0;i<100;i++)move(i*7,i*4);
 move(160,270);h.onpointerup();await step(3);
 assert.match(h.attrs['aria-label'],/25% left, 75% top/);
 assert.equal(captures.length,4);
 nodes.npPromo.click();await step(3);assert(!nodes.photo.hidden);
 assert.equal(nodes.photoCompare.value,'four');
 assert.match(nodes.qDrag.attrs['aria-label'],/25% left, 75% top/);
 assert.deepEqual(captures.slice(-4),expected);
 nodes.closePhoto.click();await step(3);assert(!nodes.launch.hidden);assert.deepEqual(testCar(),state);
 nodes.quick.click();await step(3);
 assert(nodes.launch.hidden);assert.equal(nodes.mountainShot.children.length,0);
 const atShutter=testCar();fire('keydown','KeyO');await step(3);assert.equal(nodes.photoCompare.value,'live');
 assert.deepEqual(captures.at(-1),[true,4,false,4]);assert.deepEqual(testCar(),atShutter);nodes.closePhoto.click();
 assert.deepEqual(testCar(),atShutter);
 console.log('PASS. Menu, 101 moves without recapture, split handoff, release, live studio and return.');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});`)(require);
