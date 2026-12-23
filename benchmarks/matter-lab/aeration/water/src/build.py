from pathlib import Path
import json
from ui import ui
P=Path(__file__).parent
def read(name):return (P/name).read_text(encoding='utf-8')
s=ui(read('Wide-original.txt'))
def sub(a,b,n=1):
 global s
 assert s.count(a)>=n,(a,s.count(a))
 s=s.replace(a,b,n)
def region(a,b,r):
 global s
 i=s.index(a);j=s.index(b,i+len(a));s=s[:i]+r+s[j:]
# No embedded remote log store, remote settings or uploads.
region("  async function flush()", "  addEventListener('error'", "  function flush(){}\n  function apply(){}\n")
region("  paint();setInterval", "  return{L,note", "  status='Local only';paint();\n")
region("  async function ship()", "  function one()", "  async function ship(){shipMsg='Held for local download';say(msg)}\n")
sub("const W_CLEAR=",read('water.js')+read('air.js')+read('balance.js')+"\nconst W_CLEAR=")
cells=(P.parent.parent/'src'/'cells.wgsl').read_text(encoding='utf-8')
assert 'fn mlFoam(' in cells
surface=read('surface.js').replace('/* @cells */',json.dumps(cells).replace('</','<\\/'))
sub("const W_PART=",surface+"\nconst W_PART=")
sub("const SIMRATE=",read("cases.js")+"\nconst SIMRATE=")
sub('x2:f32}', 'x2:f32,sigma:f32,sec:f32,ms:f32,fade:f32}')
sub('const W_CLEAR=`','const W_CLEAR=WATER_LIFE+`')
sub('var density=0.;','var density=0.;var grad=vec3f(0.);')
sub('density+=dec(G[i].m)*wt;', '''let m=dec(G[i].m);
    density+=m*wt;
    let dr=ci+vec3f(f32(gx),f32(gy),f32(gz))-.5-p.pos;
    grad+=4.*wt*dr*clamp(m/S.rho0,0.,1.);''')
sub('let term=stress*(-volume*4.*S.dt);','''// Continuum surface stress integrated by the same APIC transfer as pressure.
  // A liquid interface pulls tangentially. Suppress solid/ghost boundaries.
  let mag=length(grad);
  if(S.sigma>0.&&mag>.002&&p.pos.x>S.pistonX+1.5&&p.pos.x<S.nx-3.&&p.pos.y>bedAt(p.pos.x,p.pos.z)+1.){
    let n=grad/mag;
    let nn=mat3x3f(n*n.x,n*n.y,n*n.z);
    let I=mat3x3f(1.,0.,0.,0.,1.,0.,0.,0.,1.);
    // Integrate only where there is actual liquid support. An isolated
    // parcel never gets an unbounded force from a tiny grid density.
    let supported=smoothstep(.07,.43,density/S.rho0);
    // Liquid-only quadrature m/rho samples roughly dc/c on the
    // half-interface c=[1/2,1]. Normalize by integral ln(2).
    stress+=(I-nn)*(1.44269504*S.sigma*mag*supported);
  }
  let term=stress*(-volume*4.*S.dt);''')
sub('const W_G2P=W_SIM+`','''const W_G2P=W_SIM+WATER_LIFE+`
@group(0) @binding(8) var<storage,read> Field:array<vec4f>;
@group(0) @binding(9) var<storage,read_write> grain:array<Grain>;''')
sub('var v=vec3f(0.);var B=', '''let s0=Field[cidx(i32(ci.x),i32(ci.y),i32(ci.z))];
  let branch=max(1u,u32(s0.z));
  var advAir=0.;var advWeight=0.;
  var v=vec3f(0.);var B=''')
sub('let c=G[cidx(i32(cx.x),i32(cx.y),i32(cx.z))];','''let j=cidx(i32(cx.x),i32(cx.y),i32(cx.z));
    let c=G[j];
    let ft=Field[j];
    if(ft.x>.003){advAir+=wt*ft.y;advWeight+=wt;}''')
