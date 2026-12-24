// Presentation only. Physics keeps ownership of the original packets, including
// the regular x coordinate which shoreGrid.fit replaces with arc length in-place.
// The result buffer lasts through the next call. Jets retain sites across skipped
// frames, so those small arrays have independent lifetimes.
function makeShoreSampler(waveBytes,looseBytes,raftBytes){
 const stonesAt=waveBytes+40*288,raftsAt=stonesAt+looseBytes,siltAt=raftsAt+raftBytes
 const bytes=siltAt+128*128*2
 const scratch=[new Uint8Array(bytes),new Uint8Array(bytes)]
 const views=scratch.map(s=>new Float32Array(s.buffer))
 const cells=waveBytes/4,bins=96*56*16*2,cap=3072
 const records=(raftsAt+bins)/4,sheet=records+cap*12
 const {round,abs,floor}=Math
 const blend=(x,y,t)=>x+t*(y-x)
 let slot=0
 // Each index now belongs to a permanent rest interval. A moving
 // displacing lip no longer suspends interpolation on unrelated lanes.
 // A solved future packet must never announce a strike early. A
 // secondary lip has its own onset. Only delay the new source, so
 // geometry and the scattered residue of earlier waves keep moving.
 const waves=[new Float32Array(40*104),new Float32Array(40*104)]
 const begun=new Float32Array(80)
 function surface(out,x,y,t){
   const row=513*8
   for(let k=0;k<cells;k+=row){
    const lane=(k/row)%40,gasTime=Math.min(begun[2*lane],begun[2*lane+1])
    for(let i=k;i<k+row;i+=8){
     out[i+1]=blend(x[i+1],y[i+1],t)
     out[i+2]=blend(x[i+2],y[i+2],t)
     out[i+3]=blend(x[i+3],y[i+3],gasTime)
     out[i+4]=blend(x[i+4],y[i+4],t)
     // Wet and drained stocks occupy independent bytes of one float.
     const a=x[i+5]|0,b=y[i+5]|0
     out[i+5]=round(blend(a&255,b&255,gasTime))+256*round(blend(a>>8,b>>8,gasTime))
     out[i+6]=blend(x[i+6],y[i+6],t)
     out[i+7]=blend(x[i+7],y[i+7],gasTime)
    }
   }
 }
 function contacts(out,x,y,t){
   for(let i=0;i<out.length;i+=6){
     const a=x[i+3],b=y[i+3]
     // At birth/death fade work at the active site. The all-zero inactive
     // position isn't a physical location. Don't bridge two separate impacts.
     if(!a||!b){
       const live=a?x:y
       for(let k=i;k<i+6;k++)out[k]=live[k]
       out[i+3]=blend(a,b,!a?begun[2*Math.floor(i/24)+(i%24===18?1:0)]:t)
     }else if(abs(x[i]-y[i])<.4){
       for(let k=i;k<i+6;k++)out[k]=blend(x[k],y[k],t)
     }
   }
 }
 function carriers(out,x,y,t){
   // Keep the nearest packet's bin IDs and overflow lists intact. The seed
   // at +8 changes on slot reuse. Only advect the same surviving material.
   for(let i=records,j=sheet;i<sheet;i+=12,j+=8){
     if(!x[i+3]||!y[i+3]||x[i+8]!==y[i+8])continue
     // Reject large excursions beyond the nearest support list.
     if(abs(x[i]-y[i])+abs(x[i+1]-y[i+1])>.5*out[i+2])continue
     for(let k=i;k<i+12;k++)out[k]=blend(x[k],y[k],t)
     for(let k=j;k<j+8;k++)out[k]=blend(x[k],y[k],t)
   }
 }
 return function sample(a,b,tick){
   const t=b.tick>a.tick?Math.max(0,Math.min(1,(tick-a.tick)/(b.tick-a.tick))):0
   const src=t<.5?a:b
   slot^=1
   const dst=scratch[slot],out=views[slot]
   const u=new Uint8Array(a.buffer),v=new Uint8Array(b.buffer)
   dst.set(src===a?u:v)
   const sites=src.sites.slice()
   if(t>0&&t<1){
     const x=new Float32Array(a.buffer),y=new Float32Array(b.buffer)
     for(let j=0;j<80;j++){
       const stamp=b.onset?.[j]??-1
       begun[j]=stamp<=a.tick?t:tick<stamp?0:(tick-stamp+1)/(b.tick-stamp+1)
     }
     surface(out,x,y,t)
     contacts(sites,a.sites,b.sites,t)
     for(let i=waveBytes;i<stonesAt;i++)dst[i]=round(blend(u[i],v[i],t))
     if(floor(a.tick/5)!==floor(b.tick/5)){
       // Position and continuous roll angle vary. Preserve stone shape and seed.
       for(let i=stonesAt/4;i<raftsAt/4;i+=8){
         out[i]=blend(x[i],y[i],t)
         out[i+1]=blend(x[i+1],y[i+1],t)
         out[i+2]=blend(x[i+2],y[i+2],t)
         out[i+6]=blend(x[i+6],y[i+6],t)
       }
     }
     carriers(out,x,y,t)
     if(floor(a.tick/10)!==floor(b.tick/10)){
       for(let i=siltAt;i<bytes;i++)dst[i]=round(blend(u[i],v[i],t))
     }
   }
   let swell=src.swell
   if(t>0&&t<1&&a.swell&&b.swell){
     swell=waves[slot]
     for(let i=0;i<swell.length;i++)swell[i]=blend(a.swell[i],b.swell[i],t)
   }
   return {...src,buffer:dst.buffer,sites,tick,...(swell&&{swell}),...(b.onset&&{onset:b.onset}),
           surge:blend(a.surge,b.surge,t),stones:blend(a.stones,b.stones,t)}
 }
}
