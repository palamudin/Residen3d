// Keep full original component arrays in one owned backing buffer.
// The typed-array views do not clone payload bytes. GPU upload is a separate operation.
const pixelLevels=(w,h,n)=>Array.from({length:n},(_,i)=>Math.max(1,w>>i)*Math.max(1,h>>i)*4)
function reader(bytes) {
  const view=ArrayBuffer.isView(bytes)?new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength):new Uint8Array(bytes)
  if(view.byteOffset%4!==0)throw Error('Packet must start at a four-byte-aligned byte offset')
  let i=0
  const take=(n,Type=Uint8Array)=>{
    if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid packet array')
    const size=n*Type.BYTES_PER_ELEMENT
    if(!Number.isSafeInteger(size)||i+size>view.length)throw Error('Truncated packet')
    const values=new Type(view.buffer,view.byteOffset+i,n)
    i+=size
    return values
  }
  const word=()=>take(1,Uint32Array)[0]
  const text=()=>{const count=word();return new TextDecoder().decode(take(Math.ceil(count/4)*4).subarray(0,count))}
  const done=()=>{if(i!==view.length)throw Error('Unexpected packet tail')}
  return {take,word,text,done,buffer:view.buffer}
}
function meshes(q,count,format) {
  if(count>1024)throw Error('Too many plant parts')
  return Array.from({length:count},()=>{
    const leaf=q.word(),nodes=q.word(),elements=q.word()
    if(elements%3||leaf>1)throw Error('Invalid plant part')
    const positions=q.take(nodes*3,Float32Array), normals=q.take(nodes*3,Float32Array), colors=q.take(nodes*3,Float32Array)
    const uvs=q.take(nodes*2,Float32Array), indices=q.take(elements,Uint32Array)
    const images=Array.from({length:3},()=>{
      const width=q.word(),height=format==='resident'?q.word():width,levels=q.word()
      if(width>4096||height!==width||levels>13 || (width>0)!==(levels>0))throw Error('Invalid original image layout')
      const lengths=pixelLevels(width,height,levels), total=lengths.reduce((n,x)=>n+x,0)
      if(format==='resident'&&q.word()!==total)throw Error('Invalid image byte count')
      const data=q.take(total)
      return {width,height,levels,data}
    })
    return {leaf:!!leaf,positions,normals,colors,uvs,indices,images}
  })
}
export function parseResidentPacket(bytes) {
  const q=reader(bytes)
  if(new TextDecoder().decode(q.take(4))!=='RTA1'||q.word()!==1)throw Error('Unsupported Residen3d tree asset packet')
  const parts=meshes(q,q.word(),'resident')
  q.done()
  return {parts,buffer:q.buffer}
}
export function parseOriginalGolden(bytes) {
  const q=reader(bytes)
  if(q.text()!=='plant')throw Error('Expected complete author plant golden, not a sampled shape')
  const settings=q.text()
  const parts=meshes(q,q.word(),'author')
  q.done()
  return {settings,parts,buffer:q.buffer}
}
export function compareAssets(reference,candidate) {
  const failures=[], parts=[]
  if(reference.parts.length!==candidate.parts.length)return {passed:false,failures:['part count mismatch'],parts}
  const limits={positions:1e-4,normals:1e-2,colors:1e-3,uvs:1e-5,indices:0}
  for(const [i,a] of reference.parts.entries()){
    const b=candidate.parts[i],counts={}
    if(a.leaf!==b.leaf)failures.push('part '+i+': material role')
    for(const [field,tolerance] of Object.entries(limits)){
      const A=a[field],B=b[field]
      if(A.length!==B.length){failures.push('part '+i+': '+field+' length');continue}
      let far=0,notExact=0,max=0
      for(let j=0;j<A.length;j++){
        const d=Math.abs(A[j]-B[j])
        notExact+= +(d!==0)
        far+= +(!(d<=tolerance))
        max=Math.max(max,d)
      }
      if(far)failures.push('part '+i+': '+field+' tolerance ('+far+')')
      counts[field]={count:A.length,far,notExact,max}
    }
    const images=a.images.map((A,j)=>{
      const B=b.images[j],r=[]
      if(A.width!==B.width||A.height!==B.height||A.levels!==B.levels){
        failures.push('part '+i+': image '+j+' dimensions or mip levels');return r
      }
      let v=0
      for(const n of pixelLevels(A.width,A.height,A.levels)){
        let far=0,notExact=0,max=0
        for(let p=v;p<v+n;p++){
          const d=Math.abs(A.data[p]-B.data[p])
          far+= +(d>2);notExact+= +(d!==0);max=Math.max(max,d)
        }
        // Match the upstream author comparison policy so any expected floating-point drift is explicit.
        if(far>Math.floor(n/1000))failures.push('part '+i+': image '+j+' mip '+r.length+' tolerance ('+far+')')
        v+=n;r.push({count:n,far,notExact,max})
      }
      return r
    })
    parts.push({leaf:a.leaf,counts,images})
  }
  return {passed:failures.length===0,failures,parts}
}
