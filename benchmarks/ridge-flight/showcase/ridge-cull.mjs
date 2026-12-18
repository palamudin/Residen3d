// Conservative geometry rejection for the pinned, authored Ridge land vertex
// shader. Keep uploaded instance records and draw order unchanged. A packet
// describes only a contiguous firstInstance/count interval in that buffer.
const STATIC_KINDS=new Set([0,1,2,3,6,7,8,10])
// RGBA8unorm turbulence keeps windAt.x in [-1.58,-.26], z in [-.045,.385].
// Ridge kind 9 multiplies that and .022*sin by flex^2 <= 1 and .051;
// use larger independent limits before multiplying by each instance scale.
const FERN_REACH=[.082,.0013,.021]
const SAFE_MAGNITUDE=1e12
const legal=x=>Number.isFinite(x)&&Math.abs(x)<=SAFE_MAGNITUDE

export function prepareRidgeBatch(geo,kind,instanceData,{blockSize=64,boundFern=true}={}){
  if(!instanceData||!Number.isSafeInteger(instanceData.length)||instanceData.length%8)
    throw Error('Ridge instances require the original stride of eight floats')
  const count=instanceData.length/8,keep=Object.freeze({count,blockSize,boxes:null})
  if(!count||!Number.isSafeInteger(blockSize)||blockSize<1||
     !STATIC_KINDS.has(kind)&&!(kind===9&&boundFern))return keep
  const pos=geo?.attributes?.position
  if(!pos?.count||typeof pos.getX!=='function'||typeof pos.getY!=='function'||typeof pos.getZ!=='function')return keep
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  for(let i=0;i<pos.count;i++){
    const x=Math.fround(pos.getX(i)),y=Math.fround(pos.getY(i)),z=Math.fround(pos.getZ(i))
    if(!legal(x)||!legal(y)||!legal(z))return keep
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);z0=Math.min(z0,z);z1=Math.max(z1,z)
  }
  const ax=Math.max(Math.abs(x0),Math.abs(x1)),az=Math.max(Math.abs(z0),Math.abs(z1))
  const boxes=new Float64Array(Math.ceil(count/blockSize)*6)
  for(let first=0,k=0;first<count;first+=blockSize,k+=6){
    let loX=Infinity,loY=Infinity,loZ=Infinity,hiX=-Infinity,hiY=-Infinity,hiZ=-Infinity
    for(let index=first;index<Math.min(count,first+blockSize);index++){
      const i=index*8,tx=Math.fround(instanceData[i]),ty=Math.fround(instanceData[i+1]),tz=Math.fround(instanceData[i+2]),
        yaw=Math.fround(instanceData[i+3]),sx=Math.fround(instanceData[i+4]),sy=Math.fround(instanceData[i+5]),sz=Math.fround(instanceData[i+6])
      if(!legal(tx)||!legal(ty)||!legal(tz)||!legal(yaw)||!legal(sx)||!legal(sy)||!legal(sz))return keep
      const reach=ax*Math.abs(sx)+az*Math.abs(sz),ex=kind===9?FERN_REACH[0]*Math.abs(sx):0,
        ey=kind===9?FERN_REACH[1]*Math.abs(sy):0,ez=kind===9?FERN_REACH[2]*Math.abs(sz):0
      // A yaw-independent XZ extent avoids relying on GPU trig precision for
      // authored arbitrary/nonzero angles. At zero only, keep the actual
      // asymmetrical local bounds (critical for the large single land meshes).
      const horizontal=.002*reach,
        padX=.025+ex+horizontal+.000002*Math.abs(tx),
        padY=.025+ey+.000002*(Math.abs(ty)+Math.max(Math.abs(y0*sy),Math.abs(y1*sy))),
        padZ=.025+ez+horizontal+.000002*Math.abs(tz)
      loX=Math.min(loX,tx+(yaw===0?Math.min(x0*sx,x1*sx):-reach)-padX)
      hiX=Math.max(hiX,tx+(yaw===0?Math.max(x0*sx,x1*sx):reach)+padX)
      loY=Math.min(loY,ty+Math.min(y0*sy,y1*sy)-padY)
      hiY=Math.max(hiY,ty+Math.max(y0*sy,y1*sy)+padY)
      loZ=Math.min(loZ,tz+(yaw===0?Math.min(z0*sz,z1*sz):-reach)-padZ)
      hiZ=Math.max(hiZ,tz+(yaw===0?Math.max(z0*sz,z1*sz):reach)+padZ)
    }
    if(!legal(loX)||!legal(loY)||!legal(loZ)||!legal(hiX)||!legal(hiY)||!legal(hiZ))return keep
    boxes[k]=loX;boxes[k+1]=loY;boxes[k+2]=loZ;boxes[k+3]=hiX;boxes[k+4]=hiY;boxes[k+5]=hiZ
  }
  return Object.freeze({count,blockSize,boxes})
}

// Column-major WebGPU clip matrix (not a WebGL frustum). Prefer exactly the
// float32 matrix uploaded to this particular view/reflection/sun pass.
export function ridgeCullPlanes(clip){
  const m=clip?.elements??clip
  if(!m||m.length!==16||!Array.from(m).every(legal))return null
  const p=new Float64Array(48)
  // Rows are evaluated separately before the hardware compares clip
  // coordinates. w-z cancellation at the far plane does not cancel error.
  for(let col=0;col<4;col++){
    const i=col*4,x=m[i],y=m[i+1],z=m[i+2],w=m[i+3]
    p[col]=w+x;p[4+col]=w-x;p[8+col]=w+y;p[12+col]=w-y;p[16+col]=z;p[20+col]=w-z
    const ax=Math.abs(x)+Math.abs(w),ay=Math.abs(y)+Math.abs(w),az=Math.abs(z)+Math.abs(w)
    p[24+col]=ax;p[28+col]=ax;p[32+col]=ay;p[36+col]=ay;p[40+col]=Math.abs(z);p[44+col]=az
  }
  return p
}

export function ridgeInstanceRuns(packet,planes,out=[]){
  out.length=0
  if(!packet.count)return out
  if(!packet.boxes||!planes||planes.length!==48){
    out.push(0,packet.count)
    return out
  }
  const {boxes,blockSize,count}=packet
  for(let i=0,k=0;k<boxes.length;i+=blockSize,k+=6){
    let visible=true
    for(let p=0;p<24;p+=4){
      const x=planes[p],y=planes[p+1],z=planes[p+2],w=planes[p+3]
      const dx=x*boxes[k+(x>=0?3:0)],dy=y*boxes[k+(y>=0?4:1)],dz=z*boxes[k+(z>=0?5:2)]
      const support=dx+dy+dz+w
      if(support>=0)continue
      // Bound float32 roundoff using both source rows, their full magnitude
      // anywhere in the box, and a small absolute margin at the boundary.
      const roundoff=1e-5*(1+planes[p+24]*Math.max(Math.abs(boxes[k]),Math.abs(boxes[k+3]))+
        planes[p+25]*Math.max(Math.abs(boxes[k+1]),Math.abs(boxes[k+4]))+
        planes[p+26]*Math.max(Math.abs(boxes[k+2]),Math.abs(boxes[k+5]))+planes[p+27])
      if(support < -roundoff){visible=false;break}
    }
    if(visible){
      const n=Math.min(blockSize,count-i),j=out.length-2
      if(j>=0&&out[j]+out[j+1]===i)out[j+1]+=n
      else out.push(i,n)
    }
  }
  return out
}
