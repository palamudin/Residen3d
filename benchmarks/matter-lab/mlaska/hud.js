// Inline artwork keeps the offline player independent of icon fonts.
const weatherNames=['Clear Adriatic','Broken cumulus','Golden hour','Passing squall','After rain','Sea mist','Moonlit bay','Snow flurry','Dawn']
function solarClock(hour){
 const m=Math.round(hour*60)%1440
 return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
}
function weatherArt(hour,cover,rain,haze,snow){
 const night=nightFactor(hour,snow)>.55
 const morning=hour<7.3,low=!night&&(morning||hour>=17.7)
 const amber=low?'#ffc180':'#ffdf93'
 const sky=night?'#c9e2ff':amber
 const motif=(body)=>'<svg aria-hidden="true" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>'
 const sunlight='<g stroke="'+amber+'"><circle r="6.7" fill="'+amber+'" fill-opacity=".21"/><path d="M0-10v-4M0 10v4M10 0h4M-10 0h-4M7-7l3-3M7 7l3 3M-7-7l-3-3M-7 7l-3 3"/></g>'
 const moon='<g stroke="#d3e6ff"><path d="M-1-11A11 11 0 1 0 11 2 10 10 0 0 1-1-11Z" fill="#d3e6ff" fill-opacity=".16"/><path d="M7-10v5m-2.5-2.5h5M13-3h.1"/></g>'
 const cloud='<path d="M11.1 28.6a5.9 5.9 0 1 1 1.6-11.6 9 9 0 0 1 17.1 2.1 4.8 4.8 0 1 1 1 9.5Z" fill="#163947"/>'
 const sea='<path d="M4 26h32M9 30.5h10m4 0h7M15 35h10"/>'
 if(haze>=1.35&&snow<=.04&&rain<.08)
   return motif('<g transform="translate(18 13) scale(.62)">'+(night?moon:sunlight)+'</g><path d="M5 21h26M11 26h25M4 31h11m4 0h10"/>')
 if(snow>.04||rain>.035||cover>=.47){
   const back='<g transform="translate(12.5 13) scale(.73)">'+(night?moon:sunlight)+'</g>'
   let drops=''
   if(snow>.04)drops='<path d="M10 30v5m-2.2-3.7 4.4 2.4m0-2.4-4.4 2.4M26 30v5m-2.2-3.7 4.4 2.4m0-2.4-4.4 2.4M18 35h.1" stroke="#caefff" />'
   else if(rain>.46)drops='<path stroke="#a3e8ff" d="M10 29l-2 5m21-5-2 5"/><path stroke="#ffdd97" fill="#ffdf93" d="M19 24l-4 7h4l-1 6 7-10h-5l2-3Z"/>'
   else if(rain>.035)drops='<path stroke="#ace8fa" d="M13 29l-2 4m10-4-2.6 6M29 29l-2 4"/>'
   return motif(back+'<g transform="translate(0 '+(drops?-4:1)+')">'+cloud+'</g>'+drops)
 }
 if(low)return motif('<path stroke="'+sky+'" d="M10 26a10 10 0 0 1 20 0M20 12V7M10 16l-3.4-3.4M30 16l3.4-3.4M4 21l2 .5M36 21l-2 .5"/>'+sea+
     '<path stroke="'+sky+'" d="'+(morning?'M17 23l3-3 3 3':'M17 20l3 3 3-3')+'"/>')
 return motif('<g transform="translate(20 19) scale(1.05)">'+(night?moon:sunlight)+'</g>')
}
function makeWeatherPicker(by,select,setTime){
 const trigger=by('climate'),panel=by('weatherPanel'),options=by('weatherList'),slider=by('solar')
 const buttons=climates.map(([hour,cover,rain,,haze,,,snow],i)=>{
   const b=document.createElement('button')
   b.type='button'
   b.innerHTML=weatherArt(hour,cover,rain,haze,snow)+'<span>'+weatherNames[i]+'</span><time>'+solarClock(hour)+'</time>'
   b.onclick=e=>{
     if(trigger.disabled)return
     select(i)
     close(!e?.detail)
     if(e?.detail)by('bay').focus()
   }
   options.appendChild(b)
   return b
 })
 function close(restore=false){
   if(panel.hidden)return
   panel.hidden=true
   trigger.setAttribute('aria-expanded','false')
   if(restore)trigger.focus({preventScroll:true})
 }
 function show(){
   if(trigger.disabled)return
   by('controls').hidden=true
   panel.hidden=false
   trigger.setAttribute('aria-expanded','true')
   buttons[Number(trigger.value)].focus({preventScroll:true})
 }
 trigger.onclick=()=>panel.hidden?show():close(true)
 slider.oninput=()=>{if(!trigger.disabled)setTime(slider.value)}
 const dismiss=e=>{if(!panel.hidden&&!by('weather').contains(e.target))close()}
 document.addEventListener?.('pointerdown',dismiss)
 document.addEventListener?.('focusin',dismiss)
 panel.onkeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return}
   const i=buttons.indexOf(e.target)
   if(i<0)return
   const n=buttons.length
   const dest={ArrowDown:(i+1)%n,ArrowUp:(i+n-1)%n,Home:0,End:n-1}[e.key]
   if(dest!==undefined){e.preventDefault();e.stopPropagation();buttons[dest].focus()}
 }
 function update(i,hour,cover,rain,wind,haze,snow){
   const fields=[hour,cover,rain,wind,haze,snow]
   const active=fields.every((v,k)=>Math.abs(v-climates[i][k===5?7:k])<.00001)
   const label=active?weatherNames[i]:'Custom weather'
   const time=solarClock(hour)
   const title=label+' · '+time
   trigger.value=String(i)
   trigger.title=title
   trigger.setAttribute?.('aria-label','Weather and light · '+title)
   by('weatherMark').innerHTML=weatherArt(hour,cover,rain,haze,snow)
   by('solarTime').textContent=by('clock').textContent=time
   slider.value=hour
   buttons.forEach((b,j)=>b.setAttribute?.('aria-pressed',String(active&&i===j)))
 }
 return {update,close}
}

