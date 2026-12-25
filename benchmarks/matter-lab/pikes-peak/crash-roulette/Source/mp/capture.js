// Fit once while geometry is hot. Store millimetre centre and axes,
// yaw in 1/256 turns and slope in hundredths. No per-frame readback.
function rockWriter(){
 let bytes=new Uint8Array(100000*18),j=0;
function capture(arr,start,x,y,z,angle,tx,tz,slab){
 if(j+18>bytes.length){const next=new Uint8Array(bytes.length*2);next.set(bytes);bytes=next}
 const yaw=Math.round(angle*256/(2*Math.PI))&255,c=Math.cos(yaw*Math.PI/128),s=Math.sin(yaw*Math.PI/128);
 let l=Infinity,r=-Infinity,f=Infinity,b=-Infinity,d=Infinity,u=-Infinity;
 for(let i=start;i<arr.length;i+=10){
  const X=arr[i]-x,Z=arr[i+2]-z,Y=arr[i+1]-y-X*tx-Z*tz;
  const U=X*c+Z*s,V=Z*c-X*s;
  l=Math.min(l,U);r=Math.max(r,U);f=Math.min(f,V);b=Math.max(b,V);
  d=Math.min(d,Y);u=Math.max(u,Y);
 }
 // Deep foundations keep visual holes closed, but should not pull the
 // broadest part of a block far underground on the steep downhill side.
 if(slab)d=Math.max(d,-.28*u);
 const dx=.5*((l+r)*c-(f+b)*s),dz=.5*((l+r)*s+(f+b)*c);
 for(const value of [x+dx+8192,y+(u+d)*.5+tx*dx+tz*dz,z+dz+2048]){
  const m=Math.round(value*1000);bytes[j++]=m;bytes[j++]=m>>8;bytes[j++]=m>>16
 }
 for(const span of [r-l,b-f,u-d]){
  const m=Math.round(span*500);bytes[j++]=m;bytes[j++]=m>>8
 }
 bytes[j++]=yaw;
 for(const slope of [tx,tz])bytes[j++]=Math.max(-127,Math.min(127,Math.round(slope*100)));
}
return {capture,finish:()=>[{buf:bytes.subarray(0,j)}]}
}
