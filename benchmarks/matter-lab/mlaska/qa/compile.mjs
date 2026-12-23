import {create} from 'webgpu'
import fs from 'node:fs'
const dir=new URL('../',import.meta.url)
const g=create(['backend=null']),a=await g.requestAdapter(),d=await a.requestDevice()
d.pushErrorScope('validation')
const code=['grade','soil','render','flora','wood','blade','shingle','bore','relief','chop','optics','cells','foam','water','atmosphere','distance','irradiance','visibility','post'].map(f=>fs.readFileSync(new URL(f+'.wgsl',dir),'utf8')).join('')
const mod=d.createShaderModule({code})
let errors=0
for(let m of (await mod.getCompilationInfo()).messages){console.log(m.lineNum,m.message,code.split('\n')[m.lineNum-1]);if(m.type==='error')errors++}
await d.popErrorScope()
d.destroy();console.log({errors});process.exit(+!!errors)