sub('p.C=B*4.;','''p.C=B*(4.*S.affine);
  // Matter Lab carries the branch and the last few milliseconds of local
  // stretching with each parcel. Healing is reversible on contact.
  let we=S.rho0*s0.w*s0.w/max(S.sigma,1.e-8);
  let tick=grain[id.x];let before=tick.code&7u;
  let rebound=select(0u,1u,before>=4u&&branch<4u);
  let detach=select(0u,1u,before>0u&&before<4u&&branch>=4u);
  let code=branch|((min(16383u,((tick.code>>3u)&16383u)+detach))<<3u)|
                  (min(32767u,(tick.code>>17u)+rebound)<<17u);
  let load=smoothstep(.04,.31,s0.w*S.ms)*smoothstep(.4,8.,we);
  let memory=max(load,tick.damage*exp(-15.*S.dt*S.sec));
  let life=Grain(id.x,code,memory,clamp(advAir/max(.0001,advWeight),0.,1.));
  grain[id.x]=life;''')
sub('c2.pos=q2;P[nid]=c2;', 'c2.pos=q2;P[nid]=c2;grain[nid]=Grain(nid,branch,life.damage,life.dose);')
sub('size:128,usage:GPUBufferUsage.UNIFORM','size:144,usage:GPUBufferUsage.UNIFORM')
sub('simA=new Float32Array(32)','simA=new Float32Array(36)')

sub("const pPart=await rp(",'''const surf=await buildSurface({device,fmt,depthFmt,mod});
  const airMod=await mod('Water · air exchange',W_AIR);
  const sumMod=await mod('Water · gas ledger',W_BALANCE);
  const kernel=(module,entryPoint)=>device.createComputePipeline({label:entryPoint,layout:'auto',compute:{module,entryPoint}});
  const reactAir=kernel(airMod,'react'),moveAir=kernel(airMod,'transport');
  const localSum=kernel(sumMod,'localSum'),totalSum=kernel(sumMod,'totalSum');
  const liquid=await cp("Matter · velocity links",W_LIQUID), countMass=await cp("Matter · parcel tally",W_MASS);
  const pPart=await rp(''')
sub('for(const x of info.messages)if(x.type===\'error\')REC.note(\'gpu-shader-error\',name+\' @\'+x.lineNum+\':\'+x.linePos+\' \'+x.message)}catch(e){}return m', '''for(const x of info.messages)if(x.type==='error')throw Error(name+' @'+x.lineNum+':'+x.linePos+' '+x.message)}catch(e){throw e}return m''')
sub('  function reset(){\n    for(const b of[bufP,bufG,bufC,bufB,bufA])',read('run.js')+'''
  function reset(){
    lab.name=$('mlCase').value;lab.serial++;lab.steps=0;lab.last=null;lab.trail=[];lab.step=false;lab.target=0;
    $('ab').hidden=lab.name!=='neck';put('abResult','');
    lab.lastCount=-Infinity;lab.waiting=false;
    $('err').textContent='';$('mlStatus').textContent='Preparing the water field…';
    for(const b of[bufP,bufG,bufC,bufB,bufA,field,dye,grain])''')
sub("const sc=st.sc=CORE.makeScene(", """lab.units=waterUnits(val('mm'),SCL,val('sigma'),val('airLife'));
    const fixed=fixture(lab.name);
    if(lab.name==='neck')G0=0;
    if(fixed)SETTLE=0;
    const sc=st.sc=fixed?tank(lab.name):CORE.makeScene(""")
sub('setupInput();if(sc.scene===2)',"""if(!fixed)setupInput();else{
      st.L=1e6;st.S=0;st.pred={type:lab.name};
      $('pred').textContent=({drop:'Drop impact · gravity and a downward initial velocity over a flat pool.',neck:'Free ligament · no gravity or gas · equal opposite starting velocities.',still:'Flat bed · stationary piston and still water.'})[lab.name];
    }
    if(sc.scene===2)""")
