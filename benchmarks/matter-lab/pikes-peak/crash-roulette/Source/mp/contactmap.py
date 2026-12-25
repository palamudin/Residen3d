# Refresh only within the active telemetry pane. The renderer and the
# high-frequency driving HUD never allocate a map or touch its DOM.
i=s.index('.tmAxles{display:grid;')
j=s.index('#telemetryVisual table',i)
s=s[:i]+''' .tmAxles{display:grid;grid-template-columns:minmax(0,1fr) 89px minmax(0,1fr);gap:0 13px;height:183px;align-items:center;background:radial-gradient(ellipse 42% 85% at center,#23333e80,transparent)}
.tmCar{width:100%;height:160px;fill:none;stroke-width:1.4;grid-column:2;grid-row:1/3}
.tmCorner{min-width:0;font-size:14px;color:var(--tmLabel)}
.tmCorner div{gap:5px;white-space:nowrap}
.tmCorner span,.tmCorner strong{font-size:13px;color:var(--tone);letter-spacing:.6px;text-transform:uppercase}
.tmCorner span{margin-right:auto}
.tmCorner strong{font-weight:normal;font-size:12px}
.tmCorner b,.tmPower b{font:normal 26px/1 Race,Impact,sans-serif;color:#f5f9fc}
.tmCorner .tmPads{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;margin-top:6px}
.tmPads em{display:block;color:#adc0d2;font-style:normal;letter-spacing:.65px;text-align:center;font-size:10px;line-height:1.35}
.tmPads em i{display:block;height:6px;margin-bottom:3px;background:linear-gradient(90deg,var(--tone) var(--pct),#30404f var(--pct));border-radius:1px}
.tmCorner .tmHint{color:#b4c3d2;font-size:13px;margin-top:4px;justify-content:space-between}
.tmCorner .tmHint span{font-size:12px;letter-spacing:0;color:#b4c3d2;text-transform:none}
.tmRev,.tmRev i{display:block;background:#2b3946}
@container (max-width:365px){
 .tmCorner strong,.tmCorner .tmHint,.tmCorner .tmHint span{font-size:11px;letter-spacing:0}
 .tmCorner .tmHint{gap:2px}
 .tmPads em{font-size:9px;letter-spacing:0}
}
@container (max-width:300px){
 .tmTyres .tmTitle .tmUnit{display:none}
 .tmCorner div{gap:2px}
 .tmTyres .tmAxles{grid-template-columns:minmax(0,1fr) 50px minmax(0,1fr);column-gap:6px}
 .tmCorner strong,.tmCorner .tmHint,.tmCorner .tmHint span{font-size:10px}
 .tmCorner .tmHint span{display:none}
}
''' +s[j:]
i=s.index(' const loads=w.map(',s.index('function telemetryMarkup('))
j=s.index(' // Front faces up.',i)
s=s[:i]+''' const fraction=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
 const width=x=>fixed(100*fraction(x),2)+'%';
 const samples=w.map((v,i)=>{
  const p=v.contact?.active===false?{}:v.contact||{},load=Number.isFinite(v.load)?Math.max(0,v.load/1000):0;
  const lost=v.lost||p.type==='lost'||!!(car.hubMask&(1<<i));
  const type=lost?'lost':p.type==='air'||!(load>0)?'air':
   ['edge','sidewall','rim'].includes(p.type)?p.type:'tread';
  const down=type!=='air'&&!lost;
  const tone={tread:'#7ad6df',edge:'#ffcf71',sidewall:'#ff9e57',rim:'#ff744e',air:'#b4c3d2',lost:'#ff6445'}[type];
  const state={tread:'Tread',edge:'Edge',sidewall:'Sidewall',rim:'Rim',air:'Air',lost:'Lost'}[type];
  const gap=lost?null:Number.isFinite(p.gap)?Math.max(0,p.gap):down?0:null;
  const lanes=[0,1,2].map(k=>down?fraction(p.lanes?.[k]??(type==='tread'?1:0)):0);
  const grip=down?fraction(p.grip??(type==='tread'?1:0)):0;
  return {type,state,tone,lost,down,gap,lanes,grip,load:down?load:0}
 });
 const contacts=samples.filter(q=>q.down).length;
 const corner=i=>{
  const q=samples[i],left=i%2===0;
  const titles=left?['Outer','Centre','Inner']:['Inner','Centre','Outer'];
  const gap=q.gap==null?'—':q.gap>=1?fixed(q.gap,2)+' m':fixed(q.gap*1000,q.gap<.01?1:0)+' mm';
  return `<div class="tmCorner" data-contact="${q.type}" style="--tone:${q.tone}">
   <div><span aria-label="${names[i]}">${labels[i]}</span><strong>${q.state}</strong></div>
   <div><b>${fixed(q.load,2)}</b> kN</div>
   <div class="tmPads">${q.lanes.map((n,k)=>`<em aria-label="${titles[k]} ${pct(n)}" title="${titles[k]} ${pct(n)}"><i style="--pct:${width(n)}"></i>${['OUT','MID','IN'][left?k:2-k]}</em>`).join('')}</div>
   <div class="tmHint">${q.lost?'Detached':`<span>Gap</span>${gap}`}</div></div>`
 };
 const stamp=(v,i)=>{
  const q=samples[i],p=v.contact?.active===false?null:v.contact;
  const x=Number.isFinite(p?.x)&&!q.lost?Math.max(-41,Math.min(41,p.x*40)):(i%2?32:-32);
  const y=Number.isFinite(p?.z)&&!q.lost?Math.max(16,Math.min(164,90-p.z*40)):(i<2?36:144);
  const turn=Number.isFinite(v.steer)?v.steer*180/Math.PI:0;
  return `<g transform="translate(${fixed(x,2)} ${fixed(y,2)}) rotate(${q.lost?0:fixed(turn,2)})" stroke="${q.tone}">
   ${q.lost?'<path stroke-width="3" d="M-5 -6L5 6M-5 6L5 -6"/>':`<rect x="-6" y="-13" width="12" height="26" rx="2" fill="#0a1018" ${q.down?'':'stroke-dasharray="3 3"'}/>
    ${q.lanes.map((n,k)=>`<path stroke-width="2.2" d="M${k*3.3-3.3} ${-10*n}v${20*n}"/>`).join('')}`}</g>`
 };
''' +s[j:]
i=s.index('  ${w.map((v,i)=>`<rect transform="translate(',i)
j=s.index(' </svg>`;',i)
s=s[:i]+"  ${w.map(stamp).join('')}\n"+s[j:]
patch('<h3>Wheel loads</h3><span>0–${scale} kN</span>','<h3>Contact map</h3><span class="tmUnit">Normal load</span>')
patch('>${contacts}/4 grounded</span>', '>${contacts}/4 loaded</span>')
patch("${w.map(v=>`<td>${read(v)}</td>`).join('')}","""${w.map((v,i)=>`<td>${samples[i].lost?'—':read(v,samples[i])}</td>`).join('')}""")
patch("${row('Patch','%',v=>fixed(v.grip*100))}","""${row('Contact','%',(v,q)=>fixed(100*q.grip))}""")
patch("${row('Peak μy','',v=>fixed(fitment(gravel,coating.mode,car).lat*v.grip,2))}","""${row('Peak μy','',(v,q)=>fixed(fitment(gravel,coating.mode,car).lat*v.grip*q.grip,2))}""")
patch("${row('Slip','%',v=>fixed((v.kappa||0)*100,1))}","""${row('Slip','%',(v,q)=>q.down?fixed((v.kappa||0)*100,1):'—')}""")
patch("if(!$('telemetry').hidden)readTelemetry()", """if(paused&&activePage===4){
    readTelemetry();
    $('telemetryVisual').innerHTML=telemetryMarkup(car,cam,road,stats,hasGPU,screen,gravel,auto,steeringRotation)
   }""")
