// Each pinned forest registers its authored f64 bounds/f32 instance records
// once. No per-frame temporary transforms, visibility array, or output copy.
export async function createResidentForest(bytes){
  const {instance:{exports:ex}}=await WebAssembly.instantiate(bytes,{})
  let channel=null,frames=0
  return Object.freeze({
    get preparedFrames(){return frames},
    configure(batches){
      if(channel)throw Error('Residen3d forest already configured')
      const count=batches.reduce((n,b)=>n+b.length,0)
      const start=ex.__heap_base.value
      const bytesPerRecord=4*8+12*4*2
      const required=start+16*8+count*bytesPerRecord
      if(!Number.isSafeInteger(required)||required>0x7fffffff)throw Error('Residen3d forest input too large')
      const capacity=ex.memory.buffer.byteLength
      if(required>capacity)ex.memory.grow(Math.ceil((required-capacity)/65536))
      const memory=ex.memory.buffer
      const clipStart=start,boundsStart=clipStart+16*8,recordStart=boundsStart+count*4*8,outputStart=recordStart+count*12*4
      const clip=new Float64Array(memory,clipStart,16)
      const centres=new Float64Array(memory,boundsStart,count*4)
      const records=new Float32Array(memory,recordStart,count*12)
      const out=new Float32Array(memory,outputStart,count*12)
      const entries=[]
      let base=0
      for(const batch of batches){
        const offset=base
        for(const {bounds,transform} of batch){
          if(transform.length!==12||transform.some(x=>!Number.isFinite(x)))throw Error('Invalid author forest transform')
          const b=[bounds.center.x,bounds.center.y,bounds.center.z,bounds.radius]
          if(b[3]<0||b.some(x=>!Number.isFinite(x)))throw Error('Invalid author sphere bounds')
          centres.set(b,base*4)
          records.set(transform,base*12)
          base++
        }
        entries.push({offset,count:batch.length,views:new Map(),floats:null})
      }
      channel=Object.freeze({
        prepare(matrix){
          frames++
          clip.set(matrix.elements)
          ex.forest_camera(clipStart)
          for(const b of entries){
            const n=ex.forest_select(boundsStart+b.offset*32,recordStart+b.offset*48,outputStart+b.offset*48,b.count)
            if(n>b.count)throw Error('Residen3d forest produced invalid active count')
            if(!b.views.has(n))b.views.set(n,out.subarray(b.offset*12,(b.offset+n)*12))
            b.floats=b.views.get(n)
          }
          return entries
        }
      })
      return channel
    }
  })
}