sub('const type=val(\'input\'),tabOk=sc.scene===0', "const type=val('input'),tabOk=!fixed&&sc.scene===0")
sub('const sd=CORE.seed(sc,{K:',"""if(Math.max(nx,ny,nz)>device.limits.maxTextureDimension3D||nx*ny*nz>Math.min(4194000,Math.floor(device.limits.maxStorageBufferBindingSize/16)))throw Error('Grid too large for the live 3D volume. Reduce depth, length or width and reset.');
    const sd=addSpecimen(lab.name,sc,CORE.seed(sc,{rnd:labRng(sc.feat?.seed||1),K:""")
sub("dam:type===2?", "dam:!fixed&&type===2?")
sub("pmax:val('wts')}:null}),n=", """pmax:val('wts')}:null})),n=""")
sub("WT.on=sd.free>0;", """if(!n||n>4194000||pa.byteLength>device.limits.maxStorageBufferBindingSize)throw Error('Particle capacity exceeded. Choose a smaller tank and reset.');
    WT.on=sd.free>0;""")
sub('bg.clear=mk(pClear,[[0,bufG],[1,bufK]]);',"""const nCells=nx*ny*nz;
    grain=storage('Matter · liquid sites',n*16);
    field=storage('Matter · local branches',nCells*16);
    airState=storage('Gas · fine, coarse, wet, drained',nCells*16);
    mixedGas=storage('Gas · intermediate',nCells*16);
    budget=storage('Gas · source, loss and transfers',nCells*16);
    airGroups=Math.ceil(nCells/1024);
    partialGas=storage('Gas · local reduction',airGroups*32);
    bg.reactAir=mk(reactAir,[[0,simU],[1,bufG],[2,airState],[3,mixedGas],[4,bufB],[6,budget]]);
    bg.moveAir=mk(moveAir,[[0,simU],[1,bufG],[2,airState],[3,mixedGas]]);
    bg.localSum=mk(localSum,[[0,airState],[1,budget],[2,partialGas]]);
    bg.totalSum=mk(totalSum,[[2,partialGas],[3,gasTotal]]);
    bg.clear=mk(pClear,[[0,bufG],[1,bufK],[2,dye]]);
    bg.liquid=mk(liquid,[[0,simU],[1,bufG],[2,field],[3,lut],[4,bufB],[6,airState]]);
    bg.mass=mk(countMass,[[0,simU],[1,bufP],[2,grain],[3,tally],[6,field]]);
    surf.reset({simU,camU,bufG,bufB,field,nx,ny,nz});""")
sub('[2,bufG],[3,bufK]]);bg.p2g2=mk(pP2G2,[[0,simU],[1,bufP],[2,bufG]]);','[2,bufG],[3,bufK]]);bg.p2g2=mk(pP2G2,[[0,simU],[1,bufP],[2,bufG],[4,bufB]]);')
sub('[6,bufF],[7,bufT]]);','[6,bufF],[7,bufT],[8,field],[9,grain]]);')
region('    if(!cam.init){cam.init=true;', "    $('map').hidden", "    if(!cam.init)focusWater();\n")
sub("BAKE.rec=(sc.scene>=1||tabOk)", "BAKE.rec=(fixed||sc.scene>=1||tabOk)")

sub("a[22]=(st.t<SETTLE&&val('input')!==2)?0.9:1;device.queue.writeBuffer(simU,0,a)", """a[22]=(st.t<SETTLE&&val('input')!==2)?0.9:1;
    const u=lab.units=waterUnits(val('mm'),SCL,val('sigma'),val('airLife'));
    a.set([u.sigma,u.time,u.velocity,u.decay],32);
    device.queue.writeBuffer(simU,0,a)""")
