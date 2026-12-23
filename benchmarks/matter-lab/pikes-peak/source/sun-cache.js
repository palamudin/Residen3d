// Stable 144 m sun projection, backed by a toroidal grid. Each cell is a
// power-of-two number of texels. Shifting the window never copies pixels.
// The sampling projection is continuous. Only the resident window is snapped.
function sunWindow(){
 const N=32,inv=1/N;
 let left,top,originX,originY,source=-1,resolution=0;
 const wrap=i=>((i%N)+N)%N;
 function plan(m,light,size,cache,dirty){
  // Fix the light depth range around the DEM centre. At 20 km,
  // depth32float spacing is at most 1.2 mm in [0,1). The projection
  // therefore needs no periodic full refresh as the road climbs.
  for(let i=2;i<12;i+=4)m[i]*=.02;
  m[14]=.5-(-1920*m[2]+3400*m[6]+4992*m[10]);
  const px=(-m[12]-1)*N*.5,py=(m[13]-1)*N*.5;
  let x=Math.round(px),y=Math.round(py);
  const cold=source!==light||resolution!==size;
  if(!cold){
   if(Math.abs(px-left)<.78)x=left;
   if(Math.abs(py-top)<.78)y=top
  }
  const dx=x-left,dy=y-top;
  const reset=cold||Math.abs(dx)>=N||Math.abs(dy)>=N;
  if(reset){
   originX=x;originY=y;source=light;resolution=size
  }
  const tiles=[];
  let area=0;
  // A dirty rectangle can wrap at either edge of the physical texture.
  function rect(x0,y0,x1,y1){
   for(let j=y0;j<y1;){
    const t=wrap(j-originY),h=Math.min(N-t,y1-j);
    for(let i=x0;i<x1;){
     const l=wrap(i-originX),w=Math.min(N-l,x1-i);
     const cast=m.slice();
     cast[12]=-1-2*(i-l)*inv;
     cast[13]=1+2*(j-t)*inv;
     const k=size*inv;
     tiles.push({cast,x:l*k,y:t*k,w:w*k,h:h*k});
     area+=w*h;
     i+=w
    }
    j+=h
   }
  }
  if(reset||!cache)rect(x,y,x+N,y+N);
  else{
   if(dx>0)rect(left+N,y,x+N,y+N);
   if(dx<0)rect(x,y,left,y+N);
   const lo=Math.max(left,x),hi=Math.min(left,x)+N;
   if(dy>0)rect(lo,top+N,hi,y+N);
   if(dy<0)rect(lo,y,hi,top);
   // Both the old and new silhouettes are dirty. Only redraw pages in
   // the overlap, since the two entering strips were handled above.
   if(dirty?.length){
    const y0=Math.max(top,y),y1=Math.min(top,y)+N;
    let a=hi,b=y1,c=lo,d=y0;
    for(const p of dirty){
     const u=(p[0]*m[0]+p[1]*m[4]+p[2]*m[8])*N*.5;
     const v=-(p[0]*m[1]+p[1]*m[5]+p[2]*m[9])*N*.5;
     // One 4.5 metre page covers a tilted sign or two adjoining panels.
     if(u+1<=lo||u-1>=hi||v+1<=y0||v-1>=y1)continue;
     a=Math.min(a,Math.floor(u)-1);b=Math.min(b,Math.floor(v)-1);
     c=Math.max(c,Math.ceil(u)+1);d=Math.max(d,Math.ceil(v)+1)
    }
    if(c>a&&d>b)rect(Math.max(a,lo),Math.max(b,y0),Math.min(c,hi),Math.min(d,y1))
   }
  }
  left=x;top=y;
  // Use the exact snapped projection for sampling and a separate
  // sub-page offset for smooth falloff at the edge of the sun window.
  m[12]=-1-2*x*inv;m[13]=1+2*y*inv;
  return {tiles,area:area*inv*inv,mode:!cache?3:reset?1:area?2:0,
   u:wrap(x-originX)*inv,v:wrap(y-originY)*inv,fadeX:2*(px-x)*inv,fadeY:2*(y-py)*inv}
 }
 return plan
}

// Store tight world-space box bounds alongside the existing GPU draw ranges.
// Foliage bounds include the whole rotated billboard for every sun direction.
function casterBounds(a,plant){
 let x=Infinity,y=x,z=x,X=-x,Y=-x,Z=-x;
 const b=a.buf;
 for(let i=0;i<b.length;i+=plant?8:10){
  const r=plant?.3*b[i+3]:0;
  x=Math.min(x,b[i]-r);X=Math.max(X,b[i]+r);
  y=Math.min(y,b[i+1]);Y=Math.max(Y,b[i+1]+(plant?b[i+3]:0));
  z=Math.min(z,b[i+2]-r);Z=Math.max(Z,b[i+2]+r)
 }
 return [(x+X)*.5,(y+Y)*.5,(z+Z)*.5,(X-x)*.5+.08,(Y-y)*.5+.08,(Z-z)*.5+.08]
}
function shadowOverlap(b,m,l,t,r,bot){
 for(let j=0;j<3;j++){
  const c=m[j]*b[0]+m[4+j]*b[1]+m[8+j]*b[2]+m[12+j];
  const d=Math.abs(m[j])*b[3]+Math.abs(m[4+j])*b[4]+Math.abs(m[8+j])*b[5];
  if(c+d<(j===0?l:j===1?bot:0)||c-d>(j===0?r:j===1?t:1))return false
 }
 return true
}
