let studioCore=null,graphics=null,gctx=null,rig={...rigs[0]},settleID=0,version=0,exporting=false;
let sampleBase,statsTime=0,thumbTime=0,sliding=false;
const cpuRefresh=cachedGraph(),gpuScreen=$('gpuSurface'),aa=$('quality');
const stillCanvas=document.createElement('canvas'),stillInk=stillCanvas.getContext('2d');
const sampleOffsets=[[.375,.125],[.875,.375],[.125,.625],[.625,.875],[.125,.375],[.625,.125],[.375,.875],[.875,.625],[.0625,.0625],[.5625,.5625],[.3125,.6875],[.8125,.9375],[.1875,.9375],[.6875,.4375],[.4375,.3125],[.9375,.0625]];
try{
 studioCore=createCore(Uint8Array.from(atob($('wasm').textContent.trim()),c=>c.charCodeAt(0)));
}catch(error){console.warn('SIMD128 unavailable',error)}
aa.value='4';
function rendererName(){
 $('backend').textContent=graphics?'Residen3d · WebGPU':studioCore?'Wasm · SIMD128':'Compatibility';
 $('runtimeNote').textContent=graphics?'Mineral data stays on the GPU. Orbit and lighting updates send a 256 B packet. Live flow adds 400 KiB per changed film.':'WebGPU is unavailable. '+(studioCore?'The CPU uses the same lighting model. Pause flow to refine a still.':'This browser is using the original shading model.');
}
async function startGPU(){
 rendererName();
 if(!studioCore||!navigator.gpu)return;
 let device,broken=false;
 function fallback(e){
   if(broken)return;
   broken=true;console.warn('WebGPU unavailable',e);graphics?.dispose();graphics=null;gpuScreen.hidden=true;rendererName();queue();
 }
 try{
   const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
   if(!adapter)return;
   device=await adapter.requestDevice({requiredFeatures:adapter.features.has('timestamp-query')?['timestamp-query']:[]});
   device.lost.then(fallback);device.addEventListener('uncapturederror',e=>fallback(e.error));
   const fmt=navigator.gpu.getPreferredCanvasFormat();
   const gpu=await makeGPU(device,studioCore,fmt,$('wgsl').textContent);
   if(broken){gpu.dispose();return}
   gctx=gpuScreen.getContext('webgpu');gctx.configure({device,format:fmt,alphaMode:'opaque'});
   graphics=gpu;aa.value='8';rendererName();queue()
 }catch(e){fallback(e);device?.destroy()}
}
function renderData(w,h,spp,ms,st,force=false){
 const now=performance.now();if(!force&&now-statsTime<180)return;statsTime=now;
 $('renderStats').textContent=w+' × '+h+'  ·  '+spp+' spp  ·  '+(Number.isFinite(ms)?ms.toFixed(2)+' ms':'no timer')+'\n'+(st?st.passes+' passes  ·  '+(st.bytes<1024?st.bytes+' B':(st.bytes/1024).toFixed(1)+' KiB')+' upload':('CPU  ·  '+(spp>1?'still':'preview'))); 
}
function prepMaterial(){
 if(!studioCore)return;
 studioCore.upload(faces,bases);
 if(live)studioCore.pack(water);
 const a=bases[0];
 sampleBase=baseMap(256);
 for(const k in sampleBase)if(ArrayBuffer.isView(sampleBase[k])){
   const b=sampleBase[k],p=a[k];
   for(let y=0,i=0;y<256;y++)for(let x=0;x<256;x++,i++)b[i]=p[(y*4+2)*1024+x*4+2]
 }
}
function geometry(w,h,dpr){
 const e=Math.sin(cam.el),c=Math.cos(cam.el),targetH=Math.max(h-189*dpr,h*.65),targetW=w*.905;
 const scale=(cam.flat?Math.min(targetH,targetW)/(cam.repeat?3:1):Math.min(targetH/(1.395*e+.25*c),targetW/1.415))*cam.zoom;
 return {w,h,scale,cx:w*.5+cam.px*dpr,cy:h*.48+cam.py*dpr-(cam.flat?0:scale*c*.125)};
}
function castAt(x,y){
 const {scale,cx,cy}=geometry(screenEl.width,screenEl.height,ratio);
 const u=(x-cx)*160/scale,v=(y-cy)*160/scale,n=1024;
 if(cam.flat){
   if(Math.max(Math.abs(u),Math.abs(v))>=80*(cam.repeat?3:1))return -1;
   return (Math.floor((u+80)*6.4)&1023)+n*(Math.floor((v+80)*6.4)&1023)
 }
 const c=Math.cos(cam.angle)||.00001,s=Math.sin(cam.angle)||.00001,e=Math.sin(cam.el),z=Math.cos(cam.el);
 const hi=Math.min((Math.sign(s)*80-u*c)/s,(Math.sign(c)*80+u*s)/c);
 const lo=Math.max((-Math.sign(s)*80-u*c)/s,(-Math.sign(c)*80+u*s)/c);
 if(hi<=lo)return -1;
 let d=Math.min((v+4.2*z)/e,hi);
 for(let i=0;i<18&&d>=lo;i++){
   const a=clamp(80+u*c+s*d,0,159.999),b=clamp(80-u*s+c*d,0,159.999);
   const j=Math.floor(a*6.4)+Math.floor(b*6.4)*n;
   const k=(a|0)+160*(b|0),g=live?water.glass[k]:0;
   const h=bases[0].height[j]*(1-.5*g)+g*((water.h[k]-1)*1.82+.55*(1-water.crack[k])-.52*sat((water.crack[k]-.36)*1.48));
   const delta=d*e-v-h*z;
   if(delta<=0)return i===0&&d===hi?-1:j;
   d-=Math.max(.135,delta/(e+.55*z))
 }
 return -1;
}
function setPacket(g,camera=cam){
 studioCore.packetFor(camera,rig,g.w,g.h,g.scale,g.cx,g.cy,live)
}
function cpuLighting(){
 const update=cpuRefresh(studioCore);
 if(update)studioCore.wasm.calculate(update)
}
let cachedImage;
function readImage(w,h){
 if(!cachedImage||cachedImage.width!==w||cachedImage.height!==h)cachedImage=new ImageData(new Uint8ClampedArray(studioCore.heap,studioCore.out,w*h*4),w,h);
 return cachedImage
}
function invalidateStill(){version++;clearTimeout(settleID)}
function draw(){
 $('freeze').hidden=!live||building;
 $('freeze').textContent=paused?'Resume flow':'Pause flow';
 if(!studioCore)return drawLegacy();
 if(exporting||!faces.length||building||!screenEl.width||!screenEl.height)return;
 invalidateStill();
 const ticket=version,w=screenEl.width,h=screenEl.height,stable=paused&&!drag&&!sliding;
 const target=+aa.value;
 const full=geometry(w,h,ratio);
 drawAxes(Math.cos(cam.angle),Math.sin(cam.angle),Math.sin(cam.el));
 if(graphics){
   try{
    if(gpuScreen.hidden){gpuScreen.hidden=false;ctx.clearRect(0,0,w,h)}
    const pass=idx=>{
     if(version!==ticket||!graphics||exporting||document.hidden)return;
     if(graphics.busy()){
       requestAnimationFrame(()=>pass(idx));return
     }
     setPacket(full);
     if(stable&&target>1){
       const p=studioCore.packet;p[56]=sampleOffsets[idx][0];p[57]=sampleOffsets[idx][1];p[58]=idx+1;
     }
     const stats=graphics.draw(gctx.getCurrentTexture().createView(),w,h);
     const more=stable&&idx+1<target;
     renderData(w,h,idx+1,stats.ms,stats,!more&&stable);
     if(more)requestAnimationFrame(()=>pass(idx+1));
     else if(stable)settleID=setTimeout(()=>{if(ticket===version)renderData(w,h,idx+1,stats.ms,stats,true)},260);
    };
    pass(0);return
   }catch(err){
     graphics.dispose();graphics=null;gpuScreen.hidden=true;rendererName();console.warn(err)
   }
 }
 const start=performance.now(),k=stable?1:Math.min(1,Math.sqrt(178000/(w*h)));
 const g=k===1?full:geometry(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)),ratio*k);
 setPacket(g);cpuLighting();
 studioCore.wasm.render(g.w,g.h,1);
 if(k===1)ctx.putImageData(readImage(w,h),0,0);
 else{
   if(layer.width!==g.w||layer.height!==g.h){layer.width=g.w;layer.height=g.h}
   ink.putImageData(readImage(g.w,g.h),0,0);ctx.drawImage(layer,0,0,w,h)
 }
 renderData(g.w,g.h,1,performance.now()-start,null,stable);
 if(!stable||target===1)return;
 let row=0,spent=0;
 // Resolve strips off-screen, so a new drag can interrupt between strips.
 function refine(){
   if(version!==ticket||document.hidden||exporting||graphics||building)return;
   if(stillCanvas.width!==w||stillCanvas.height!==h){stillCanvas.width=w;stillCanvas.height=h}
   const t=performance.now(),last=Math.min(h,row+Math.max(2,Math.floor(115000/(target*w))));
   studioCore.wasm.band(w,row,last,target);
   stillInk.putImageData(readImage(w,last-row),0,row);row=last;
   spent+=performance.now()-t;
   if(row<h)settleID=setTimeout(refine,0);
   else{ctx.drawImage(stillCanvas,0,0);renderData(w,h,target,spent,null,true)}
 }
 settleID=setTimeout(refine,145)
}
async function studioShot(canvas,flat){
 invalidateStill();exporting=true;
 const w=canvas.width,h=canvas.height,c=canvas.getContext('2d'),samples=+aa.value;
 const g=flat?{w,h,scale:w,cx:w*.5,cy:h*.5}:geometry(w,h,ratio*w/screenEl.width);
 try{
   setPacket(g,flat?{...cam,flat:true,repeat:false}:cam);cpuLighting();
   for(let y=0;y<h;){
    const end=Math.min(h,y+Math.max(4,Math.floor(630000/(samples*w))));
    studioCore.wasm.band(w,y,end,samples);
    c.putImageData(readImage(w,end-y),0,y);y=end;
    $('save').textContent='Resolving '+chip(y/h);
    if(y<h)await new Promise(r=>setTimeout(r,0))
   }
 }finally{exporting=false;queue()}
}
