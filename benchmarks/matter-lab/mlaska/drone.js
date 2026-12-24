// Inspection camera in the same metres and right-handed frame as scene.js.
// The pivot follows the bed or mean sea level so waves cannot shake the eye.
function makeDrone(terrain){
 const {sin,cos,tan,hypot,atan2,min,max,exp,PI}=Math
 const clamp=(n,lo,hi)=>min(hi,max(lo,n))
 const surface=(x,z)=>max(0,terrain(x,z))
 const top=-PI/2+.001,near=.42,far=190
 let x,y,z,yaw,pitch,distance,fov,pos,clearance
 function center(px,pz){
   // Leave room for a small horizontal component even at the world edge.
   x=clamp(px,-181.75,153.75)
   z=clamp(pz,-215.75,119.75)
   y=surface(x,z)
 }
 function fit(){
   // Constrain the eye, preserving the selected pivot. Recompute the actual
   // orbit after a collision so reverse input always responds immediately.
   distance=clamp(distance,near,far)
   pitch=clamp(pitch,top,-.01)
   const sx=-sin(yaw),sz=cos(yaw)
   let plane=distance*cos(pitch)
   if(sx)plane=min(plane,((sx<0?-182:154)-x)/sx)
   if(sz)plane=min(plane,((sz<0?-216:120)-z)/sz)
   const px=x+sx*plane,pz=z+sz*plane,land=surface(px,pz)
   const py=max(land+.24,y+Math.sqrt(max(0,near*near-plane*plane)),min(173,y-distance*sin(pitch)))
   pos=[px,py,pz]
   distance=hypot(plane,py-y)
   pitch=atan2(y-py,plane)
   clearance=py-land
 }
 function reset(eye,target,angle){
   center(target[0],target[2])
   const dx=x-eye[0],dz=z-eye[2],plane=hypot(dx,dz)
   yaw=plane?atan2(dx,-dz):0
   pitch=atan2(y-eye[1],plane)
   distance=hypot(plane,y-eye[1])
   fov=angle
   fit()
 }
 function orbit(turn,tilt){
   yaw+=turn
   pitch+=tilt
   fit()
 }
 function move(forward,right,up){
   if(forward||right)center(x+sin(yaw)*forward+cos(yaw)*right,z-cos(yaw)*forward+sin(yaw)*right)
   if(up){
     const plane=distance*cos(pitch),lift=max(.01,up-distance*sin(pitch))
     pitch=-atan2(lift,plane)
     distance=hypot(plane,lift)
   }
   fit()
 }
 function pan(dx,dy,heightPx){
   const metres=2*distance*tan(fov*.5)/max(1,heightPx)
   move(dy*metres/max(.2,-sin(pitch)),-dx*metres,0)
 }
 function zoom(delta){
   distance*=exp(clamp(delta*.0014,-5,5))
   fit()
 }
 function lens(angle){fov=clamp(angle,.33,1.44)}
 function focus(u,v,aspect){
   // Unproject an NDC point. Find the first hit on terrain or mean water
   // without a depth readback. This runs only on an explicit focus action.
   const a=tan(fov*.5)*u*aspect,b=tan(fov*.5)*v
   const f=cos(pitch)-b*sin(pitch)
   const dx=f*sin(yaw)+a*cos(yaw),dy=sin(pitch)+b*cos(pitch),dz=-f*cos(yaw)+a*sin(yaw)
   const inv=1/hypot(dx,dy,dz)
   const gap=t=>pos[1]+t*dy-surface(pos[0]+t*dx,pos[2]+t*dz)
   let lo=0,above=clearance
   while(lo<510*inv){
     let hi=lo+clamp(above*.34,.04,1.5)*inv
     const px=pos[0]+hi*dx,pz=pos[2]+hi*dz
     if(px< -182||px>154||pz< -216||pz>120)return false
     above=gap(hi)
     if(above<=0){
       for(let i=0;i<15;i++){
         const mid=(lo+hi)*.5
         if(gap(mid)>0)lo=mid
         else hi=mid
       }
       center(pos[0]+hi*dx,pos[2]+hi*dz)
       fit()
       return true
     }
     lo=hi
   }
   return false
 }
 function overhead(){pitch=top;fit()}
 function pose(){return {pos:pos.slice(),yaw,pitch,fov,target:[x,y,z],distance,clearance}}
 return {reset,orbit,move,pan,zoom,lens,focus,overhead,pose}
}
