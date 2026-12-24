// Build contiguous, immutable triangle ranges once in the world worker.
// Conservative bounds include every triangle vertex and a deformation margin.
function pageTriangles(model){
 const {mesh,indices,sea,wi}=model
 function group(vtx,stride,idx,a,b,margin){
  const faces=(b-a)/3, tags=new Uint16Array(faces),tmp=new Uint32Array(b-a)
  const pages=[],lookup=new Map()
  for(let j=a,t=0;j<b;j+=3,t++){
   const i=idx[j]*stride,x=vtx[i],z=vtx[i+2]
   const band=Math.max(Math.abs(x),Math.abs(z+30)),size=band<102?13:band<250?48:320
   const key=(size<<16)+(floor(x/size)+128)*256+floor(z/size)+128
   let id=lookup.get(key)
   if(id===undefined){
    id=pages.length
    pages.push({lo:[1e8,1e8,1e8],hi:[-1e8,-1e8,-1e8],n:0,key})
    lookup.set(key,id)
   }
   const p=pages[id];tags[t]=id;p.n+=3
   for(let k=0;k<3;k++){
    let base=idx[j+k]*stride
    for(let q=0;q<3;q++){
     const u=stride===4&&q===1?0:vtx[base+q]
     if(u<p.lo[q])p.lo[q]=u
     if(u>p.hi[q])p.hi[q]=u
    }
   }
  }
  let cursor=0
  const sorted=pages.slice().sort((one,two)=>one.key-two.key)
  for(let p of sorted){
   p.start=cursor+a;p.offset=cursor;cursor+=p.n
   let [x,y,z]=p.lo.map((val,k)=>(p.hi[k]+val)*.5)
   p.center={x,y,z};p.radius=hypot(x-p.lo[0],y-p.lo[1],z-p.lo[2])+margin
  }
  for(let j=a,t=0;j<b;j+=3,t++){
    let p=pages[tags[t]]
    tmp[p.offset++]=idx[j];tmp[p.offset++]=idx[j+1];tmp[p.offset++]=idx[j+2]
  }
  idx.set(tmp,a)
  return sorted.map(({center,radius,start,n,hi})=>({center,radius,start,n,top:hi[1]+margin}))
 }
 model.partition={
   land:group(mesh,12,indices,0,model.shoreIndices,.026),
   camp:group(mesh,12,indices,model.shoreIndices,model.reefStart,1.36),
   bay:group(sea,4,wi,0,wi.length,1.12)
 }
 // Orthographic packing-height texture for contact shade and centimetre
 // terrain occlusion. Dynamic pebbles receive light but leave no static mark.
 const pitch=typeof ML_PHONE!=='undefined'&&ML_PHONE?64:128
 const width=32*pitch,height=model.packing=new Uint8Array(width*8*pitch)
 for(let arr of [model.shingle,...model.rocks.slice(16)]){
  for(let j=0;j<arr.length;j+=8){
   let x=arr[j],z=arr[j+2]+bend(x),r=arr[j+3],h=arr[j+5]
   if(abs(x)>16||z< -3||z>5)continue
   let cx=(x+16)*pitch-.5,cz=(z+3)*pitch-.5
   let R=r*pitch*(arr===model.shingle?1:.63),w=R*arr[j+4],t=arr[j+6],c=cos(t),s=sin(t)
   let limit=Math.ceil(max(R,w)*1.22)
   for(let b=max(0,floor(cz)-limit);b<=min(8*pitch-1,cz+limit);b++){
    for(let a=max(0,floor(cx)-limit);a<=min(width-1,cx+limit);a++){
     let dx=a-cx,dz=b-cz-.016*x*dx
     let dist=((c*dx+s*dz)/R)**2+((c*dz-s*dx)/w)**2
     if(dist>1.36)continue
     let i=b*width+a
     height[i]=max(height[i],min(255,(.107+h*sqrt(max(0,1-dist*.75)))*r*5450))
    }
   }
  }
 }
 return model
}
