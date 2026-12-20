// Offline mineral sorting. Read the same pinned Studio build as bake-matter.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {parseArgs} from 'node:util'
import {pathToFileURL} from 'node:url'
import {studio} from './bake-matter.mjs'

const target=new URL('./matter-sand.bin',import.meta.url)
const clamp=x=>Math.max(0,Math.min(1,x))
const byte=x=>Math.round(255*clamp(x))
export function sortSand(face,size=512,seed=218){
  // A sorted deposit from a granite section. Preserve the measured tint,
  // fracture, roughness and grain relief of each mineral through transport.
  const minerals=Array.from({length:6},()=>[])
  for(let i=0;i<face.n*face.m;i++)minerals[face.phase[i]].push(i)
  if(!minerals[1].length||!minerals[2].length)throw Error('Expected quartz and feldspar from Matter Lab')
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return (seed>>>8)/16777216
  }
  const at=phase=>{
    const group=minerals[phase].length?minerals[phase]:minerals[1]
    return group[Math.floor(random()*group.length)]
  }
  const n=size*size,plane=n*4,packed=Buffer.alloc(2*plane)
  // A toroidal signed distance in texels to the edge of the larger chips.
  // Smooth flattened ellipses give both the protruding cap and its contact rim.
  const dist=new Float32Array(n).fill(64),lift=new Float32Array(n),chips=new Int32Array(n)
  const index=(x,y)=>((y+size)%size)*size+(x+size)%size
  for(let j=0;j<Math.round(n/126);j++){
    const x=random()*size,y=random()*size,r=.48+Math.pow(random(),6)*4.6
    const angle=random()*Math.PI,c=Math.cos(angle),s=Math.sin(angle),b=.48+.52*random()
    const a=random(),id=at(a<.15?3:a<.54?1:a<.63?4:a<.98?2:5)
    const width=Math.ceil(r+3),height=.25+random()*.54
    for(let v=Math.floor(y)-width;v<=y+width;v++)for(let u=Math.floor(x)-width;u<=x+width;u++){
      const i=index(u,v),dx=u+.5-x,dy=v+.5-y
      const d=Math.hypot(c*dx+s*dy,(c*dy-s*dx)/b)
      if(d-r>=dist[i])continue
      dist[i]=d-r;chips[i]=id
      lift[i]=height*Math.sqrt(Math.max(0,r*r-d*d))
    }
  }
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i++){
    const a=random(),source=at(a<.53?1:a<.962?2:a<.991?3:5)
    const chip=clamp(.5-dist[i]),id=chip>.5?chips[i]:source
    const grit=(random()-.5)*.16
    const j=4*i,k=plane+j
    // The lighter grains are multiply scattering. Larger fragments retain
    // the source mineral colour. Preserve a continuous edge in all channels.
    const dust=1+grit-.08*face.damage[source]/255
    function pigment(c,base){
      const grain=(.62*base+.38*face[c][source]/255)*dust
      const stone=(face[c][chips[i]]/255*.76+.112)*(1+grit)
      return byte(grain+(stone-grain)*chip)
    }
    packed[j]=pigment('r',.935);packed[j+1]=pigment('g',.815);packed[j+2]=pigment('b',.636)
    packed[j+3]=byte(lift[i]*.24)
    const nx=(lift[index(x-1,y)]-lift[index(x+1,y)])*.57+face.dx[id]*.55+(random()-.5)*.47
    const nz=(lift[index(x,y-1)]-lift[index(x,y+1)])*.57+face.dy[id]*.55+(random()-.5)*.47
    const scale=.5/Math.hypot(1,nx,nz)
    packed[k]=byte(.5+nx*scale);packed[k+1]=byte(.5+nz*scale)
    packed[k+2]=byte(.33+.54*face.rough[id]/255+.15*(1-chip))
    packed[k+3]=byte((.78+.22*face.ao[id])*(1-.30*clamp(1-Math.abs(dist[i])*.77)))
  }
  return packed
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values:{src,check}}=parseArgs({options:{src:{type:'string'},check:{type:'boolean'}}})
  const {recipes,grow,fields,surface}=studio(src)
  const mat=recipes.findIndex(r=>r.name==='Granite')
  const cfg={...recipes[mat],mat,seed:218,cut:0,binding:100,cooling:48}
  const face=surface(fields(grow(cfg),cfg,512,false)[0],null,0)
  const data=sortSand(face)
  if(check){
    if(!data.equals(readFileSync(target)))throw Error('matter-sand.bin differs from the Studio sediment bake')
  }else writeFileSync(target,data)
  console.log(check?'Verified':'Wrote','matter-sand.bin',data.length,'bytes, SHA-256',createHash('sha256').update(data).digest('hex'))
}
