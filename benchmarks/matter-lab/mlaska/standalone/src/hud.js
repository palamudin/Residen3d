 let tideSpeed=120,tideSize=.08,murk=1,tint=0,bayLife,oldGauge=''
 function waterOptions(seek){
   bayLife=marineState(hour,snow,rain,wind)
   sim.postMessage({sea:{...bayLife,extent:tideSize,speed:tideSpeed,seek}})
 }
 function gauge(tide){
   const [height,current,c,s,amplitude,seeking]=tide
   const direction=amplitude<.0001?'Still':seeking?'Adjusting':!tideSpeed?'Held':Math.abs(s)<.06?(c>0?'High':'Low'):s>0?'Ebb':'Flood'
   const label=direction+' · '+(height>=.0005?'+':'')+(Math.abs(height)<.0005?'0.0':(height*100).toFixed(1))+' cm'
   if(oldGauge!==label){by('seaGauge').textContent=oldGauge=label}
 }
 by('seaMonth').onchange=e=>{
   calendarMonth=+e.target.value;lastSkyLight=null;showClock();updateSea();invalidate()
 }
 by('murk').oninput=e=>{murk=+e.target.value;by('mudLevel').textContent=murk.toFixed(2)+'×';accum=0;changed=true}
 by('seaTint').onchange=e=>{tint=+e.target.value;accum=0;changed=true}
 by('tideRate').onchange=e=>{tideSpeed=+e.target.value;waterOptions()}
 by('tideSize').oninput=e=>{tideSize=+e.target.value*.01;by('amplitude').textContent=e.target.value+' cm';waterOptions()}
 ;['toHigh','toEbb','toLow','toFlood'].forEach((id,i)=>{
   by(id).onclick=()=>{
     if(!tideSize){by('tideSize').value=8;tideSize=.08;by('amplitude').textContent='8 cm'}
     waterOptions(90*i)
     by('seaGauge').textContent=oldGauge=(paused||mode===2?'On resume':'Moving')+' · '+by(id).textContent
   }
 })
