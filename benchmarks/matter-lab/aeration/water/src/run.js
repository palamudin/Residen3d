  const storage=(label,size)=>device.createBuffer({label,size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST});
  const lut=storage('Liquid · 6 links × support × tension',4096),tally=storage('Mass by branch',80);
  device.queue.writeBuffer(lut,0,liquidLaw());
  const pushU=device.createBuffer({size:16,label:'Liquid impulse',usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const gasTotal=storage('Gas · sampled total',32);
  let field,airState,mixedGas,budget,partialGas,airGroups,grain,queued=0;
  function put(id,x){if($(id).textContent!==String(x))$(id).textContent=String(x)}
  function play(p){st.play=p;put('bPlay',p?'Pause':'Play');if(p)put('abResult','')}
  const stage=size=>device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  function recordMass(e,now){
    put('mlTime',(st.t*lab.units.time).toFixed(3)+' s');put('mlFps',fps||'—');
    if(lab.shot?.serial===lab.serial){
      const {title,step}=lab.shot;
      put('mlShot',title+(lab.target?' · '+lab.steps+' / '+step+' steps':(!st.play&&lab.steps===step?' · paused at '+step+'. Toggle foam to compare.':' · step '+lab.steps)));
    }else put('mlShot','Choose a close-up or press Pulse to disturb the water in view.');
    const noPush=!!REP||['rain','shore','neck'].includes(lab.name);
    $('coast').disabled=$('pulse').disabled=$('disturb').disabled=noPush;
    if(noPush&&$('disturb').checked){$('disturb').checked=false;cv.style.cursor='grab'}
    put('mlScale',+(lab.units.dx*1000).toFixed(2)+' mm');
    if(REP){put('mlStatus','Legacy column replay · material state unavailable');put('airBudget','Live flow required');for(const k of ['airFine','airCoarse','foamWet','foamDry','mlAir','mlWe','mlMass','br1','br2','br3','br4','br5'])put(k,'—');return}
    if(lab.waiting||(!st.play&&lab.steps===lab.last?.step)||(st.play&&now-lab.lastCount<135))return;
    lab.waiting=true;lab.lastCount=now;
    const version=lab.serial,n=WT.water,t=st.t*lab.units.time,step=lab.steps,unit=lab.units;
    const rb=stage(144);e.clearBuffer(tally);
    const p=e.beginComputePass();p.setPipeline(countMass);p.setBindGroup(0,bg.mass);p.dispatchWorkgroups(Math.ceil(st.n/64));
    p.setPipeline(fineMass);p.setBindGroup(0,bg.fineMass);p.dispatchWorkgroups(Math.ceil(Math.max(sprayCap,filmN)/64));
    p.setPipeline(localSum);p.setBindGroup(0,bg.localSum);p.dispatchWorkgroups(airGroups);
    p.setPipeline(totalSum);p.setBindGroup(0,bg.totalSum);p.dispatchWorkgroups(1);p.end();
    e.copyBufferToBuffer(gasTotal,0,rb,112,32);
    e.copyBufferToBuffer(tally,0,rb,0,80);e.copyBufferToBuffer(slots,16,rb,80,32);
    return async()=>{
      try{
        await rb.mapAsync(GPUMapMode.READ);
        if(version!==lab.serial||REP)return;
        const buf=rb.getMappedRange(),q=new Uint32Array(buf),v=new Float32Array(buf)[7],sum=(q[0]+q[10]+q[12])/4096;
        const we=unit.sigma>0?RHO0*v*v/unit.sigma:null;
        const gas=airSummary(new Float32Array(buf,112,8),unit.dx,sum);
        const air=gas.concentration,hist=[...q.slice(1,6),q[10],q[12]].map(x=>x/4096);
        const mm=unit.dx*1000,h=q[11]?mm*q[10]/(1024*q[11]):0,area=q[11]*mm*mm/16;
        put('mlFine',lab.refined?(mm/4).toLocaleString('en')+' mm':'Off');
        put('mlDepth',h.toFixed(3)+' mm');put('mlSpray',q[13].toLocaleString('en'));
        put('mlArea',area>=1000?(area/100).toFixed(1)+' cm²':area.toFixed(1)+' mm²');
        put('mlInfo',lab.refined?(q[20].toLocaleString('en')+' emitted · '+(q[22]+q[23]).toLocaleString('en')+' returned · '+q[25].toLocaleString('en')+' film transfers'+(q[24]?' · '+q[24]+' at capacity':'')):'Bulk solver only. Select Rain impact or Shoreline spread for a controlled comparison.');
        put('airFine',airLabel(gas.fine));put('airCoarse',airLabel(gas.coarse));
        put('foamWet',airLabel(gas.wet));put('foamDry',airLabel(gas.dry));
        put('airBudget',airDescription(gas));
        lab.last={step,t,gas,waterUnits:sum,massKg:sum*unit.kg,counts:hist,sites:q[8],air,peakWeber:we,invalid:q[9]+q[16],filmCells:q[11],meanDepthMm:h,filmMm2:area,sprayCount:q[13],emitted:q[20],landed:q[22],reunited:q[23],capacityHits:q[24]};
        lab.trail.push(lab.last);if(lab.trail.length>1800)lab.trail.shift();
        if(!sum){play(false);put('err','No water in the parcel tally. Reset to retry.');return}
        const pct=f=>(f>0&&f<.0001?'<0.01':(100*f).toFixed(f<.01?2:1))+'%';
        for(let k=1;k<=7;k++)put('br'+k,pct(hist[k-1]/sum));
        put('mlMass',(100*sum/n).toFixed(2)+'%');put('mlAir',pct(air));
        put('mlWe',we===null?'σ off':we>999?we.toExponential(1):we.toFixed(2));
        const valid=sum===n&&!q[9]&&!q[16]&&sum===hist.reduce((a,b)=>a+b,0);
        if(!valid){play(false);put('err','Water inventory mismatch. Paused at step '+step+'. Reduce the solver time step or restart.')}
        const note=st.skin?'Skin mass only':lab.name==='neck'?'Zero gravity':lab.name==='drop'?'Impact':lab.name==='still'?'Still tank':'Live volume';
        put('mlStatus',note+' · '+(sum*unit.kg).toLocaleString('en',{maximumSignificantDigits:5})+' kg · '+step.toLocaleString()+' steps');
      }finally{rb.destroy();if(lab.serial===version)lab.waiting=false}
    }
  }
  // A full local snapshot. Bin by current site position and form disjoint
  // groups through six face links with the original periodic z boundary.
  // Smoothing never adds synthetic volume to this independent mass audit.
  async function saveWater(inspect=false){
    if(REP){put('mlStatus','Switch to Live solver to export water vectors.');return}
    if(lab.blocked||!lab.steps)return;
    play(false);
    const version=lab.serial,ns=st.n,nx=st.nx,ny=st.ny,nz=st.nz,u=lab.units;
    const e=device.createCommandEncoder(),extra=inspect?0:filmN*16+sprayCap*32+64;
    const gasBytes=inspect?0:nx*ny*nz*16,rb=stage(ns*96+extra+gasBytes*2);
    if(!inspect){
      e.copyBufferToBuffer(airState,0,rb,ns*96+extra,gasBytes);
      e.copyBufferToBuffer(budget,0,rb,ns*96+extra+gasBytes,gasBytes);
      e.copyBufferToBuffer(film,0,rb,ns*96,filmN*16);
      e.copyBufferToBuffer(spray,0,rb,ns*96+filmN*16,sprayCap*32);
      e.copyBufferToBuffer(slots,0,rb,ns*96+extra-64,64)
    }
    e.copyBufferToBuffer(bufP,0,rb,0,ns*80);e.copyBufferToBuffer(grain,0,rb,ns*80,ns*16);
    device.queue.submit([e.finish()]);if(!inspect)put('mlStatus','Measuring connected water…');
    try{
      await rb.mapAsync(GPUMapMode.READ);if(lab.serial!==version)return;
      const data=rb.getMappedRange(),pos=new Float32Array(data,0,ns*20),g=new Uint32Array(data,ns*80),f=new Float32Array(data,ns*80);
      const cells=new Map(),key=(x,y,z)=>(x*ny+y)*nz+(z+nz)%nz;
      let water=0,detached=0,rejoined=0;
      for(let i=0;i<ns;i++){
        const j=20*i;if(pos[j+1]<0)continue;
        const x=Math.floor(pos[j]),y=Math.floor(pos[j+1]),z=Math.floor(pos[j+2]),m=pos[j+3],code=g[4*i+1],id=key(x,y,z);
        let r=cells.get(id);
        if(!r){r=[x,y,z,0,0,0,0,0,0,0,0,0,0,0,0];cells.set(id,r)}
        r[3]+=m;r[4]+=m*pos[j+4];r[5]+=m*pos[j+5];r[6]+=m*pos[j+6];r[7]+=m*f[4*i+3];
        r[8]+=m*f[4*i+2];r[9+(code&7)]+=m;water+=m;
        detached+=(code>>>3)&16383;rejoined+=code>>>17;
      }
      const bulk=water,shore=[],beads=[];
      let filmQ=0,sprayQ=0,counters=null;
      if(!inspect){
        const F=new Int32Array(data,ns*96,filmN*4),D=new Float32Array(data,ns*96+filmN*16,sprayCap*8);
        for(let k=0;k<filmN;k++){
          const j=4*k,m=F[j];if(!m)continue;filmQ+=m;
          shore.push([Math.floor(k/(nz*4)),k%(nz*4),m,m*u.dx*1000/1024,F[j+1]*u.velocity/m,F[j+2]*u.velocity/m])
        }
        for(let k=0;k<sprayCap;k++){
          const j=k*8,m=D[j+3];if(!m)continue;sprayQ+=m;
          beads.push([D[j],D[j+1],D[j+2],m,D[j+4]*u.velocity,D[j+5]*u.velocity,D[j+6]*u.velocity,D[j+7]])
        }
        const c=new Uint32Array(data,ns*96+extra-64,16);
        counters={emitted:c[4],emittedQuanta:c[5],landed:c[6],reunited:c[7],capacityHits:c[8],deposits:c[9],pickups:c[10]};
        water+=(filmQ+sprayQ)/4096
      }
      if(water!==WT.water)throw Error('Snapshot mass mismatch');
      let groups=[];
      for(const r of cells.values()){
        if(r[9])continue;
        const id=groups.length+1,run=[r],s=[id,0,0,0,0,0];r[9]=id;
        for(let ix=0;ix<run.length;ix++){
          const a=run[ix],[x,y,z]=a;
          s[1]++;s[2]+=a[3];s[3]+=a[4];s[4]+=a[5];s[5]+=a[6];
          for(const k of [key(x-1,y,z),key(x+1,y,z),key(x,y-1,z),key(x,y+1,z),key(x,y,z-1),key(x,y,z+1)]){
            const b=cells.get(k);if(b&&!b[9]){b[9]=id;run.push(b)}
          }
        }
        for(let j=3;j<=5;j++)s[j]*=u.kg*u.velocity;
        groups.push(s)
      }
      groups.sort((a,b)=>b[2]-a[2]);
      const linked=lab.name==='neck'?linkedMass(pos,ns,nz):null;
      if(inspect){
        const largest=linked.slice(0,6).join(' + ');
        put('abResult','Step 170 · '+linked.length+(linked.length===1?' group':' groups')+' at 2-cell reach. Mass units '+largest+(linked.length>6?' …':'')+' of '+water+'.');
        return
      }
      const airField=new Float32Array(data,ns*96+extra,gasBytes/4),book=new Float32Array(data,ns*96+extra+gasBytes,gasBytes/4);
      const totals=new Float64Array(8);
      for(let a=0;a<airField.length;a++){totals[a%4]+=airField[a];totals[4+a%4]+=book[a]}
      const payload={format:'MatterLab.Water.04',airVolumesML:airSummary(totals,u.dx,water),
        airBasis:'Ambient gas per grid volume. Integer x, y, z use cell centers. Missing entries are zero.',
        airFieldColumns:['x','y','z','fine','coarse','wet','dry'],
        gasSizesMm:[.35,1.8],refined:!!lab.refined,quantaPerUnit:4096,
        inventory:{bulk,film:filmQ/4096,spray:sprayQ/4096},counters,filmGrid:4,
        filmColumns:['ix','iz','quanta','depth_mm','vx_m_s','vz_m_s'],shore,
        sprayColumns:['x_cells','y_cells','z_cells','quanta','vx_m_s','vy_m_s','vz_m_s','age_s'],beads,experiment:lab.name,dimensions:[nx,ny,nz],elapsedSeconds:st.t*u.time,step:lab.steps,
        source:'Wide MLS-MPM + Matter Lab liquid law',units:u,material:BRANCH_NAMES.slice(1),params:REC.L.params,
        water,initial:WT.water,kg:water*u.kg,sites:ns,skinOnly:!!st.skin,
        localBranchEvents:{detached,rejoined,note:'Transitions to/from sparse classes per current slot. Adaptive merges can retire event histories.'},
        distanceGroups:linked?{radiusCells:2,massUnits:linked,atOneAndAHalfCells:linkedMass(pos,ns,nz,1.5)}:null,
        grouping:'Bulk only. Six-neighbour flood fill on occupied post-transport particle bins, periodic Z. No optical threshold. Local branch labels come from the preceding grid gather.',
        groupColumns:['id','cells','massUnits','px_kg_m_s','py_kg_m_s','pz_kg_m_s'],groups,
        cellColumns:['x','y','z','massUnits','vx_m_s','vy_m_s','vz_m_s','localAirRatio','stretchMemory','group',...BRANCH_NAMES.slice(1)],sampledHistory:lab.trail};
      // Write in chunks to keep peak string memory bounded.
      const parts=[JSON.stringify(payload).slice(0,-1)+',"cells":['];let piece='',first=true;
      for(const row of cells.values()){
        for(let j=4;j<=8;j++)row[j]=+(row[j]*(j<=6?u.velocity:1)/row[3]).toFixed(7);
        piece+=(first?'':',')+JSON.stringify(row);first=false;
        if(piece.length>250000){parts.push(piece);piece=''}
      }
      parts.push(piece+'],"airField":[');piece='';first=true;
      for(let j=0;j<airField.length;j+=4){
        if(!(airField[j]+airField[j+1]+airField[j+2]+airField[j+3]>0))continue;
        const a=j/4;
        const row=[Math.floor(a/(ny*nz)),Math.floor(a/nz)%ny,a%nz,...Array.from(airField.subarray(j,j+4),v=>+v.toPrecision(7))];
        piece+=(first?'':',')+JSON.stringify(row);first=false;
        if(piece.length>250000){parts.push(piece);piece=''}
      }
      parts.push(piece+']}');
      const blob=new Blob(parts,{type:'application/json'}),a=document.createElement('a');
      a.download='Flume-'+lab.name+'-'+lab.steps+'.json';a.href=URL.createObjectURL(blob);a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);
      put('mlStatus',groups.length+' connected groups · '+cells.size.toLocaleString()+' occupied cells · paused');
    }finally{rb.destroy()}
  }
  function disturbAt(x,z,duration){
    if(REP||['rain','shore','neck'].includes(lab.name))return false;
    const a=Math.max(st.piston.x+2,Math.min(st.nx-3,x));
    lab.pushX=a;lab.pushZ=Math.max(1.,Math.min(st.nz-1.,z));lab.force=duration;
    lab.shot=null;lab.target=0;play(true);
    return true;
  }
  function aimAtWater(e){
    const r=cv.getBoundingClientRect();
    const u=(e.clientX-r.left-r.width*.5)/r.height*.6186725;
    const v=(r.height*.5-e.clientY+r.top)/r.height*.6186725;
    const s=Math.sin(cam.pitch),c=Math.cos(cam.pitch),a=Math.sin(cam.yaw),b=Math.cos(cam.yaw);
    if(s-c*v<.02)return false;
    const t=(cam.ty+cam.dist*s-st.still)/(s-c*v);
    const along=cam.dist*c-t*(c+s*v);
    return t>0&&disturbAt(cam.tx+along*a+b*u*t,cam.tz+along*b-a*u*t,.009);
  }
  function bindLab(){
    $('coast').onclick=()=>{
      if(!disturbAt(cam.tx,cam.tz,.027))return;
      $('airGain').value='0';$('airGain').dispatchEvent(new Event('input'));
      lab.target=lab.steps+35;lab.shot={serial:lab.serial,step:lab.target,title:'Air supply off'};
    };
    $('pulse').onclick=()=>disturbAt(cam.tx,cam.tz,.027);
    $('disturb').onchange=()=>{cv.style.cursor=$('disturb').checked?'crosshair':'grab';lab.pressing=null};
    $('copyAir').onclick=async()=>{
      const a=lab.last;if(!a||!a.gas||REP)return;
      const g=a.gas;
      const report=['Matter Lab Water 04 · '+lab.name+' · step '+a.step+' · '+a.t.toFixed(4)+' s',
        'Water '+a.waterUnits+' / '+WT.water+' units · '+a.sites+' parcels · '+a.invalid+' invalid',
        'Mean air / water '+(100*a.air).toFixed(4)+'% · '+$('mlFps').textContent+' fps',
        'Fine '+airLabel(g.fine)+' · coarse '+airLabel(g.coarse)+' · wet '+airLabel(g.wet)+' · drained '+airLabel(g.dry),
        'Surfaced '+airLabel(g.through)+' · fragmented '+airLabel(g.split),
        airDescription(g),
        'Grid '+st.nx+' × '+st.ny+' × '+st.nz+' · pitch '+(lab.units.dx*1000).toFixed(1)+' mm · '+cv.width+' × '+cv.height].join('\n');
      try{await navigator.clipboard.writeText(report);put('copyAir','Copied');setTimeout(()=>put('copyAir','Copy stats'),1400)}
      catch{const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([report],{type:'text/plain'}));link.download='Water-04-stats.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
    };

    function modeHint(){
      const labels={5:'Submerged air · navy → cyan → yellow',6:'Foam layer · navy → mint → white',7:'Cyan · fine bubbles     Amber · coarse bubbles'};
      const hint=labels[val('mode')];$('modeHint').hidden=!hint;put('modeHint',hint||'');
    }
    $('mode').addEventListener('change',modeHint);
    function experiment(){
      const k=$('mlCase').value,fixed=fixture(k);
      const putValue=(id,x)=>{$(id).value=String(x);$(id).dispatchEvent(new Event('input'))};
      for(const [key,x] of Object.entries({scene:fixed?0:2,source:0,input:k==='dam'?2:0,D:fixed?8:12,nz:24,fric:.02,scale:1,mm:k==='neck'?2:k==='rain'?4:8,wts:0,dt:fixed?.10:.12,lenD:19,widD:3,shoreK:0,Hh:.6,seed:1,slopeN:10,bar:0,swing:4,speed:k==='rain'?.1:fixed?.2:1,K:10,mu:.05}))putValue(key,x);
      for(const key of ['newT','trk','cut'])$(key).checked=false;
      modeHint();cam.init=false;WREC.stop();reset();play(true)
    }
    $('mlCase').addEventListener('change',()=>{
      $('refine').checked=true;
      $('sigma').value='72.7';$('sigma').dispatchEvent(new Event('input'));
      $('airLife').value='0.55';$('airLife').dispatchEvent(new Event('input'));
      experiment()
    });
    function shorelineView(bank){
      $('mlCase').value='wide';$('refine').checked=true;$('mode').value='3';
      $('sigma').value='72.7';$('sigma').dispatchEvent(new Event('input'));
      $('airLife').value='.55';$('airLife').dispatchEvent(new Event('input'));
      experiment();
      const [tx,ty,tz,pitch,yaw,dist]=bank?[132,14.68,30.7,.42,1.50,9]:[158,15.38,22,.002,1.572,18];
      Object.assign(cam,{init:true,tx,ty,tz,pitch,yaw,dist});
      lab.target=bank?920:50;
      put('viewStep','Step '+lab.target);
    }
    $('channelView').onclick=()=>shorelineView(false);
    $('shoreView').onclick=()=>shorelineView(true);
    function foamView(wide){
      if(!val('airGain')){$('airGain').value='1';$('airGain').dispatchEvent(new Event('input'))}
      $('mlCase').value=wide?'wide':'drop';
      $('mode').value='3';$('mlFoamOn').checked=true;
      if(!val('mlFoamGain')){
        $('mlFoamGain').value='1';$('mlFoamGain').dispatchEvent(new Event('input'));
      }
      $('mlCase').dispatchEvent(new Event('change'));
      const [tx,ty,tz,pitch,yaw,dist]=wide?[136,15.8,20,.69,.64,32]:[25,11.44,12,.72,.17,18.2];
      Object.assign(cam,{init:true,tx,ty,tz,pitch,yaw,dist});
      lab.target=wide?1250:75;
      lab.shot={serial:lab.serial,step:lab.target,title:wide?'Breaker':'Impact'};
    }
    $('mlImpactView').onclick=()=>foamView(false);
    $('mlBreakerView').onclick=()=>foamView(true);
    function refineTest(enabled){
      const k=$('mlCase').value;
      const name=['neck','still'].includes(k)?'shore':k;
      $('mlCase').value=name;$('refine').checked=enabled;$('mode').value='3';
      experiment();lab.target=stopStep(name)
    }
    $('compareOff').onclick=()=>refineTest(false);$('compareOn').onclick=()=>refineTest(true);
    function comparison(value){
      $('mlCase').value='neck';$('sigma').value=value;$('sigma').dispatchEvent(new Event('input'));
      $('mode').value=3;experiment();lab.target=170;put('abResult','Running to step 170…');
    }
    $('abOn').onclick=()=>comparison(72.7);
    $('abOff').onclick=()=>comparison(0);
    $('mlFocus').onclick=()=>{
      if(fixture(lab.name)){focusWater();return}
      const o=OBS.summary();cam.tx=Math.max(10,Math.min(st.nx-10,o.crestX||st.shore));cam.ty=st.still+st.D*.25;cam.tz=st.nz*val('secz');
      cam.yaw=-.52;cam.pitch=.29;cam.dist=Math.max(st.D*5,st.nz*1.24);
    };
    const tick=()=>{play(false);lab.target=0;put('abResult','');lab.step=true;if(REP)REP.step(val('dt'))};
    $('mlStep').onclick=tick;
    $('mlSave').onclick=()=>{REC.state();saveWater().catch(e=>put('err',e.message))};
    window.addEventListener('keydown',e=>{
      if(/INPUT|BUTTON|SELECT|TEXTAREA/.test(e.target?.tagName||''))return;
      if(e.code==='KeyP'&&!e.repeat)play(!st.play);
      if(e.code==='Period')tick();
    });
    for(const k of ['bSet','bRec','bTer','scene','input'])$(k).addEventListener(k[0]==='b'?'click':'change',()=>{
      if(fixture(lab.name)){$('mlCase').value='wide';lab.name='wide';cam.init=false;$('scene').value='2'}
      if(k==='input')$('mlCase').value=val('input')===2?'dam':'wide';
    },true);
    $('bReset').addEventListener('click',()=>play(true));
  }
