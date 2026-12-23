// Local repeatable tests. Coordinates, velocity and affine motion are
// written once. Every subsequent frame is advanced by the same solver.
const lab={name:'wide',step:false,steps:0,serial:0,units:null,last:null,trail:[]};
function labRng(s){let t=(s||1)>>>0;return ()=>{t=(Math.imul(t,1664525)+1013904223)>>>0;return t/4294967296}}
const stopStep=k=>{
  if(k!=='rain')return ({shore:160,drop:108,dam:220})[k]||1280;
  const u=val('impact')||5.5;
  return 32+Math.ceil((Math.sqrt(u*u+2*9.81*.0324)-u)/9.81/.00063855)
};
const sprayCapacity=n=>Math.min(65536,Math.max(256,64*Math.ceil(n/256)));
const fixture=k=>['drop','still','neck','shore','rain'].includes(k);
function tank(k,D=8,nz=24){
  let nx=k==='neck'?42:6*D,ny=3*D+8,still=D+3;
  let bed=new Float32Array(nx*nz);bed.fill(3);
  return {scene:0,D,nx,ny,nz,still,shore:nx-3,toe:nx-4,slope:0,bedF:()=>3,bed,feat:null,sponge:false}
}
function addSpecimen(k,sc,sd){
  if(k==='rain'||k==='shore'){
    const a=[],cx=(sc.nx+2)/2,cz=sc.nz/2;
    if(k==='rain'){
      const u=waterUnits(val('mm'),1,val('sigma'),.55);
      a.push([cx,11.5,cz,1,0,-(val('impact')||5.5)/u.velocity,0])
    }else{
      // Equal water volume and positions for both shoreline tests.
      // One parcel layer on a dry, flat, non-porous test plate.
      for(let x=-6;x<=6;x++)for(let z=-6;z<=6;z++){
        if(x*x+z*z<=36)a.push([cx-4+x*.63,3.41,cz+z*.63,1,.42,0,0])
      }
    }
    const n=a.length,pa=new Float32Array(n*20);
    a.forEach((p,i)=>pa.set(p,20*i));return {n,pa,base:0,live:n,free:0,water:n}
  }
  if(k!=='drop'&&k!=='neck')return sd;
  const neck=k==='neck',cx=(sc.nx+2)/2,cy=neck?sc.ny/2:sc.still+sc.D*1.36,cz=sc.nz/2;
  const r=neck?3.0:Math.min(4,sc.D*.43),end=neck?6:0,sp=.63;
  let add=[];
  for(let ix=-16;ix<=16;ix++)for(let iy=-7;iy<=7;iy++)for(let iz=-7;iz<=7;iz++){
    const x=ix*sp,y=iy*sp,z=iz*sp;
    const lobes=(Math.abs(x)-end)**2+y*y+z*z<=r*r;
    const bridge=neck&&Math.abs(x)<end&&y*y+z*z<=(1.28+.046*x*x)**2;
    if(lobes||bridge)add.push([cx+x,cy+y,cz+z,1,neck?.43*Math.tanh(x/4):0,neck?0:-1.28,0]);
  }
  const base=neck?0:sd.n,n=base+add.length,pa=new Float32Array(n*20);
  if(base)pa.set(sd.pa);
  add.forEach((a,i)=>pa.set(a,20*(i+base)));
  return {n,pa,base,water:n,live:n,free:0};
}
// In the small ligament control, also measure connectivity continuously:
// join centres within an explicit radius. No cell-face quantization.
function linkedMass(pos,n,nz,radius=2){
  const seen=new Uint8Array(n),groups=[],todo=new Uint32Array(n);
  for(let first=0;first<n;first++){
    if(seen[first]||pos[20*first+1]<0)continue;
    let end=1,total=0;todo[0]=first;seen[first]=1;
    for(let a=0;a<end;a++){
      const i=20*todo[a];total+=pos[i+3];
      for(let j=0;j<n;j++){
        if(seen[j]||pos[20*j+1]<0)continue;
        const d=i,k=20*j,dx=pos[d]-pos[k],dy=pos[d+1]-pos[k+1],z=Math.abs(pos[d+2]-pos[k+2]),dz=Math.min(z,nz-z);
        if(dx*dx+dy*dy+dz*dz<=radius*radius){seen[j]=1;todo[end++]=j}
      }
    }
    groups.push(total)
  }
  return groups.sort((a,b)=>b-a);
}
function focusWater(){
  cam.init=true;cam.ty=st.still;cam.tz=st.nz*.5;
  if(fixture(lab.name)){
    cam.tx=(st.nx+2)/2;cam.yaw=.23;cam.pitch=.24;
    cam.ty=lab.name==='neck'?st.ny*.50:st.still+3;
    cam.dist=lab.name==='neck'?34:st.D*5.9;
    if(lab.name!=="neck")cam.pitch=.51;
    if(lab.name==='shore'){cam.ty=3.15;cam.dist=27;cam.pitch=.58;cam.yaw=-.32}
    if(lab.name==='rain'){cam.ty=4.1;cam.dist=19;cam.pitch=.38;cam.yaw=.10}
  }else{
    cam.tx=st.nx*.455;cam.yaw=-.53;cam.pitch=.41;cam.dist=st.nx*.58;
  }
}
