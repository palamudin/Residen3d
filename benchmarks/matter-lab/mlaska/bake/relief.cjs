// Offline export from the actual Ground recipe in Relief 01
const fs=require('fs'),vm=require('vm')
process.chdir(__dirname+'/..')
fs.mkdirSync('work',{recursive:true})
vm.runInThisContext(fs.readFileSync('vendor/relief/terrain.js','utf8'))
const core=groundCore(fs.readFileSync('vendor/relief/ground.wasm'))
for(let k of [0,3]){
 core.reset(k,218,k===0?9:4,k===0?14:6)
 core.cam.set([.56,.78,.26,1],16)
 core.w.refresh(1)
 fs.writeFileSync('work/field'+k,core.field)
 fs.writeFileSync('work/grain'+k,core.atlas)
}
