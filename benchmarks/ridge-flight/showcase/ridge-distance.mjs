import {prepareRidgeBatch} from './ridge-cull.mjs'

// Screen-size LOD for the two very dense authored cliff-detail batches.
// Derive all silhouettes at launch. Vertices use the same land ABI, wind,
// lighting and material code, and every instance keeps its original index.
export function distantShape(geometry,kind){
  const {position:p,normal:n}=geometry.attributes
  const points=[],faces=[]
  function vertex(k,x=p.getX(k),y=p.getY(k),z=p.getZ(k)){
    points.push(x,y,z,n.getX(k),n.getY(k),n.getZ(k),kind,0,0)
  }
  if(kind===9&&p.count===14*8*12&&geometry.index?.count===14*8*18){
    // Four curved ribbon segments follow the actual eight-part stem.
    // Retain its crown width, tapered tip and missing space between fronds.
    for(let stem=0;stem<14;stem++)for(let j=0;j<=8;j+=2){
      const a=stem*96+12*Math.min(j,7),base=points.length/9
      if(j===8){vertex(a+2);vertex(a+3)}
      else for(let side=0;side<2;side++){
        const k=a+side,b=a+5+side*4
        vertex(k,p.getX(b),p.getY(k)+.012,p.getZ(b))
      }
      if(j>0)faces.push(base-2,base-1,base,base-1,base+1,base)
    }
  }else if(kind===10&&p.count===36*27&&!geometry.index){
    // Each source face was split into nine triangles. These are its three
    // deformed corners in winding order. Correct the mean radial loss of a
    // flat chord while staying within the original batch bounds.
    const extent=[0,0,0]
    for(let i=0;i<p.count;i++){
      extent[0]=Math.max(extent[0],Math.abs(p.getX(i)))
      extent[1]=Math.max(extent[1],Math.abs(p.getY(i)))
      extent[2]=Math.max(extent[2],Math.abs(p.getZ(i)))
    }
    const limit=(a,k)=>Math.min(extent[k],Math.max(-extent[k],a*1.065))
    for(let i=0;i<p.count;i+=27)for(const k of [i+12,i+25,i+2]){
      faces.push(points.length/9)
      vertex(k,limit(p.getX(k),0),limit(p.getY(k),1),limit(p.getZ(k),2))
    }
  }else return null
  return {vertices:new Float32Array(points),indices:new Uint16Array(faces)}
}

export function detailDiameters(geometry,kind,instances,blockSize){
  const {position:p}=geometry.attributes
  let r=0
  for(let i=0;i<p.count;i++)r=Math.max(r,Math.hypot(p.getX(i),p.getY(i),p.getZ(i)))
  if(kind===9)r+=.086
  const widths=new Float64Array(Math.ceil(instances.length/8/blockSize))
  for(let i=0;i<instances.length;i+=8){
    const k=Math.floor(i/(8*blockSize))
    widths[k]=Math.max(widths[k],2*r*Math.max(Math.abs(instances[i+4]),Math.abs(instances[i+5]),Math.abs(instances[i+6])))
  }
  return widths
}

// Use the nearest clip depth of each 64-instance box. This signed-plane
// test needs neither square roots nor per-instance distance tests per frame.
export function detailRuns(batch,widths,runs,view,out){
  const {boxes,blockSize}=batch
  const {clip:m,scale}=view
  out.length=0
  for(let i=0;i<runs.length;i+=2){
    const end=runs[i]+runs[i+1]
    for(let first=runs[i];first<end;first+=blockSize){
      const block=first/blockSize,k=6*block
      const depth=m[3]*boxes[k+(m[3]<0?3:0)]+m[7]*boxes[k+(m[7]<0?4:1)]+
        m[11]*boxes[k+(m[11]<0?5:2)]+m[15]
      const distant=depth>widths[block]*scale
      const n=Math.min(blockSize,end-first),j=out.length-3
      if(j>=0&&out[j+2]===distant&&out[j]+out[j+1]===first)out[j+1]+=n
      else out.push(first,n,distant)
    }
  }
  return out
}

export function prepareRidgeDetail(gpu,geometry,kind,instances){
  const batch=prepareRidgeBatch(geometry,kind,instances)
  if(!batch.boxes||kind!==9&&kind!==10)return batch
  const shape=distantShape(geometry,kind)
  if(!shape)return batch
  const alternate=gpu.buffer(shape.vertices),index=gpu.buffer(shape.indices,GPUBufferUsage.INDEX)
  const widths=detailDiameters(geometry,kind,instances,batch.blockSize),scratch=[]
  return {...batch,drawDetail(pass,view,runs,placement,vertices,indices,format,vertexCount){
    detailRuns(batch,widths,runs,view,scratch)
    pass.setVertexBuffer(1,placement)
    let triangles=0,prior=null
    for(let i=0;i<scratch.length;i+=3){
      const first=scratch[i],count=scratch[i+1],far=scratch[i+2]
      if(far!==prior){
        pass.setVertexBuffer(0,far?alternate:vertices)
        if(far||indices)pass.setIndexBuffer(far?index:indices,far?'uint16':format)
        prior=far
      }
      const n=far?shape.indices.length:vertexCount
      if(far||indices)pass.drawIndexed(n,count,0,0,first)
      else pass.draw(n,count,0,first)
      triangles+=n/3*count
    }
    return triangles
  }}
}
