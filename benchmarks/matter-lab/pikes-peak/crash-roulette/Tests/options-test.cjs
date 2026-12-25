// Test the actual event handlers in the release, using the offline DOM harness.
'use strict';
const fs=require('node:fs');
const harness=fs.readFileSync(process.argv[3]||'boot06/smoke.cjs','utf8');
let before=harness.slice(0,harness.indexOf(' if(!process.argv[3]){'));
before=before.replace('const js=html.split','let js=html.split')
 .replace(' await (0,eval)(js);',`
 assert.equal(html.match(/<title>(.*?)<\\/title>/)[1],'Pikes Peak · Residen3d');
 const cache=new Map([['peak-fit-1','[2,-1]']]);
 storage.setItem=(k,v)=>cache.set(k,v);storage.getItem=k=>cache.get(k)??null;
 E.prototype.setPointerCapture=noop;
 js=js.replace(' function readPad(){',' globalThis.underTest={car,cam,changeLayer,surface};function readPad(){')
      .replace('frame.set([fitment(gravel,coating.mode,car).id,cam.exposure??1,...skySize],104);',m=>m+"globalThis.fitUniform=frame[104];");
 await (0,eval)(js);`);
process.argv[3]='?menu';
new Function('require',before+`
 const {car,cam,changeLayer,surface}=underTest;
 const {tyreKit,suspensionKit,tyreAuto,suspensionAuto,scene}=nodes;
 nodes.quick.click();await step(3);nodes.tapPause.click();await step(2);
 assert(!nodes.drivePage.hidden);
 assert.equal(car.tyreChoice,2);assert.equal(car.suspensionChoice,-1);
 const auto=(box,value)=>{box.checked=value;box.onchange()};
 const pick=(list,value)=>{assert(!list.disabled);list.value=String(value);list.onchange()};
 function shows(t,s){
  assert.equal(tyreKit.value,String(t));assert.equal(suspensionKit.value,String(s));
  assert.equal(tyreKit.disabled,tyreAuto.checked);assert.equal(suspensionKit.disabled,suspensionAuto.checked);
  assert.equal(car.kit.id===3?2:car.kit.id,t);
  assert.equal(car.kit.spring,Car.kits[s].spring);
 }
 shows(2,0);auto(tyreAuto,true);shows(0,0);
 auto(tyreAuto,false);pick(tyreKit,7);nodes.tabSetup.click();changeLayer(1,false);shows(7,1);
 assert.equal(Math.round(car.kit.lift*1000),5);await step(3);assert.equal(fitUniform,7);
 auto(suspensionAuto,false);pick(suspensionKit,8);changeLayer(5,true);shows(7,8);
 nodes.tabDrive.click();changeLayer(4,true);shows(7,8);
 auto(tyreAuto,true);changeLayer(6,false);shows(6,8);
 assert.deepEqual(JSON.parse(cache.get('peak-fit-1')),[-1,8]);
 nodes.repair.click();await step(3);shows(6,8);assert.equal(fitUniform,6);
 nodes.tapPause.click();auto(suspensionAuto,true);shows(6,6);
 for(let m=0;m<7;m++){
  changeLayer(m,false);const base=[0,1,5,4,8,7,6][m];shows(base,base);
  surface(true);const gravel=[2,2,5,4,8,7,6][m];shows(gravel,gravel)
 }
 nodes.resume.click();await step(3);
 const wx=['','Rain','Sleet','Snow','Mud','Deep snow','Ice'];
 const verify=(m,g)=>{
  assert.equal(nodes.surfaceName.textContent,(m?wx[m]+' · ':'')+(g?'Gravel':'Tarmac'));
  assert.equal(nodes.weatherMode.selectedIndex,m);
  assert.equal(car.kit.id,(g?[2,3,5,4,8,7,6]:[0,1,5,4,8,7,6])[m]);
 };
 changeLayer(0,false);
 function edge(code){
   fire('keydown',code);
   for(const fn of keys.keydown)fn({code,key:code,preventDefault:noop,stopPropagation:noop,ctrlKey:code.startsWith('Control'),repeat:true});
   fire('keyup',code)
 }
 for(const g of [false,true]){
  for(let m=0;m<7;m++){
   verify(m,g);edge('ControlLeft');verify(m,!g);edge('ControlRight');verify(m,g);
   edge('KeyY');verify((m+1)%7,g)
  }
  edge('ControlLeft')
 }
 verify(0,false);console.log('PASS. Keyboard, both Ctrl keys, repeat guard, two complete covering cycles, all 14 pairs and return to dry tarmac.');
 const pointer=(x,y)=>({pointerId:31,button:0,clientX:x,clientY:y,preventDefault:noop});
 scene.onpointerdown(pointer(55,55));scene.onpointermove(pointer(56,56));scene.onpointerup();
 assert(!cam.lockedOrbit);scene.onpointerdown(pointer(55,55));scene.onpointermove(pointer(165,87));scene.onpointerup();
 const saved={...cam.lockedOrbit};assert(saved.distance>0);
 fire('keydown','KeyX');await step(3);fire('keyup','KeyX');await step(7);
 assert.deepEqual(cam.lockedOrbit,saved);scene.onwheel({deltaY:120,preventDefault:noop});
 assert(cam.lockedOrbit.distance>saved.distance);scene.ondblclick();assert(!cam.lockedOrbit);
 assert(!failures.length);console.log('PASS. Title, saved choices, independent auto and pinned hardware, weather, recovery, wheel uniform and orbit controls.');
 process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)});`)(require);
