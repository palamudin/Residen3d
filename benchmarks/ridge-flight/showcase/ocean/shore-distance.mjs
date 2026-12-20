// A small signed field around Ridge's authored cove. Its underwater
// triangles end a few metres offshore. Extend only the optical shelf.
// Distances are positive in the sea, negative on land, in world metres.
export const COVE=Object.freeze({x:-156,z:-367,size:192,range:32})

// Squared Euclidean distance transform. For each scan line the lower
// envelope of parabolas gives one nearest source per sample in linear time.
// Skip empty sites so completely dry or submerged tiles also saturate.
export function signedCoast(mask,width,height){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||mask.length!==width*height)
    throw Error('Invalid shore grid')
  const n=Math.max(width,height),site=new Int32Array(n),edge=new Float64Array(n),row=new Float64Array(n)
  const work=new Float64Array(mask.length),result=new Float32Array(mask.length)
  function scan(first,stride,len){
    let k=-1
    for(let x=0,i=first;x<len;x++,i+=stride){
      const d=row[x]=work[i]
      if(!Number.isFinite(d))continue
      let from=-Infinity
      while(k>=0){
        const j=site[k]
        from=(d+x*x-row[j]-j*j)/(2*(x-j))
        if(from>edge[k])break
        k--
      }
      k++;site[k]=x;edge[k]=from
    }
    if(k<0)return
    for(let x=0,i=first,j=0;x<len;x++,i+=stride){
      while(j<k&&edge[j+1]<=x)j++
      const s=site[j]
      work[i]=row[s]+(s-x)*(s-x)
    }
  }
  for(const land of [true,false]){
    for(let i=0;i<mask.length;i++)work[i]=Boolean(mask[i])===land?0:Infinity
    for(let y=0;y<height;y++)scan(y*width,1,width)
    for(let x=0;x<width;x++)scan(x,width,height)
    for(let i=0;i<mask.length;i++)if(Boolean(mask[i])!==land)
      result[i]=(land?1:-1)*(Math.sqrt(work[i])-.5)
  }
  return result
}

export function ridgeShelf(device,heightAt){
  const {x,z,size,range}=COVE,mask=new Uint8Array(size*size)
  for(let j=0,i=0;j<size;j++)for(let k=0;k<size;k++,i++)mask[i]=heightAt(x+k+.5,z+j+.5)>.04
  const metres=signedCoast(mask,size,size)
  for(let i=0;i<mask.length;i++)mask[i]=Math.round(255*Math.min(1,Math.max(0,.5+.5*metres[i]/range)))
  const texture=device.createTexture({label:'Ridge beach signed distance',size:[size,size],format:'r8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  device.queue.writeTexture({texture},mask,{bytesPerRow:size},[size,size])
  return texture
}

export const shelfCode=`
    // The field controls optical depth where the authored shelf ends.
    // Leave the depth test, FFT hit point and all land geometry untouched.
    var extension=0.;
    var coastDistance=0.;
    let st=(wp.xz-vec2f(${COVE.x}.,${COVE.z}.))/${COVE.size}.;
    let radius=max(abs(st.x-.5),abs(st.y-.5));
    if radius<.49 {
      coastDistance=(textureSampleLevel(shoreDistance,linearRepeat,st,0.).r*2.-1.)*${COVE.range}.;
      let beach=1.-smoothstep(30.,49.,abs(wp.z+271.));
      let shelf=(1.-smoothstep(.38,.49,radius))*beach*(1.-smoothstep(22.,31.,coastDistance));
      extension=shelf*select(1.,max(smoothstep(.18,.56,-hit.y),smoothstep(2.,7.,coastDistance)),terrainDepth<1.);
    }`
