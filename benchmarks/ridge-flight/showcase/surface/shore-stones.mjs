// Sparse shoreline deposits. World-space seeds make every tile independent
// of the order in which a pilot sees it. The contact terrain stays authoritative.
export const STONE_TILE=16,STONE_FLOATS=12
const ring=3,limit=384
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)}
export function shoreStoneTile(region,i,j){
  let state=(region.seed^Math.imul(i,0x9e3779b1)^Math.imul(j,0x85ebca77))>>>0
  const rand=()=>{
    state=(state+0x6d2b79f5)>>>0
    let x=Math.imul(state^state>>>15,1|state)
    x^=x+Math.imul(x^x>>>7,61|x)
    return ((x^x>>>14)>>>0)/4294967296
  }
  const records=[],ridge=!!region.worldAuthored
  const x0=i*STONE_TILE,z0=j*STONE_TILE
  if(ridge&&(x0> -50||x0+STONE_TILE< -84||z0> -236||z0+STONE_TILE< -308))return null
  if(!ridge&&Math.abs(z0-region.shoreZ(x0))>150)return null
  const patches=14+Math.floor(24*rand())
  for(let a=0;a<patches;a++){
    const cx=x0+STONE_TILE*rand(),cz=z0+STONE_TILE*rand()
    if(!ridge){
      const inland=cz-region.shoreZ(cx)
      if(inland< -1||inland>83)continue
      const f=region.surfaceAt(cx,cz)
      if(f.road>.1||f.water!==null||f.sediment>.4)continue
    }
    const h=region.heightAt(cx,cz)
    if(h<.035||h>(ridge?1.35:5.8))continue
    // Concentrate larger fragments around the high-water band. Patches
    // elongate along the shore, with smaller chips at the margins.
    const belt=1-smooth(.08,.66,Math.abs(h-.82))
    const base=(.088+.201*rand()**2)*(.38+.78*belt)
    const count=3+Math.floor((10+10*belt)*rand()),spread=.52+2.2*rand()
    const hue=rand(),tilt=(rand()-.5)*.63
    for(let k=0;k<count;k++){
      const d=rand(),along=(rand()-.5)*d*spread*2,across=((rand()-.5)*.93+tilt*along)*d
      const x=Math.fround(cx+(ridge?across:along)),z=Math.fround(cz+(ridge?along:across))
      const y=region.heightAt(x,z)
      if(y<.032||y>(ridge?1.47:6)||Math.abs(y-h)>.16+.24*d)continue
      const radius=.015+base*(1-.72*d)*(.19+.81*rand()**2.2)
      const height=Math.min(.143,radius*(.43+.39*rand()))
      const width=radius*(.53+.47*rand())
      const angle=rand()*Math.PI,buried=.10+.38*rand()
      const tint=.32*hue+.68*rand()
      records.push(x,y-height*buried,z,radius,
        Math.cos(angle),Math.sin(angle),height,width,rand(),rand(),tint,rand())
    }
  }
  return records.length?new Float32Array(records):null
}

const pageId=(i,j)=>i+4096*j
const inCove=(i,j)=>i>=-6&&i<=-4&&j>=-20&&j<=-15
const nearCoast=(region,x,z,r)=>region.worldAuthored?
  Math.abs(z+271)<42+r&&Math.abs(x+68)<22+r:Math.abs(z-region.shoreZ(x))<180+r

// Contact is independent of the eye. Deposit a soft ellipse beneath each
// rock, sampling neighbouring pages too so a cluster can cross a tile edge.
export const CONTACT_SIDE=384,CONTACT_PAGES=6
export function stoneFootprint(i,j,read){
  let bytes=null
  const n=CONTACT_SIDE,pixels=n/STONE_TILE
  for(let b=j-1;b<=j+1;b++)for(let a=i-1;a<=i+1;a++){
    const data=read(a,b)
    if(!data)continue
    for(let k=0;k<data.length;k+=STONE_FLOATS){
      const r=data[k+3],w=data[k+7]
      const x=(data[k]-i*STONE_TILE-.12*r)*pixels-.5,z=(data[k+2]-j*STONE_TILE+.19*r)*pixels-.5
      const radius=(r*1.65+.02)*pixels
      if(x+radius<0||x-radius>=n||z+radius<0||z-radius>=n)continue
      const left=Math.max(0,Math.ceil(x-radius)),right=Math.min(n-1,Math.floor(x+radius))
      const top=Math.max(0,Math.ceil(z-radius)),bottom=Math.min(n-1,Math.floor(z+radius))
      const c=data[k+4],s=data[k+5],u=1/(pixels*(r+.01)),v=1/(pixels*(w+.01))
      const strength=255*smooth(.012,.063,r)
      for(let t=top;t<=bottom;t++)for(let l=left;l<=right;l++){
        const dx=l-x,dz=t-z
        const d2=((c*dx+s*dz)*u)**2+((c*dz-s*dx)*v)**2
        if(d2>=2.56)continue
        const occlusion=Math.round(strength*(1-smooth(.24,1.6,Math.sqrt(d2))))
        bytes??=new Uint8Array(n*n)
        bytes[t*n+l]=Math.max(bytes[t*n+l],occlusion)
      }
    }
  }
  return bytes
}

