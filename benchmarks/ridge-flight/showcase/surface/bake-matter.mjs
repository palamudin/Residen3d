// Offline only. The renderer consumes the two finished RGBA8 planes.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'

const commit='78edf737b153da51f8256c13bf94cbdb35b97a30'
const sourceHash='049013450d61f2098c571eeb92a35e9ae3506679baefbe0a2c7b7d2606b5f6cd'
const sha=data=>createHash('sha256').update(data).digest('hex')
const target=new URL('./matter-rocks.bin',import.meta.url)

export function studio(src){
  const files=['probe.js','core.js','surface.js','flow.js','render.js']
  const code=files.map(file=>{
    if(src)return readFileSync(join(src,file),'utf8')
    try{
      return execFileSync('git',['show',commit+':benchmarks/matter-lab/src/'+file],
        {cwd:import.meta.dirname,encoding:'utf8',windowsHide:true})
    }catch(cause){
      throw Error('Missing Matter Lab Studio '+commit+'. Use --src with the benchmarks/matter-lab/src directory from that revision.',{cause})
    }
  }).join('\n').replaceAll('\r\n','\n')
  if(sha(code)!==sourceHash)throw Error('The Matter Lab sources differ from '+commit)
  // Same script order and API as Matter Lab's own bake.cjs.
  return new Function(code+'\nreturn {recipes,grow,fields,surface}')()
}

const linear=Array.from({length:256},(_,i)=>{
  const x=i/255
  return x<=.04045?x/12.92:((x+.055)/1.055)**2.4
})
const srgb=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055))

// A 4x4 box covers a whole number of texels in each periodic cut. Filter
// within each rock before packing, so the seam never mixes different rocks.
export function packRocks(basalt,porphyry){
  const n=basalt.n,side=n/4,width=side*2,plane=width*side*4
  if(!Number.isInteger(side)||side<1||basalt.m!==n||porphyry.n!==n||porphyry.m!==n)
    throw Error('Expected two equal square cuts divisible by four')
  const data=Buffer.alloc(plane*2)
  for(const [tile,face] of [basalt,porphyry].entries()){
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
      let r=0,g=0,b=0,nx=0,ny=0,nz=0,rough=0,ao=0
      for(let v=0;v<4;v++)for(let u=0;u<4;u++){
        const i=(4*y+v)*n+4*x+u
        r+=linear[face.r[i]];g+=linear[face.g[i]];b+=linear[face.b[i]]
        // Studio exports (dx,-dy,1). Terrain maps the second axis to
        // world +Z, so undo the green flip before quantizing the mean.
        const dx=face.dx[i],dy=face.dy[i],w=1/Math.hypot(dx,dy,1)
        nx+=dx*w;ny+=dy*w;nz+=w
        rough+=face.rough[i];ao+=face.ao[i]
      }
      const j=(width*y+side*tile+x)*4,k=plane+j
      data[j]=srgb(r/16);data[j+1]=srgb(g/16);data[j+2]=srgb(b/16);data[j+3]=255
      const length=Math.hypot(nx,ny,nz)
      data[k]=Math.round(127.5*(1+nx/length))
      data[k+1]=Math.round(127.5*(1+ny/length))
      data[k+2]=Math.round(rough/16);data[k+3]=Math.round(255*ao/16)
    }
  }
  return data
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values:{src,check}}=parseArgs({options:{src:{type:'string'},check:{type:'boolean'}}})
  const {recipes,grow,fields,surface}=studio(src)
  function cut(name){
    const mat=recipes.findIndex(r=>r.name===name)
    const cfg={...recipes[mat],mat,seed:218,cut:0,binding:100,cooling:48}
    return surface(fields(grow(cfg),cfg,512,false)[0],null,0)
  }
  const data=packRocks(cut('Basalt'),cut('Porphyry'))
  if(check){
    if(!data.equals(readFileSync(target)))throw Error('matter-rocks.bin differs from the pinned Matter Lab bake')
  }else writeFileSync(target,data)
  console.log(check?'Verified':'Wrote','matter-rocks.bin',data.length,'bytes, SHA-256',sha(data))
}
