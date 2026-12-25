// The simulation switches at its original authorised tick. Presentation records
// the position once. A rear view, director cut or moving car cannot move a front.
function liveFronts(){
 let last,front,older,event,clock,flush=false;
 const slot=new Float32Array(20);
 const radius=t=>1.1+54*t+19*t*t+69*Math.max(0,t-1.4)**4;
 const put=(a,i,time)=>{
  if(!a)return false;
  const r=radius(Math.max(0,time-a.start));
  if(r>26000)return false;
  slot.set(a.p,i);slot[i+3]=r;slot.set(a.old,i+8);slot[16+i/4]=a.g;
  return true
 };
 return function update(frame,car,cam,g,time,dt,p,eye){
  const e=coating.pulse;
  const key=coating.mode*2+Number(g),live=!cam.photo&&!cam.inspect;
  if(!live){
   if(front||flush){slot.fill(0);flush=true;return slot}
   return null
  }
  const source=e!==event?e:null;event=e;
  if(!last||time<clock||source?.reset||time-clock>1.2||dt===0&&last.key!==key){
   older=front=null;last=null
  }
  if(!last||key!==last.key){
   if(last){
    const center=source&&source.key===key?at(road(source.s),source.x):p.slice();
    older=front;front={p:center,start:time,old:last.wx,g:last.g};
   }
   last={key,g:+g,wx:frame.slice(176,180)}
  }
  clock=time;
  if(!front&&!flush)return null;
  slot.fill(0);
  if(!put(front,0,time)){front=older=null;flush=false;return slot}
  flush=true;
  if(!put(older,4,time))older=null;
  // Sky exposure responds as the edge reaches the lens.
  let amount=frame[177];
  for(let i=0;i<=4;i+=4){
   if(!slot[i+3])break;
   const d=Math.hypot(eye[0]-slot[i],eye[2]-slot[i+2],.8*(eye[1]-slot[i+1]));
   const u=smooth(-23,13,slot[i+3]-d);
   if(i===0){slot[18]=u;amount=lerp(slot[9],amount,u)}
   else amount=lerp(slot[13],amount,Math.max(slot[18],u))
  }
  slot[19]=amount;
  return slot
 }
}
