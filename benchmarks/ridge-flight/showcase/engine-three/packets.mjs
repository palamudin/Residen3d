// Convert the common renderer's real packet callbacks into native Three
// input descriptors, without re-culling, regenerating or rasterizing.
export function opaquePackets(draws,describeProgram,describeGroup){
  const output=[],vertex=new Map()
  let pipeline=null,material=null,index=null
  function state(count,instances,first,indexed){
    if(!pipeline||!material||!Number.isInteger(count)||count<1||!Number.isInteger(instances)||instances<1)
      throw Error('Unknown exact opaque packet shape')
    const streams=pipeline.attributes.map(([mode,...items],i)=>{
      const data=vertex.get(i),stride=items.reduce((n,v)=>n+v,0)
      if(!data||!data.buffer||data.offset!==0||data.size!==data.buffer.size)
        throw Error('Three bridge only accepts complete immutable stream ranges')
      if(data.size%4)throw Error('Misaligned imported vertex data')
      return {mode,items,buffer:data.buffer,records:Math.floor(data.size/(stride*4))}
    })
    if(indexed&&(!index||!['uint16','uint32'].includes(index.kind)||index.offset!==0||index.size!==index.buffer.size))
      throw Error('Three bridge only accepts complete terrain/foliage index ranges')
    output.push({pipeline,material,streams,index:indexed?index:null,count,instances,first})
  }
  const command={
    setPipeline(p){pipeline=describeProgram(p);if(!pipeline)throw Error('Non-coast pipeline in opaque draw')},
    setBindGroup(i,g){if(i!==1)throw Error('Only actual material group 1 is recorded');material=describeGroup(g)},
    setVertexBuffer(i,buffer,offset=0,size=buffer.size-offset){vertex.set(i,{buffer,offset,size})},
    setIndexBuffer(buffer,kind,offset=0,size=buffer.size-offset){index={buffer,kind,offset,size}},
    draw(count,instances=1,first=0,firstInstance=0){
      if(firstInstance)throw Error('Unexpected base instance')
      state(count,instances,first,false)
    },
    drawIndexed(count,instances=1,first=0,baseVertex=0,firstInstance=0){
      if(baseVertex||firstInstance)throw Error('Unexpected indexed vertex or instance offset')
      state(count,instances,first,true)
    }
  }
  for(const draw of draws)draw(command)
  return output
}

const programHashes=new WeakMap()
async function programHash(spec){
  if(!programHashes.has(spec)){
    programHashes.set(spec,crypto.subtle.digest('SHA-256',new TextEncoder().encode(spec.source)).then(bytes=>
      Array.from(new Uint8Array(bytes),value=>value.toString(16).padStart(2,'0')).join('')))
  }
  return programHashes.get(spec)
}
export async function exactOpaqueWork(draws,info){
  const output=opaquePackets(draws,info.program,info.group)
  return Promise.all(output.map(async p=>{
    const payload=async v=>{
      const digest=await info.bufferHash(v.buffer)
      if(!digest)throw Error('Missing exact staged geometry digest')
      return [v.buffer.size,digest]
    }
    return ['opaque-draw',p.pipeline.name,await programHash(p.pipeline),p.pipeline.topology,
      await Promise.all(p.streams.map(payload)),p.index?[p.index.kind,...await payload(p.index)]:null,
      p.count,p.instances,p.first]
  }))
}
export function blendOpaqueTrace(trace,opaque){
  const a=trace.findIndex(v=>v==='opaque'||Array.isArray(v)&&v[0]==='three-opaque')
  const end=trace.indexOf('weather-sea',a+1)
  if(a<0||end<=a||!opaque.length)throw Error('Incomplete shared-renderer trace')
  // Preserve reflection/mips, weather and resolve in original order. At
  // the inserted seam compare actual renderer packet work, not API call
  // elision/caching in either backend.
  return [...trace.slice(0,a),'opaque',...opaque,...trace.slice(end)]
}
