import {CLOUD,cloudRatio} from './cloud-field.mjs'

// 32 km repeat. Each texel stores two conservative vertical intervals for
// an entire 83 m square, encoded in 20 m increments. Their signed distance
// along Y applies inside that column only, never across tile edges.
export const SUPPORT_SIZE=CLOUD.weatherSize*2
const N=CLOUD.weatherSize,step=.020
const cache=new WeakMap()

// A bilinear sample is a convex combination of taps. Include half a texel
// beyond the footprint for f32 coordinates and filter precision. Pad the
// sampled UNORM range by a level before using it in dependent reads.
// First four outputs are RGBA maxima, next four RGBA minima.
function envelope(bytes,x0,x1,y0,y1,out){
  let r=0,g=0,b=0,a=0,rMin=255,gMin=255,bMin=255,aMin=255
  const west=Math.floor(x0-1),east=Math.ceil(x1),north=Math.ceil(y1)
  for(let j=Math.floor(y0-1);j<=north;j++){
    const row=((j+N)%N)*N
    for(let i=west;i<=east;i++){
      const k=(row+(i+N)%N)*4
      r=Math.max(r,bytes[k]);g=Math.max(g,bytes[k+1])
      b=Math.max(b,bytes[k+2]);a=Math.max(a,bytes[k+3])
      rMin=Math.min(rMin,bytes[k]);gMin=Math.min(gMin,bytes[k+1])
      bMin=Math.min(bMin,bytes[k+2]);aMin=Math.min(aMin,bytes[k+3])
    }
  }
  out[0]=(r+1)/255;out[1]=(g+1)/255;out[2]=(b+1)/255;out[3]=(a+1)/255
  out[4]=(rMin-1)/255;out[5]=(gMin-1)/255;out[6]=(bMin-1)/255;out[7]=(aMin-1)/255
}

// Invert both monotone halves of profile(). For nonzero density,
// shape >= .075*1.40 = .105. smoothstep(-.18,.18,-.11) < .099,
// and 1-smoothstep(.97,1,.995) < .075. Thus pr can be no larger than
// either cap below. Round endpoints outward including a 1 m guard.
function intervals(base,peak,top,low,offset,pad){
  const table=new Uint8Array(256*2)
  for(let w=0;w<256;w++){
    const cap=Math.min(.995,w/255-offset+.11)
    if(cap<low){table[2*w]=255;continue} // inverted => always outside
    const t=(cap-low)/(1-low)
    const inverse=.5-Math.sin(Math.asin(1-2*t)/3)
    table[2*w]=Math.floor((peak-(peak-base)*inverse-pad-.001)/step)
    table[2*w+1]=Math.ceil((peak+(top-peak)*t**(1/1.33)+pad+.001)/step)
  }
  return table
}

// Follow the same three chained weather() reads in source texels. The
// coordinate ranges cover all possible previous reads in the tile. Round
// weather upward with a .001 arithmetic guard and cache only complete data.
const ceiling=(b,c,w)=>Math.min(255,Math.max(0,Math.ceil(255*(.501+1.30*(.61*b+.31*c+.08*w-.50)))))
async function weatherCeilings(weather,yieldTask,signal){
  if(cache.has(weather))return cache.get(weather)
  const broad=new Float64Array(8),cells=new Float64Array(8),warp=new Float64Array(8)
  const limits=new Uint8Array(SUPPORT_SIZE**2*2)
  const ox=.361*N,oy=.217*N,u=.034*N,v=.042*N
  for(let y=0,k=0;y<SUPPORT_SIZE;y++){
    for(let x=0;x<SUPPORT_SIZE;x++){
      envelope(weather,x*.5+ox,(x+1)*.5+ox,y*.5+oy,(y+1)*.5+oy,broad)
      envelope(weather,x-ox+u*broad[6],x+1-ox+u*broad[2],
        y-oy+u*broad[7],y+1-oy+u*broad[3],cells)
      envelope(weather,x*2.5+ox+v*cells[4],(x+1)*2.5+ox+v*cells[0],
        y*2.5+oy+v*cells[5],(y+1)*2.5+oy+v*cells[1],warp)
      limits[k++]=ceiling(broad[0],cells[2],warp[1])
      limits[k++]=ceiling(broad[1],cells[3],warp[0])
    }
    if(yieldTask&&y%8===7)await yieldTask(signal)
  }
  cache.set(weather,limits)
  return limits
}

export async function prepareCloudSupport({weather},preset,{baseline=false,fold=false}={},yieldTask,signal){
  signal?.throwIfAborted()
  const mode=cloudRatio(preset,baseline)
  // The 26 km mask has a different period. Its global maximum is safe at
  // any drift and time. Allow the full folded underside displacement too.
  const cover=mode.cover+(preset===1&&!baseline ? .06 : 0)
  const pad=fold ? .0575*(.47+.78*mode.flatness) : 0
  const low=intervals(CLOUD.min/1000,1.44,3.48-1.42*mode.flatness,.42,.50-cover,pad)
  const high=intervals(3.54,3.80,4.78,.44,.66-cover*.88,0)
  const limits=await weatherCeilings(weather,yieldTask,signal)
  signal?.throwIfAborted()
  const data=new Uint8Array(SUPPORT_SIZE**2*4)
  for(let i=0,k=0;i<limits.length;i+=2){
    const a=2*limits[i],b=2*limits[i+1]
    data[k++]=low[a];data[k++]=low[a+1];data[k++]=high[b];data[k++]=high[b+1]
  }
  return data
}