export function createStoneContact(device){
  const n=CONTACT_SIDE,side=CONTACT_PAGES,size=n*side,zero=new Uint8Array(n*n)
  const texture=device.createTexture({label:'Sand contact beneath shoreline stones',size:[size,size],format:'r8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  const slot=i=>(i%side+side)%side,owners=new Map(),filled=new Set()
  let writes=0
  return {view:texture.createView(),dispose:()=>texture.destroy(),writes:()=>writes,
    ready:(i,j)=>owners.get(slot(i)+slot(j)*side)===pageId(i,j),
    install(i,j,bytes){
      const x=slot(i),z=slot(j),id=x+z*side
      if(bytes||filled.has(id)){
        device.queue.writeTexture({texture,origin:[x*n,z*n]},bytes??zero,{bytesPerRow:n},[n,n])
        writes++
      }
      if(bytes)filled.add(id)
      else filled.delete(id)
      owners.set(id,pageId(i,j))
    }}
}

// The visible silhouettes fade out by 40 m. Keep at least 48 m of
// instance pages in every direction and prepare the next bands early.
export function stoneWindow(region,upload,contact=null){
  const pages=new Map(),ridge=!!region.worldAuthored
  let lastI=null,lastJ=null,active=[],total=0,streamed=false,misses=0,uploads=0,dirty=false
  const dispose=()=>{
    for(const page of pages.values())page?.buffer.destroy()
    pages.clear();active=[];lastI=lastJ=null;total=0
  }
  function install(i,j,data){
    if(data)uploads++
    const id=pageId(i,j)
    pages.set(id,data?{count:data.length/STONE_FLOATS,buffer:upload(data),data:streamed?null:data}:null)
    if(pages.size>limit){
      const [victim,old]=pages.entries().next().value
      pages.delete(victim);old?.buffer.destroy()
    }
    if(Math.abs(i-lastI)<=ring&&Math.abs(j-lastJ)<=ring)dirty=true
  }
  function get(i,j){
    if(ridge&&!inCove(i,j))return null
    const id=pageId(i,j)
    if(!pages.has(id))install(i,j,shoreStoneTile(region,i,j))
    const page=pages.get(id)
    pages.delete(id);pages.set(id,page)
    return page
  }
  function stamp(i,j){
    if(contact&&!contact.ready(i,j))
      contact.install(i,j,stoneFootprint(i,j,(a,b)=>get(a,b)?.data))
  }
  function prime(){
    if(!ridge)return
    // The whole authored cove fits in one toroidal contact map.
    for(let j=-20;j<=-15;j++)for(let i=-6;i<=-4;i++){get(i,j);stamp(i,j)}
  }
  function forecast(pose,list){
    if(ridge)return
    streamed=true
    const [x,y,z]=pose
    if(y>166||!nearCoast(region,x,z,168))return
    const i=Math.floor(x/STONE_TILE),j=Math.floor(z/STONE_TILE)
    for(let b=j-8;b<=j+8;b++)for(let a=i-8;a<=i+8;a++){
      const id=pageId(a,b),dx=Math.abs(x-(a+.5)*STONE_TILE),dz=Math.abs(z-(b+.5)*STONE_TILE)
      const d=Math.max(dx,dz)-8
      if(pages.has(id)){
        const page=pages.get(id)
        pages.delete(id);pages.set(id,page)
      }else list.push({key:'stone:'+id,margin:Math.max(d-44,y-49),payload:{kind:'stone',i:a,j:b},
        ready:()=>pages.has(id),install:({records})=>install(a,b,records)})
      if(contact&&y<83&&Math.abs(a-i)<=2&&Math.abs(b-j)<=2&&!contact.ready(a,b))
        list.push({key:'contact:'+id,margin:Math.max(d-14,y-20),payload:{kind:'contact',i:a,j:b},
          ready:()=>contact.ready(a,b),install:({bytes})=>contact.install(a,b,bytes)})
    }
  }
  return {dispose,prime,forecast,stats:()=>({pages:pages.size,uploads,misses,contacts:contact?.writes()??0}),prepare(pose){
    const [x,y,z]=pose
    if(y>49||!nearCoast(region,x,z,64))return null
    const i=Math.floor(x/STONE_TILE),j=Math.floor(z/STONE_TILE)
    if(i!==lastI||j!==lastJ||dirty){
      const next=[]
      for(let b=j-ring;b<=j+ring;b++)for(let a=i-ring;a<=i+ring;a++){
        const id=pageId(a,b)
        if(streamed&&!pages.has(id)){misses++;continue}
        const page=streamed?pages.get(id):get(a,b)
        if(page)next.push(page)
        if(!streamed&&Math.abs(a-i)<=1&&Math.abs(b-j)<=1&&(!ridge||inCove(a,b)))stamp(a,b)
      }
      lastI=i;lastJ=j;active=next;dirty=false
      total=active.reduce((sum,p)=>sum+p.count,0)
    }
    return active.length?{active,total}:null
  }}
}

export async function createShoreStones(gpu,region,source,cloud,rock,contact=null){
  const attrs=[['instance',4,4,4]]
  const split=source.indexOf('// Material stage')
  if(split<0)throw Error('Shore stone shader seam moved')
  const [colour,sun]=await Promise.all([
    gpu.pipeline('Shore stone distance fields','const sunPass=false;\n'+source,attrs,2),
    gpu.depthPipeline('Shore stone sun depth','const sunPass=true;\n'+source.slice(0,split),attrs,0,'shadowPixel')
  ])
  const material=colour.bind([cloud,rock]),window=stoneWindow(region,data=>gpu.buffer(data),contact)
  return {dispose:window.dispose,prime:window.prime,forecast:window.forecast,stats:window.stats,prepare(pose){
    const patch=window.prepare(pose)
    if(!patch)return null
    const render=(pass,pipe,binding)=>{
      pass.setPipeline(pipe.program);pass.setBindGroup(1,binding)
      for(const p of patch.active){pass.setVertexBuffer(0,p.buffer);pass.draw(6,p.count)}
      return patch.active.length
    }
    return {instances:patch.total,draw:pass=>render(pass,colour,material),
      depthDraw:pass=>render(pass,sun,sun.bindingen)}
  }}
}
