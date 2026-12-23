// Snapshot of the paused simulation. All dynamic strings come from numbers
// or a fixed vocabulary. No state, polling or DOM writes during driving.
function telemetryMarkup(car,cam,road,stats,hasGPU,screen,gravel,auto,steeringRotation){
 const track=road(car.s),w=car.wheels;
 const fixed=(n,d=0)=>Number.isFinite(n)?Number(n.toFixed(d)).toFixed(d):'—';
 const count=n=>Number.isFinite(n)?Math.round(n).toLocaleString('en-US'):'—';
 const deg=(a,d=1)=>fixed(a*180/Math.PI,d)+'°';
 const pct=n=>fixed(n*100)+'%';
 const labels=['FL','FR','RL','RR'],names=['Front left','Front right','Rear left','Rear right'];
 const loads=w.map(v=>Number.isFinite(v.load)?Math.max(0,v.load/1000):0);
 // Every bar shares a scale. Grow it in 2 kN steps during severe impacts.
 const scale=Math.max(6,2*Math.ceil(Math.max(...loads)/2));
 const contacts=loads.filter(n=>n>0).length;
 const width=x=>fixed(100*Math.min(1,Math.max(0,x||0)),2)+'%';
 const corner=i=>`<div class="tmCorner${loads[i]?'':' tmOff'}">
  <div><span aria-label="${names[i]}">${labels[i]}</span><b>${fixed(loads[i],2)}</b> kN</div>
  <i aria-hidden="true"><i style="width:${width(loads[i]/scale)}"></i></i></div>`;
 // Front faces up. The tyre rectangles follow each actual steering angle.
 const body=`<svg class="tmCar" aria-hidden="true" viewBox="-48 0 96 180">
  <path fill="#1a2732" stroke="#637989" d="M-27 5Q0 -1 27 5Q34 7 35 29L34 57 42 61 42 64 34 64 35 145Q35 168 30 173Q0 181 -30 173Q-35 168 -35 145L-34 64 -42 64 -42 61 -34 57 -35 29Q-34 7 -27 5Z"/>
  <path fill="#0c131c" stroke="#526a7d" d="M-26 47Q0 38 26 47L21 71Q0 67 -21 71ZM-20 130H20L24 150Q0 156 -24 150ZM-28 60L-24 78V124L-28 137ZM28 60L24 78V124L28 137Z"/>
  <path stroke="#7491a5" d="M-22 13L-18 39M22 13L18 39M-33 99H-23M33 99H23M-15 76V123M15 76V123M-27 161H27"/>
  <path stroke="#dce9ef" stroke-width="3" d="M-29 13L-17 9M29 13L17 9"/>
  <path stroke="#ff5b2c" stroke-width="3" d="M-29 166L-16 169M29 166L16 169"/>
  ${w.map((v,i)=>`<rect transform="translate(${i%2?32:-32} ${i<2?36:144}) rotate(${fixed(v.steer*180/Math.PI,2)==='—'?0:fixed(v.steer*180/Math.PI,2)})" x="-5" y="-13" width="10" height="26" rx="2" stroke="#0b1119" fill="${loads[i]?'#7ad6df':'#ff5b2c'}"/>`).join('')}
 </svg>`;
 const row=(name,unit,read)=>`<tr><th scope="row">${name} <small>${unit}</small></th>${w.map(v=>`<td>${read(v)}</td>`).join('')}</tr>`;
 const pair=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
 const gear=car.gear===-1?'R':car.gear===0?'N':fixed(car.gear);
 const shadow=['Reused','Rebuilt',fixed(stats.shadowArea*100,2)+'% updated','Uncached'][Number.isInteger(stats.shadowUpdate)?stats.shadowUpdate:-1]||'—';
 const fov=stats.fov??cam.fov;
 return `<div class="tmLayout">
 <div class="tmTyres">
  <div class="tmTitle"><h3>Wheel loads</h3><span>0–${scale} kN</span><span class="${contacts<4?'tmOff':''}">${contacts}/4 grounded</span></div>
  <div class="tmAxles">${corner(0)}${body}${corner(1)}${corner(2)}${corner(3)}</div>
  <table aria-label="Wheel measurements"><thead><tr><th>Tyre</th>${labels.map((v,i)=>`<th scope="col" aria-label="${names[i]}">${v}</th>`).join('')}</tr></thead><tbody>
   ${row('Pressure','kPa',v=>fixed(v.pressure))}
   ${row('Strut','mm',v=>fixed(v.travel*1000,1))}
   ${row('Grip','%',v=>fixed(v.grip*100))}
   ${row('Grit','%',v=>fixed(v.grit*100))}
   ${row('Rut','mm',v=>fixed(v.rut*1000,1))}
  </tbody></table>
 </div>
 <div class="tmMotion">
  <div class="tmTitle"><h3>Dynamics</h3><span>${gravel?'Gravel':'Tarmac'} · ${car.direction>0?'Uphill':'Downhill'}</span><span>120 Hz</span></div>
  <div class="tmPower"><div><b>${fixed(Math.abs(car.speed)*3.6)}</b> km/h</div>
   <div><b>${gear}</b> ${auto?'Auto':'Seq'}</div>
   <div><b>${count(car.rpm)}</b> rpm</div></div>
  <i class="tmRev" aria-hidden="true"><i style="width:${width(car.rpm/7200)}"></i></i>
  <dl class="tmPairs">
   ${pair('Lateral',fixed(car.ay/9.81,2)+' g')}${pair('Tyre slip',fixed(car.slip*100,1)+'%')}
   ${pair('Slide',deg(car.slide))}${pair('Body roll',deg(car.roll+car.tumbleRoll,2))}
   ${pair('Steer',deg(car.steer))}${pair('Steering wheel',deg(steeringRotation(car)))}
   ${pair('Front slip',deg(car.frontSlip))}${pair('Peak slip',deg(car.slipPeak))}
   ${pair('Front grip',pct(car.frontGrip))}${pair('Rear grip',pct(car.rearGrip))}
   ${pair('Altitude',count(track.p[1])+' m')}${pair('Grade',fixed(track.grade*car.direction*100,1)+'%')}
  </dl>
 </div>
 <dl class="tmScene">
  ${pair(hasGPU?'WebGPU':'Lite',fixed(screen.width)+' × '+fixed(screen.height))}
  ${fov>0?pair('FOV',fixed(fov)+'°'):''}
  ${pair(hasGPU?'Draw calls':'Items',count(stats.calls))}${pair('Trees',count(stats.trees))}
  ${hasGPU?pair('SDF trees',count(stats.nearTrees))+pair('Pine parts',count(stats.pineParts))+pair('Static shadows',shadow):''}
 </dl></div>`
}
