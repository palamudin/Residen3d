"""Add a single two-axis photo wipe and a direct frozen studio shot."""
from pathlib import Path

def apply(s):
    def patch(old,new):
        nonlocal s
        assert s.count(old)==1,(s.count(old),old)
        s=s.replace(old,new)
    patch('#photo.clean .wipe{display:none}', '#photo.clean .wipe,#photo.clean #quad{display:none}\n'+Path('mp/promo.css').read_text())
    patch('<div id="proof"><canvas id="print" aria-label="Photo preview"></canvas></div>', '''<div id="proof"><canvas id="print" aria-label="Photo preview"></canvas>
   <div id="quad" class="surfaceQuad" hidden>
    <b id="q0">Mud<small>Gravel</small></b><b id="q1">Deep snow<small>Tarmac</small></b>
    <b id="q2">Dry<small>Gravel</small></b><b id="q3">Rain<small>Tarmac</small></b>
    <button type="button" id="qDrag" title="Drag both splits · Arrows move · Shift moves faster · Double-click to centre">
     <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M10 8l4-4 4 4m-8 12 4 4 4-4M8 10l-4 4 4 4m12-8 4 4-4 4"/><circle cx="14" cy="14" r="1" fill="currentColor"/></svg>
    </button>
   </div>
  </div>''')
    patch('<option value="road">Gravel / Tarmac</option>', '<option value="road">Gravel / Tarmac</option><option value="four">Four surfaces</option>')
    patch('const wipe=attachWipe(stage,value=>{wipe.set(value);composite()});','const wipe=attachWipe(stage,value=>{wipe.set(value);composite()});\n'+Path('mp/studio.js').read_text())
    patch("compare.value='live';camera()", "defaults();camera()")
    patch('changes(compare,()=>{wipe.set(50);update()});','changes(compare,()=>{wipe.set(50);split.set(.5,.5);surfaceUI();update()});')
    patch("stage.style.height=live.h*scale+'px'", "stage.style.height=live.h*scale+'px';if(!quad.hidden)split.guides()")
    patch('if(!pair)return;\n  const [a,b]=pair', '''if(!pair)return;
  if(pair.length===4){
   const [qx,qy]=split.point,w=plate.width,h=plate.height,x=Math.round(w*qx),y=Math.round(h*qy);
   for(let i=0;i<4;i++){
    const X=i&1?x:0,Y=i>1?y:0,W=i&1?w-x:x,H=i>1?h-y:y;
    if(W&&H)ctx.drawImage(pair[i],X,Y,W,H,X,Y,W,H)
   }
   split.guides();return
  }
  const [a,b]=pair''')
    patch('function frame(g,develop=true){\n    const index=+g;', '''function frame(g,develop=true,m=live.weather){
    const index=2*m+Number(g);''')
    patch('live.capture(lens,g,entry.pic);', '''surfaceFrame(live,lens,g,m,entry.pic)''')
    i=s.index("   if(mode==='road'){\n    pair=[frame(true),frame(false)];")
    j=s.index('   composite();save.disabled=false;',i)
    s=s[:i]+'''   surfaceUI();
   if(mode==='four'){
    pair=weather(zones).map((wx,i)=>frame(!(i&1),true,wx))
   }else if(mode==='mix'){
    pair=mix.map(el=>frame(!!(+el.value&1),true,+el.value>>1))
   }else if(mode==='road'){
    const [a,b]=weather(duo);
    pair=[frame(true,true,a),frame(false,true,b)];
    wipe.labels('Gravel','Tarmac')
   }else{
    const v=+single.value,g=v<0?live.gravel:!!(v&1),m=v<0?live.weather:v>>1;
    pair=mode==='grade'?[frame(g,false,m),frame(g,true,m)]:[frame(g,true,m)];
    if(mode==='grade')wipe.labels('Original','Edited')
   }
   wipe.slider.hidden=pair.length!==2;quad.hidden=pair.length!==4;
   // Keep up to four source surfaces. Discard obsolete images at high resolutions.
   for(const k of raw.keys())if(raw[k]&&!touched.has(k)&&raw.filter(Boolean).length>4){
    for(const c of [raw[k].pic,prints[k]])if(c)c.canvas.width=c.canvas.height=0;
    raw[k]=prints[k]=null
   }
''' +s[j:]
    patch('const key=JSON.stringify(grade);','const key=JSON.stringify(grade),touched=new Set();')
    patch('const index=2*m+Number(g);','const index=2*m+Number(g);touched.add(index);')
    patch('wipe.slider.hidden=true;fit();reset();', 'wipe.slider.hidden=quad.hidden=true;fit();reset();')
    # Software mode keeps its live budget. Photos can use the actual viewport,
    # and project the full inspection mesh instead of enlarging a car sprite.
    patch('shrink=Math.min(1,764/w,480/h)', 'shrink=cam.photo?Math.min(1,2560/w,1440/h):Math.min(1,764/w,480/h)')
    patch('meshView=!inside&&!cam.rear&&(external||','meshView=!inside&&!cam.rear&&(external||cam.photo&&cam.mode===0||')
    patch('return {render,dust,busy:false}', '''return {render,dust,busy:false,releaseStill(){
   if(body?.img){body.layer.width=body.layer.height=0;body.img=body.rgba=body.depth=null}
  }}''')
    patch('function photograph(){', 'function photograph(promo=false,title=false){\n  promo=promo===true;')
    patch('const prior=paused,model=Object.create(car),stamp=sceneTime;', 'const prior=paused,model=promo?new Car():Object.create(car),stamp=promo?8.72:sceneTime;')
    patch('const chase=crashViews.get(car);\n  const w=screen.width,h=screen.height;', '''const chase=!promo&&crashViews.get(car);
  if(title){
   const cap=hasGPU?3840:1600;
   const k=Math.min(devicePixelRatio||1,cap/Math.max(innerWidth,innerHeight),Math.sqrt((hasGPU?8294400:1296000)/(innerWidth*innerHeight)));
   screen.width=Math.max(2,Math.round(innerWidth*k));screen.height=Math.max(2,Math.round(innerHeight*k))
  }else if(!hasGPU){
   const scale=Math.min(devicePixelRatio||1,2560/innerWidth,1440/innerHeight,(navigator.deviceMemory||8)<4?1280/Math.max(innerWidth,innerHeight):2);
   if(innerWidth*scale>screen.width+1){screen.width=Math.floor(innerWidth*scale);screen.height=Math.max(2,Math.floor(innerHeight*scale))}
  }
  const w=screen.width,h=screen.height;
  if(promo){
   // The test pose belongs exclusively to this shot. Leave the live car alone.
   model.reset(252,1);model.x=.45;model.course=0;model.yaw=.27;
   const prev=coating.mode;
   try{coating.set(0);model.settle(true)}finally{coating.set(prev)}
   model.wheels[0].steer=model.wheels[1].steer=-.21;
   Object.assign(mount,{mode:0,light:0,drone:null,rear:false,freeOrbit:true,orbit:-.56,raise:.72,zoom:.84,fov:lim(Math.round(51*h/w),37,82)})
  }''')
    patch('cam:mount,car:model,gravel,w,h,hasGPU,busy:()=>renderer.busy,', 'cam:mount,car:model,gravel:promo||gravel,promo,weather:promo?0:coating.mode,w,h,hasGPU,busy:()=>renderer.busy,')
    patch('frame(performance.now());\n  if(!location.search', """frame(performance.now());
  if(params.has('promo')&&!['bench','inspect','menu','demo','drone'].some(k=>params.has(k)))photograph(true);
  if(!location.search""")
    return s
