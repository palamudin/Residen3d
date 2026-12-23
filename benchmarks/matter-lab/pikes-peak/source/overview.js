// Free Drive overview. All geometry is in 450 × 244 logical canvas units.
// Cache the surveyed road, elevation shading and labels together. Dragging
// only performs a nearest-segment query and redraws the two position markers.
function makeCourseMap(canvas,onPick){
 const W=450,H=244,segments=2048,step=END/segments;
 const c=Math.cos(.324),s=Math.sin(.324);
 let sheet,track,scale,ox,oy,dragId=null;
 const point=station=>{
  const [x,,z]=road(Math.max(0,Math.min(END,station))).p;
  return [ox+scale*(c*z-s*x),oy-scale*(s*z+c*x)];
 };
 function dot(ctx,x,y,r,color,edge,width=1){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  if(edge){ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke()}
 }
 function relief(ctx){
  ctx.fillStyle='#111a23';ctx.fillRect(0,0,W,H);
  if(typeof dem!=='function'||typeof DEM_BOUNDS==='undefined')return;
  // Invert the same rotation used for the road. Fade at the surveyed
  // boundary so the clamped DEM edges never stretch beyond the source.
  const [west,east,north,south]=DEM_BOUNDS;
  const w=sheet.width,h=sheet.height,pixels=ctx.createImageData(w,h);
  const line=new Float32Array(w);
  for(let j=0,i=0;j<h;j++){
   const v=((j+.5)*H/h-oy)/scale;
   let left=0;
   for(let k=0;k<w;k++){
    const u=((k+.5)*W/w-ox)/scale,x=-s*u-c*v,z=c*u-s*v;
    const fade=Math.max(0,Math.min(1,Math.min(x-west,east-x,z-north,south-z)/390));
    const y=dem(x,z),dx=k?y-left:0,dy=j?y-line[k]:0;
    left=y;line[k]=y;
    const slope=Math.sqrt(dx*dx+dy*dy);
    const iso=Math.max(0,1-Math.abs((y+40)%80-40)/(.4+1.36*slope));
    const ink=fade*(4+Math.min(11,Math.max(-6,(dx+dy)*1.15))+iso*16);
    pixels.data[i++]=12+ink;pixels.data[i++]=19+ink*1.19;
    pixels.data[i++]=28+ink*1.26;pixels.data[i++]=255;
   }
  }
  ctx.putImageData(pixels,0,0);
 }
 function bake(){
  ox=oy=0;scale=1;
  track=Array.from({length:segments+1},(_,i)=>point(step*i));
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
  for(const [x,y] of track){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
  scale=Math.min((W-54)/(r-l),(H-58)/(b-t));
  ox=(W-scale*(r+l))/2;oy=(H-scale*(b+t))/2;
  for(const p of track){p[0]=p[0]*scale+ox;p[1]=p[1]*scale+oy}
  sheet=document.createElement('canvas');
  sheet.width=canvas.width;sheet.height=canvas.height;
  const ctx=sheet.getContext('2d');
  ctx.scale(sheet.width/W,sheet.height/H);
  relief(ctx);
  const km=1000*scale;
  ctx.beginPath();
  for(let x=ox%km;x<W;x+=km){ctx.moveTo(x,0);ctx.lineTo(x,H)}
  for(let y=oy%km;y<H;y+=km){ctx.moveTo(0,y);ctx.lineTo(W,y)}
  ctx.strokeStyle='#b8d6ec18';ctx.lineWidth=.65;ctx.stroke();
  // The course runs left to right. Geographic north is the -Z axis.
  ctx.save();ctx.translate(26,25);ctx.rotate(Math.atan2(s,-c));
  ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(-6,-5);ctx.lineTo(-3,0);ctx.lineTo(-6,5);
  ctx.fillStyle='#e0e8f1';ctx.fill();ctx.restore();
  ctx.fillStyle='#d8e2ec';ctx.font='bold 10.5px Bar, sans-serif';ctx.textBaseline='middle';
  ctx.fillText('N',38,25);
  ctx.beginPath();ctx.moveTo(63,22);ctx.lineTo(63,27);ctx.lineTo(63+km,27);ctx.lineTo(63+km,22);
  ctx.strokeStyle='#d8e2ec';ctx.lineWidth=1.2;ctx.stroke();
  ctx.font='11px Bar, sans-serif';ctx.fillText('1 km',69+km,25);
  ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
  ctx.moveTo(...track[0]);
  for(let i=1;i<track.length;i++)ctx.lineTo(...track[i]);
  ctx.lineWidth=5.3;ctx.strokeStyle='#030910dc';ctx.stroke();
  ctx.lineWidth=2.5;ctx.strokeStyle='#f9fbff';ctx.stroke();
  // Label only turns with clear space. Connecting strokes follow their
  // station even if the course samples are re-filtered.
  const labels=[
   ['Start Line',-11,-24,'left'],['Horseshoe',-11,24,'right'],
   ['Blue Sky',-10,-30,'center'],['Glen Cove',9,31,'center'],
   ['Devils Playground',-25,-55,'right'],['Boulder Park',-24,-9,'right'],
   ['Summit',-26,-13,'right']
  ];
  for(const [name,dx,dy,align] of labels){
   const entry=LANDMARKS.find(p=>p[1]===name);if(!entry)continue;
   const end=!entry[0]||name==='Summit';
   const [x,y]=point(name==='Summit'?END:entry[0]);
   const tx=x+dx,ty=y+dy;
   ctx.beginPath();ctx.moveTo(x,y);
   if(align==='right')ctx.lineTo(tx+6,ty);
   else ctx.lineTo(x,ty-Math.sign(dy)*8);
   ctx.strokeStyle=end?'#d9e2ee':'#a0b1c4';ctx.lineWidth=.85;ctx.stroke();
   dot(ctx,x,y,end?4.5:3.1,'#1a2937','#f8fafc',end?2:1.4);
   ctx.textAlign=align;
   ctx.font=end?'bold 12px Bar, sans-serif':'12px Bar, sans-serif';
   ctx.lineWidth=3;ctx.strokeStyle='#0f1921de';ctx.fillStyle=end?'#fff':'#d0dce7';
   const text=end?name.toUpperCase():name;
   ctx.strokeText(text,tx,ty);ctx.fillText(text,tx,ty);
  }
 }
 function pick(e){
  if(!sheet)return;
  const box=canvas.getBoundingClientRect();
  const x=(e.clientX-box.left)*W/box.width,y=(e.clientY-box.top)*H/box.height;
  let best=Infinity,station=0;
  for(let i=0;i<segments;i++){
   const a=track[i],b=track[i+1],u=b[0]-a[0],v=b[1]-a[1];
   const mx=x-a[0],my=y-a[1];
   const t=Math.max(0,Math.min(1,(mx*u+my*v)/(u*u+v*v||1)));
   const d=(mx-u*t)**2+(my-v*t)**2;
   if(d<best){best=d;station=(i+t)*step}
  }
  // A deliberate endpoint tap should win over the final tight hairpin.
  const near=p=>(x-p[0])**2+(y-p[1])**2<64;
  if(near(track[0]))station=0;
  else if(near(track[segments]))station=END;
  onPick(station);
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||dragId!==null)return;
  dragId=e.pointerId;canvas.setPointerCapture(dragId);pick(e)
 };
 canvas.onpointermove=e=>{if(e.pointerId===dragId)pick(e)};
 canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=e=>{
  if(e.pointerId===dragId)dragId=null
 };
 return function draw(station,dir,currentStation){
  if(!sheet)bake();
  const ctx=canvas.getContext('2d');
  ctx.drawImage(sheet,0,0);
  ctx.save();ctx.scale(canvas.width/W,canvas.height/H);
  const [x,y]=point(station);
  if(Number.isFinite(currentStation)){
   const [cx,cy]=point(currentStation);
   if(Math.hypot(cx-x,cy-y)>12){
    dot(ctx,cx,cy,6.5,'#0d253a');
    dot(ctx,cx,cy,4.25,'#5ed3ff','#fff',1.6);
   }
  }
  const a=point(station-9),b=point(station+9);
  ctx.translate(x,y);ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0])+(dir<0?Math.PI:0));
  dot(ctx,0,0,14.8,'#ff56283c');
  dot(ctx,0,0,10.3,'#ff5628','#fff',1.7);
  ctx.beginPath();ctx.moveTo(6.8,0);ctx.lineTo(-4.9,-5);ctx.lineTo(-2.4,0);ctx.lineTo(-4.9,5);
  ctx.fillStyle='#fff';ctx.fill();ctx.restore();
 }
}
