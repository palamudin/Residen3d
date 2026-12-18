// Tarmac cloud lab, approved RIGHT/reference recipe. No embedded site
// libraries, demo imagery or files from the game. Generation is deterministic.
export const CLOUD=Object.freeze({
  id:'tarmac-optical-clouds/2',volumeSize:56,weatherSize:192,metersPerUnit:1000,
  min:830,max:4800,radius:36000,erosion:1.40,opticalAmbient:true,
  primarySteps:200,sunSteps:5,shadowSteps:24,shadowSize:256,halfResolution:true
})
export const CLOUD_PRESETS=Object.freeze([
  Object.freeze({name:'Partly cloudy',cover:.37,flatness:0}),
  Object.freeze({name:'Cloudy',cover:.525,flatness:.18}),
  Object.freeze({name:'Overcast',cover:.75,flatness:.84})
])
const fract=x=>x-Math.floor(x)
const soft=x=>x*x*(3-2*x)
export const lerp=(a,b,t)=>a+(b-a)*t
export const saturate=a=>Math.min(1,Math.max(0,a))
export const smooth=(a,b,x)=>soft(saturate((x-a)/(b-a)))
const wrap=(x,n)=>(x%n+n)%n
function hash(x,y,z,k){
  let h=Math.imul(x+13,374761393)^Math.imul(y+19,668265263)^Math.imul(z+31,1446647037)^Math.imul(k+39,1597334677)
  h=Math.imul(h^(h>>>13),1274126177)
  return ((h^(h>>>16))>>>0)/4294967296
}
function periodic(x,y,z,n,k){
  x*=n;y*=n;z*=n
  const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z),fx=soft(fract(x)),fy=soft(fract(y)),fz=soft(fract(z))
  const h=(i,j,l)=>hash(wrap(a+i,n),wrap(b+j,n),wrap(c+l,n),k)
  return lerp(lerp(lerp(h(0,0,0),h(1,0,0),fx),lerp(h(0,1,0),h(1,1,0),fx),fy),
    lerp(lerp(h(0,0,1),h(1,0,1),fx),lerp(h(0,1,1),h(1,1,1),fx),fy),fz)
}
function cellular(x,y,z,n,k){
  x*=n;y*=n;z*=n
  const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z)
  let best=4
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let l=-1;l<=1;l++){
    const a=X+i,b=Y+j,c=Z+l,A=wrap(a,n),B=wrap(b,n),C=wrap(c,n)
    const dx=a+hash(A,B,C,k)-x,dy=b+hash(A,B,C,k+11)-y,dz=c+hash(A,B,C,k+23)-z
    best=Math.min(best,dx*dx+dy*dy+dz*dz)
  }
  return 1-Math.min(1,Math.sqrt(best)*.83)
}
const byte=x=>Math.round(saturate(x)*255)
let cached=null
function* buildCloudTextures(){
  const N=CLOUD.volumeSize,W=CLOUD.weatherSize,voxels=new Uint8Array(N**3*4),weather=new Uint8Array(W**2*4)
  for(let z=0,o=0;z<N;z++){
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const a=x/N,b=y/N,c=z/N
    voxels[o++]=byte(.64*cellular(a,b,c,5,0)+.36*periodic(a,b,c,6,10))
    voxels[o++]=byte(.63*cellular(a,b,c,9,19)+.37*periodic(a,b,c,10,17))
    voxels[o++]=0;voxels[o++]=255
    }
    if(z%2===1)yield
  }
  for(let y=0,o=0;y<W;y++)for(let x=0;x<W;x++)for(let k=0;k<4;k++){
    weather[o++]=byte(.71*periodic(x/W,y/W,0,7,k*9)+.29*periodic(x/W,y/W,0,19,k*13+4))
  }
  const volume=[{size:N,data:voxels}]
  for(let src=N;src>1;){
    const next=Math.floor(src/2),current=volume.at(-1).data,level=new Uint8Array(next**3*4),scale=src/next
    // Exact box weights for the non-power-of-two dimensions. No samples
    // disappear at 7 -> 3; each destination texel covers its whole cell.
    const taps=Array.from({length:next},(_,i)=>{
      const a=i*scale,b=(i+1)*scale,hit=[]
      for(let j=Math.floor(a);j<Math.ceil(b)&&j<src;j++)hit.push([j,(Math.min(b,j+1)-Math.max(a,j))/scale])
      return hit
    })
    for(let z=0,o=0;z<next;z++){
      for(let y=0;y<next;y++)for(let x=0;x<next;x++){
      let r=0,g=0
      for(const [c,cw] of taps[z])for(const [b,bw] of taps[y])for(const [a,aw] of taps[x]){
        const id=((c*src+b)*src+a)*4,w=aw*bw*cw
        r+=w*current[id];g+=w*current[id+1]
      }
      level[o++]=Math.round(r);level[o++]=Math.round(g);level[o++]=0;level[o++]=255
      }
      if(z%4===3)yield
    }
    volume.push({size:next,data:level});src=next
  }
  return Object.freeze({weather,weatherSize:W,volume:Object.freeze(volume)})
}
export function cloudTextures(){
  if(cached)return cached
  const work=buildCloudTextures()
  let next=work.next()
  while(!next.done)next=work.next()
  return cached=next.value
}
export async function prepareCloudTextures(yieldTask,signal){
  signal?.throwIfAborted()
  if(cached)return cached
  const work=buildCloudTextures()
  let next=work.next()
  while(!next.done){
    await yieldTask(signal)
    signal?.throwIfAborted()
    next=work.next()
  }
  return cached=next.value
}
export function cloudRatio(preset,baseline=false){
  if(!Number.isInteger(preset)||!CLOUD_PRESETS[preset])throw Error('Unknown Tarmac cloud coverage preset')
  return baseline&&preset===1?{...CLOUD_PRESETS[1],cover:.54}:CLOUD_PRESETS[preset]
}
export function cloudSun(elevation=27){
  const a=elevation*Math.PI/180
  const xyz=[.55*Math.cos(a),Math.sin(a),-.835*Math.cos(a)]
  const l=Math.hypot(...xyz)
  return xyz.map(x=>x/l)
}
export function cloudSlab(y,dy){
  if(!Number.isFinite(y)||!Number.isFinite(dy))throw Error('Bad cloud ray')
  if(Math.abs(dy)<.000001)return y>=CLOUD.min&&y<=CLOUD.max?[0,CLOUD.radius]:null
  const a=(CLOUD.min-y)/dy,b=(CLOUD.max-y)/dy
  const lo=Math.max(0,Math.min(a,b)),hi=Math.min(CLOUD.radius,Math.max(a,b))
  return hi>lo?[lo,hi]:null
}
