// Preserve the exact ordered instance packet. Only skip a queue upload when
// every 32-bit lane is byte-identical to what this buffer already contains.
export function createPlantBatch(device,{reuseUploads=false,immutableCasters=false}={}){
  let priorRoots=null,priorBounds=null
  let buffer=null,capacity=0,scratch=null,receipt=null,previous=0
  function reserve(bytes){
    if(bytes<=capacity)return
    capacity=Math.max(1024,2**Math.ceil(Math.log2(bytes)))
    buffer?.destroy();buffer=device.createBuffer({usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST,size:capacity})
    if(reuseUploads){scratch=new Float32Array(capacity/4);receipt=new Uint32Array(capacity/4)}
    previous=0
  }
  return {stage(roots,atlasBounds){
    const stride=atlasBounds?16:12,n=roots.length*stride,bytes=n*4
    if(!n)return {buffer,uploaded:0,reused:0}
    reserve(bytes)
    // A sun batch contains immutable transform views and fixed atlas
    // bounds only. Colour blends and ordinary mutable inputs always take
    // the bytewise path, including when a transform changes in place.
    if(reuseUploads&&immutableCasters){
      let same=previous===n&&priorBounds===atlasBounds&&priorRoots?.length===roots.length
      for(let i=0;same&&i<roots.length;i++)same=roots[i]===priorRoots[i]
      priorRoots=roots;priorBounds=atlasBounds
      if(same)return {buffer,uploaded:0,reused:bytes}
    }
    const packet=reuseUploads?scratch.subarray(0,n):new Float32Array(n)
    for(let i=0;i<roots.length;i++){
      const offset=i*stride,r=roots[i]
      packet.set(r.transform,offset)
      if(r.blend!==undefined)packet[offset+7]=r.blend
      if(atlasBounds)packet.set(atlasBounds,offset+12)
    }
    if(reuseUploads){
      const bits=new Uint32Array(packet.buffer,0,n)
      let equal=previous===n
      for(let i=0;equal&&i<n;i++)equal=receipt[i]===bits[i]
      if(equal)return {buffer,uploaded:0,reused:bytes}
      receipt.set(bits);previous=n
    }
    device.queue.writeBuffer(buffer,0,packet)
    return {buffer,uploaded:bytes,reused:0}
  },dispose(){buffer?.destroy();buffer=null;priorRoots=priorBounds=scratch=receipt=null;capacity=previous=0}}
}
