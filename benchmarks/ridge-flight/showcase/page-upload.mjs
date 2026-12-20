// Submit a bounded part of immutable worker spans. The caller retains
// the old page for drawing until all bytes of the next page are queued.
// Keep source views alive (including shared worker slots) until then.
export function pageUpload(device,parts,usage,chunk=512*1024){
  if(!Number.isInteger(chunk)||chunk<=0||chunk%4)throw Error('Bad upload chunk')
  const bytes=parts.reduce((n,p)=>{
    if(!ArrayBuffer.isView(p)||p.byteLength%4||p.byteOffset%4)throw Error('Unaligned worker span')
    return n+p.byteLength
  },0)
  const buffer=bytes?device.createBuffer({size:bytes,usage:usage|GPUBufferUsage.COPY_DST}):null
  let index=0,at=0,offset=0
  return {buffer,bytes,get done(){return offset===bytes},
    step(){
      if(offset===bytes)return 0
      while(parts[index].byteLength===at){index++;at=0}
      const p=parts[index],count=Math.min(chunk,p.byteLength-at)
      device.queue.writeBuffer(buffer,offset,p.buffer,p.byteOffset+at,count)
      at+=count;offset+=count
      return count
    }}
}
