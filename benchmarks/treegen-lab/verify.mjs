import {spawnSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {parseOriginalGolden,parseResidentPacket,compareAssets} from './packet.mjs'
const [golden,results,binary,manifest]=process.argv.slice(2)
if(!binary)throw Error('Pass the authored golden folder, output folder and Residen3d native pack executable')
const pins=JSON.parse(readFileSync(new URL('./pins.json',import.meta.url),'utf8'))
const sha=b=>createHash('sha256').update(b).digest('hex')
mkdirSync(results,{recursive:true})
const reports=[]
const cases=manifest?JSON.parse(readFileSync(manifest,'utf8')):pins.cases.map(name=>({name,species:name}))
for(const {name,species} of cases){
  const source=readFileSync(path.join(golden,name+'.bin'))
  const ref=parseOriginalGolden(source)
  const settings=Object.fromEntries(ref.settings.trim().split('\n').map(line=>{
    const i=line.indexOf('=')
    if(i<1)throw Error('Malformed authored recipe')
    const value=line.slice(i+1)
    return [line.slice(0,i),value.startsWith("'")?value.slice(1):value]
  }))
  if(settings.species!==species)throw Error('Unexpected authored recipe species')
  delete settings.species
  const file=path.join(results,name+'.rta')
  const generated=spawnSync(binary,[species,file,...Object.entries(settings).flat()],{stdio:'inherit'})
  if(generated.error)throw generated.error
  if(generated.status!==0)throw Error('Native generator failed for '+JSON.stringify(name))
  const bin=readFileSync(file), target=parseResidentPacket(bin)
  const proof=compareAssets(ref,target)
  reports.push({name,species,settings,referenceSha256:sha(source),packetSha256:sha(bin),packetBytes:bin.length,...proof})
  console.log(name+': '+(proof.passed?'within author tolerances':proof.failures.join('; ')))
}
const report={scope:'Host-side native asset transport against original JS fixtures, not GPU rendering or performance',pins,passes:reports.filter(r=>r.passed).length,reports}
writeFileSync(path.join(results,'summary.json'),JSON.stringify(report,null,2)+'\n')
if(report.passes!==reports.length)process.exitCode=1
