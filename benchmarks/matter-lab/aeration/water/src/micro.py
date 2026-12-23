def add_micro(s,read):
 def sub(x,y):
  nonlocal s
  assert x in s,x
  s=s.replace(x,y,1)
 sub('ms:f32,fade:f32}', 'ms:f32,fade:f32,refine:f32,sprayCap:f32,tick:f32,kind:f32,extra:vec4f}')
 sub('const W_PART=',read('film.js')+'\n'+read('exchange.js')+'\nconst W_PART=')
 sub('const W_CLEAR=WATER_LIFE+`', '''const W_CLEAR=WATER_LIFE+`
@group(0) @binding(3) var<storage,read_write> slots:array<atomic<u32>>;''')
 sub('if(id.x<arrayLength(&G)){G[id.x]=Cell(','''if(id.x<4u){atomicStore(&slots[id.x],0u);}
  if(id.x<arrayLength(&G)){G[id.x]=Cell(''')
 sub('  // sizes by depth: a particle lighter', '''  if(S.refine>0.&&S.d1==0.){
    atomicMax(&KL[cidx(i32(ci.x),i32(ci.y),i32(ci.z))],i32(id.x+1u));
  }
  // sizes by depth: a particle lighter''')
 sub('  var pos=p.pos+v*S.dt;', '''  if(S.refine>0.){
    let normal=bedN(p.pos.x,p.pos.z);
    let height=p.pos.y-bedAt(p.pos.x,p.pos.z);
    // fl is shared with the disabled legacy size controller. Above
    // the wall retain the opening speed while an elongated neck thins.
    // The memory interval scales as sqrt(rho * radius^3 / sigma).
    let radius=.390796*pow(p.m,1./3.);
    let tau=clamp(sqrt(S.rho0*radius*radius*radius/max(S.sigma,1.e-7)),.006/S.sec,.06/S.sec);
    let tear=max(s0.w,-p.fl*exp(-S.dt/tau));
    p.fl=select(-tear,max(max(0.,-dot(p.v,normal)),p.fl*exp(-S.dt*.18)),height<2.2);
  }
  // A single falling sample has no internal strain or pressure. Integrate
  // it ballistically right up to the contact event, bypassing the grid wall.
  if(S.kind==1.){v=p.v-vec3f(0.,S.g*S.dt,0.);p.C=mat3x3f();p.fl=max(0.,-v.y);}
  var pos=p.pos+v*S.dt;''')
 sub('if(xn.y<b){v+=','if(S.kind==1.){if(S.refine>0.){pos.y=max(b,pos.y);}else if(pos.y<=b+.390796){pos.y=b+.390796;v.y=0.;}}else if(xn.y<b){v+=')
 sub('size:144,usage:GPUBufferUsage.UNIFORM','size:176,usage:GPUBufferUsage.UNIFORM')
 sub('simA=new Float32Array(36)','simA=new Float32Array(44)')
 sub('    a.set([u.sigma,u.time,u.velocity,u.decay],32);','''    a.set([u.sigma,u.time,u.velocity,u.decay],32);
    lab.refined=!!($('refine').checked&&!lab.pre&&!WT.on&&!st.skin&&lab.name!=='neck'&&lab.name!=='still');
    a.set([+lab.refined,sprayCapacity(st.n),lab.steps,lab.name==='rain'?1:lab.name==='shore'?2:0],36);''')
 sub("SETTLE=1;writeSim();","SETTLE=1;lab.pre=true;writeSim();lab.pre=false;")
 sub("({drop:'Drop impact", """({rain:'Single drop on a dry, smooth plate. The speed is set at release.',shore:'One shallow layer on a flat plate with initial forward motion.',drop:'Drop impact""")
 sub('  const pPart=await rp(','''  const flight=await cp('Water · flight and return',W_FLIGHT);
  const deposit=await cp('Water · split and wet',W_EXCHANGE);
  const drift=await cp('Water · film flux',F_STEP);
  const commit=await cp('Water · film update',F_COPY);
  const pickup=await cp('Water · reunite',W_PICKUP);
  const fineMass=await cp('Water · fine inventory',W_FINE_MASS);
  let film,filmOut,spray,slots,returns,sprayCap=0,filmN=0;
  const pPart=await rp(''')
 sub('for(const b of[bufP,bufG,bufC,bufB,bufA,field,dye,grain])','for(const b of[bufP,bufG,bufC,bufB,bufA,field,dye,grain,film,filmOut,spray,slots,returns])')
 sub("    if(!n||n>4194000", "    if(!n||sd.water>=1048576||n>4194000")
 sub("    bg.clear=mk(pClear,[[0,bufG],[1,bufK],[2,dye]]);", """    sprayCap=sprayCapacity(n);filmN=nx*nz*16;
    film=storage('Shore · 4 by 4',filmN*16);filmOut=storage('Shore · flux',filmN*16);
    spray=storage('Airborne liquid',sprayCap*32);
    slots=storage('Recycled water slots',4*(16+n+sprayCap));
    returns=storage('Returning droplets',n*16);
    bg.clear=mk(pClear,[[0,bufG],[1,bufK],[2,dye],[3,slots]]);
    bg.flight=mk(flight,[[0,simU],[1,spray],[2,field],[3,slots],[4,bufB],[5,film],[6,bufK],[7,returns]]);
    bg.split=mk(deposit,[[0,simU],[1,bufP],[2,field],[3,spray],[4,bufB],[5,film],[6,slots],[7,grain],[8,returns]]);
    bg.drift=mk(drift,[[0,simU],[1,film],[2,filmOut],[4,bufB]]);
    bg.commit=mk(commit,[[1,film],[2,filmOut]]);
    bg.pickup=mk(pickup,[[0,simU],[1,bufP],[2,field],[3,slots],[4,bufB],[5,film],[6,grain]]);
    bg.fineMass=mk(fineMass,[[0,film],[1,spray],[2,tally]]);""")
 sub('surf.reset({simU,camU,bufG,bufB,field,nx,ny,nz});','surf.reset({simU,camU,bufG,bufB,bufP,field,nx,ny,nz,film,spray,sprayCap});')
 sub('c.setBindGroup(0,bg.g2p);c.dispatchWorkgroups(gp);', '''c.setBindGroup(0,bg.g2p);c.dispatchWorkgroups(gp);
    if(lab.refined){
      const fs=Math.ceil(filmN/64);
      c.setPipeline(flight);c.setBindGroup(0,bg.flight);c.dispatchWorkgroups(Math.ceil(sprayCap/64));
      c.setPipeline(deposit);c.setBindGroup(0,bg.split);c.dispatchWorkgroups(gp);
      c.setPipeline(drift);c.setBindGroup(0,bg.drift);c.dispatchWorkgroups(fs);
      c.setPipeline(commit);c.setBindGroup(0,bg.commit);c.dispatchWorkgroups(fs);
      c.setPipeline(pickup);c.setBindGroup(0,bg.pickup);c.dispatchWorkgroups(Math.ceil(st.nx*st.nz/64));
    }''')
 sub('        play(false);lab.target=0;simAcc=0;REC.state();','''        play(false);lab.target=0;simAcc=0;REC.state();if(lab.name==='neck')''')
 sub("main().catch(e=>{REC.note('pageerror'", "main().catch(e=>{$('err').textContent=String(e.message||e);REC.note('pageerror'")
 sub("    $('ab').hidden=lab.name", """    $('rainPanel').hidden=lab.name!=='rain';
    $('shoreViews').hidden=lab.name!=='wide';put('viewStep','');
    const control=['still','neck'].includes(lab.name);
    for(const id of ['compareOff','compareOn','refine'])$(id).disabled=control;
    put('stopAt',control?'Control':('Pause at '+stopStep(lab.name)));
    $('ab').hidden=lab.name""")
 return s