sub('const dt=val(\'dt\');st.t+=dt;st.piston=pistonAt(st.t);writeSim();',"""const dt=val('dt');st.t+=dt;lab.steps++;
    st.piston=fixture(lab.name)?{x:P0,v:0}:pistonAt(st.t);writeSim();""")
sub('    c.setPipeline(pG2P);',"""    if(lab.steps>0){
      c.setPipeline(reactAir);c.setBindGroup(0,bg.reactAir);c.dispatchWorkgroups(gc);
      c.setPipeline(moveAir);c.setBindGroup(0,bg.moveAir);c.dispatchWorkgroups(gc);
    }
    c.setPipeline(liquid);c.setBindGroup(0,bg.liquid);c.dispatchWorkgroups(gc);
    c.setPipeline(pG2P);""")
sub("const wantReplay=val('source')===1", "const wantReplay=!fixture(lab.name)&&val('source')===1")
sub('}else if(st.play&&!','}else if(lab.step){lab.step=false;substep();st.frame++;}\n    else if(st.play&&!')
sub('if(n>12){n=12;simAcc=0}else simAcc-=n*dt;', '''if(n>12){n=12;simAcc=0}else simAcc-=n*dt;
      if(!n&&!lab.steps)n=1;
      if(lab.target)n=Math.min(n,lab.target-lab.steps);''')
sub('if(st.t>=st.cycleEnd)endCycle()', '''if(lab.target&&lab.steps===lab.target){
        play(false);lab.target=0;simAcc=0;REC.state();
        saveWater(true).catch(e=>put('err',e.message))
      }
      if(st.t>=st.cycleEnd)endCycle()''')
sub('const mode=REP?Math.max(1,val(\'mode\')):',"const mode=REP?Math.min(2,Math.max(1,val('mode'))):")
sub('    if(!HEAD){const r=',"""    const readMass=recordMass(e,now);
    if(!HEAD&&mode>=3)surf.prepare(e,{eye,width:w,height:h,time:st.t*lab.units.time});
    if(!HEAD){const r=""")
sub('    const quads=(st.nx-1)',"""    if(mode>=3)surf.draw(r);else{
    const quads=(st.nx-1)""")
sub('    r.end();}', '    }r.end();}')
sub('    if(doRead){reading=true;',"""    if(readMass)readMass();
    if(doRead){reading=true;""")
sub('  reset();window.__ready',"""  bindLab();
  $('mlImpactView').click();window.__ready""")
sub('window.__flume={st,cam,OBS,REC,WREC,device}', 'window.__flume={st,cam,OBS,REC,WREC,device,lab}')
sub("window.__walk&&window.__walk(dReal);","if(!lab.steps&&!REP)writeSim();window.__walk&&window.__walk(dReal);")
sub("  const sigNow=()=>[","  const sigNow=()=>['mm','sigma','scale',")
sub("    requestAnimationFrame(frame);\n    const w=", """    requestAnimationFrame(frame);
    if(lab.blocked||queued>=2){lastT=now;return}
    const w=""")
sub('    if(readMass)readMass();',"""    queued++;device.queue.onSubmittedWorkDone().then(()=>queued--,()=>queued--);
    if(readMass)readMass();""")
sub("  function reset(){\n    lab.name", """  function reset(){
    lab.blocked=true;try{resetLab();lab.blocked=false}catch(e){$('err').textContent=e.message;$('mlStatus').textContent='Setup paused';throw e}
  }
  function resetLab(){
    lab.name""")

sub("WebGPU is not available in this browser.", "Enable WebGPU hardware acceleration or open the included local launcher in Chrome or Edge.")
sub("Math.sqrt(st.D/G0)).toFixed(1)", "Math.sqrt(st.D/(G0||.1))).toFixed(1)")

sub("    else writeSim();", """    else if(!lab.steps){substep();st.frame++}
    else writeSim();""")