// Camera presets beyond the original seven are available as inspection shortcuts.
const viewKeys=['1','2','3','4','5','6','7','8','9','0','T','R','G','B','L','K','I','J','P','U','Y','N','O']
const droneIndex=6
function makeViewBar(by,shots,choose){
 const buttons=shots.slice(0,7).map(([title],i)=>{
   const b=document.createElement('button')
   b.innerHTML='<span class="shortcut">'+viewKeys[i]+'</span><span class="viewName">'+title+'</span>'
   b.title=viewKeys[i]+'  '+title
   b.setAttribute?.('aria-label',title)
   b.setAttribute?.('aria-keyshortcuts',viewKeys[i])
   b.onclick=()=>{choose(i);b.blur()}
   by('shots').appendChild(b)
   return b
 })
 return i=>{
   by('spot').textContent=shots[i][0]
   by('directions').textContent=i===droneIndex?'Drag to orbit  ·  Right-drag to pan  ·  Scroll to approach  ·  Double-click to focus  ·  Z for overhead':'Drag to look  ·  Scroll to zoom  ·  WASD to fly  ·  H to hide'
   buttons.forEach((b,j)=>{
     b.classList.toggle('chosen',i===j)
     b.setAttribute?.('aria-pressed',String(i===j))
   })
 }
}

// Pointer coordinates are CSS pixels. Render scale must not change the
// angle, picked position, pan speed or pinch response.
function bindLook(canvas,isDrone,drone,publish,look,zoomLens){
 const fingers=new Map()
 let lastTap=null
 function aim(x,y){
   const r=canvas.getBoundingClientRect()
   if(drone.focus(2*(x-r.left)/r.width-1,1-2*(y-r.top)/r.height,r.width/r.height))publish()
 }
 function pair(){
   const [a,b]=fingers.values()
   return [(a.x+b.x)*.5,(a.y+b.y)*.5,Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))]
 }
 function reset(){fingers.clear();lastTap=null}
 canvas.onpointerdown=e=>{
   if(fingers.size>=2||(!isDrone()&&e.button!==0))return
   fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey,start:e.timeStamp,travel:0})
   if(fingers.size===2){for(const f of fingers.values())f.travel=Infinity;lastTap=null}
   canvas.setPointerCapture(e.pointerId)
   canvas.focus()
 }
 canvas.onpointermove=e=>{
   const f=fingers.get(e.pointerId)
   if(!f)return
   const two=fingers.size===2,old=two&&pair()
   const dx=e.clientX-f.x,dy=e.clientY-f.y
   f.x=e.clientX;f.y=e.clientY;f.travel+=Math.hypot(dx,dy)
   if(two){
     const [x,y,gap]=pair()
     const delta=Math.log(old[2]/gap)/.0014
     if(!isDrone()){zoomLens(delta);return}
     drone.pan(x-old[0],y-old[1],canvas.clientHeight)
     drone.zoom(delta)
   }else if(!isDrone()){look(dx,dy);return}
   else if(f.pan)drone.pan(dx,dy,canvas.clientHeight)
   else drone.orbit(-dx*.005,dy*.005)
   publish()
 }
 canvas.onpointerup=e=>{
   const f=fingers.get(e.pointerId)
   fingers.delete(e.pointerId)
   if(!f||!isDrone()||f.pan||f.travel>6||e.timeStamp-f.start>340){lastTap=null;return}
   if(lastTap&&e.timeStamp-lastTap.t<380&&Math.hypot(f.x-lastTap.x,f.y-lastTap.y)<18){
     aim(f.x,f.y);lastTap=null
   }else lastTap={x:f.x,y:f.y,t:e.timeStamp}
 }
 canvas.onlostpointercapture=e=>fingers.delete(e.pointerId)
 canvas.onpointercancel=reset
 canvas.oncontextmenu=e=>{if(isDrone())e.preventDefault()}
 canvas.onwheel=e=>{
   e.preventDefault()
   const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1)
   if(!isDrone()||e.altKey){zoomLens(pixels);return}
   drone.zoom(pixels);publish()
 }
 return reset
}
