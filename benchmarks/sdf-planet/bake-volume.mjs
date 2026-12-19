// Offline only. Pin the same scripts and recipe as Ridge's Matter rock cuts.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'

const commit='78edf737b153da51f8256c13bf94cbdb35b97a30'
const sourceHash='049013450d61f2098c571eeb92a35e9ae3506679baefbe0a2c7b7d2606b5f6cd'
const sha=data=>createHash('sha256').update(data).digest('hex')
const target=new URL('./matter-volume.bin',import.meta.url)

function studio(src){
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
  return new Function(code+'\nreturn {recipes,grow,noise3,section,W,Z}')()
}

const linear=Array.from({length:256},(_,i)=>{
  const x=i/255
  return 255*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
})

// Studio wraps X and Y. Reflect the filtered slices through both free Z
// boundaries so that repeat sampling never blends unrelated mineral faces.
// Keep only two sections of the original growth in memory at a time.
export function packVolume(width,depth,slice){
  if(![width,depth].every(n=>Number.isInteger(n)&&n>=2&&n%2===0))
    throw Error('Expected even Matter lattice dimensions')
  const side=width/2,stride=side*side*4
  const data=Buffer.alloc(stride*depth)
  for(let z=0;z<depth/2;z++){
    const pair=[slice(2*z),slice(2*z+1)]
    if(pair.some(s=>s.n!==width||s.m!==width))throw Error('Unexpected Matter section dimensions')
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
      let r=0,g=0,b=0,rough=0
      for(const s of pair)for(let v=0;v<2;v++)for(let u=0;u<2;u++){
        const i=(2*y+v)*width+2*x+u
        r+=linear[s.r[i]];g+=linear[s.g[i]];b+=linear[s.b[i]]
        rough+=s.rough[i]
      }
      const offset=z*stride+4*(y*side+x)
      data[offset]=Math.round(r/8)
      data[offset+1]=Math.round(g/8)
      data[offset+2]=Math.round(b/8)
      data[offset+3]=Math.round(rough/8)
    }
    data.copy(data,(depth-1-z)*stride,z*stride,(z+1)*stride)
  }
  return data
}

export function bakeVolume(src){
  const {recipes,grow,noise3,section,W,Z}=studio(src)
  const mat=recipes.findIndex(r=>r.name==='Porphyry')
  const cfg={...recipes[mat],mat,seed:218,cut:0,binding:100,cooling:48}
  const vol=grow(cfg),noise=noise3(cfg.seed)
  // section samples at cut + 1. Every plane comes from this one growth,
  // including the same 3D domain distortion, pores and grain boundaries.
  return packVolume(W,Z,z=>section(vol,{...cfg,cut:z-1},W,0,noise))
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values:{src,check}}=parseArgs({options:{src:{type:'string'},check:{type:'boolean'}}})
  const data=bakeVolume(src)
  if(check){
    if(!data.equals(readFileSync(target)))throw Error('matter-volume.bin differs from the pinned Matter Lab bake')
  }else writeFileSync(target,data)
  console.log(check?'Verified':'Wrote','matter-volume.bin',data.length,'bytes, SHA-256',sha(data))
}