region("  // sending: each finished run", "  async function ship()", "  // Keep recorded columns locally until download.\n")
region('    say(`packing', '      say(`saved', """    say(`packing ${list.length} runs…`);
    try{const pk=await pack(list),name=`wide-flume-${new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')}.zip`;
      const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(pk.blob);a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);saved+=list.length;
""")
sub('% of real time','% of playback target')
sub("bedFlat:f32","affine:f32")
sub("a[10]=BEDFLAT;", "a[10]=lab.name==='drop'||lab.name==='still'?.6:1;")
sub("    if(!cam.init)focusWater();", """    if(lab.name==='drop'||lab.name==='still'){
      // Hold the incoming drop outside the active range. Damp only the
      // shared pool during initialization, then release it at t=0.
      st.n=sd.base??sd.n;SETTLE=1;writeSim();
      const init=device.createCommandEncoder();
      const c=init.beginComputePass();
      for(let k=0;k<250;k++)encodeStep(c);
      c.end();init.clearBuffer(grain);
      device.queue.submit([init.finish()]);
      st.n=sd.n;SETTLE=0;writeSim();
    }
    if(!cam.init)focusWater();""")
sub("    const e=device.createCommandEncoder(),c=e.beginComputePass(),cells=st.nx*st.ny*st.nz,gp=", """    const e=device.createCommandEncoder(),c=e.beginComputePass();
    encodeStep(c);c.end();device.queue.submit([e.finish()]);WT.cur=1-WT.cur;
  }
  function encodeStep(c){
    const cells=st.nx*st.ny*st.nz,gp=""")
sub("    c.end();device.queue.submit([e.finish()]);WT.cur=1-WT.cur;", "")
sub("for(const el of document.querySelectorAll('input[type=range],select'))o[el.id]=+el.value;", """for(const el of document.querySelectorAll('input,select'))o[el.id]=el.type==='checkbox'?el.checked:el.id==='mlCase'?el.value:+el.value;""")
sub("$('bPlay').onclick=()=>{st.play=!st.play;$('bPlay').textContent=st.play?'Pause':'Play';", "$('bPlay').onclick=()=>{play(!st.play);")
# All callers use at most a two-cell halo. Keep the dividend nonnegative
# to avoid backend-dependent signed remainder on the periodic seam.
sub('((z%nz)+nz)%nz','((z+nz)%nz)',2)
from micro import add_micro
s=add_micro(s,read)
sub('bg.grid=mk(pGrid,[[0,simU],[1,bufG],[4,bufB],[5,bufA]])','bg.grid=mk(pGrid,[[0,simU],[1,bufG],[4,bufB],[5,bufA],[7,pushU]])')
sub("lab.name=$('mlCase').value;lab.serial++", "lab.force=0;lab.pressing=null;lab.name=$('mlCase').value;lab.serial++")
sub('bufA,field,dye,grain,film,filmOut,spray,slots,returns','bufA,field,airState,mixedGas,budget,partialGas,grain,film,filmOut,spray,slots,returns')
sub('bg.clear=mk(pClear,[[0,bufG],[1,bufK],[2,dye],[3,slots]])','bg.clear=mk(pClear,[[0,bufG],[1,bufK],[3,slots]])')
sub('bufP,field,nx,ny,nz,film,spray,sprayCap});','bufP,field,nx,ny,nz,film,spray,sprayCap,airState});')
sub('    device.queue.writeBuffer(simU,0,a)',"""    const force=lab.force>0||lab.pressing!=null;
    if(force||lab.lastForce!==false){
      const pulse=force?[lab.pushX,st.still,lab.pushZ,val('pushSpeed')]:[0,0,0,0];
      device.queue.writeBuffer(pushU,0,new Float32Array(pulse));
      if(lab.force>0)lab.force-=a[3]*u.time;
      lab.lastForce=force;
    }
    a.set([val('airGain'),val('foamLife'),val('slip'),val('breakup')],40);
    device.queue.writeBuffer(simU,0,a)""")

(P.parent/'index.html').write_text(s,encoding='utf-8',newline='\n')
