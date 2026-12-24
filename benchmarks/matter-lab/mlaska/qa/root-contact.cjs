// Run after restoring the assets. This checks the density map at ground level,
// including the cleared trail, independently of camera movement and lighting.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
process.chdir(require('node:path').resolve(__dirname,'..'))
global.relief=new Int16Array(new Uint8Array(fs.readFileSync('assets/bed')).buffer)
const source=['pines','scene'].map(p=>fs.readFileSync(p+'.js','utf8')).join('\n')
const {shots,rootDensity,scene}=vm.runInThisContext('(()=>{'+source+'\nreturn {shots,rootDensity,scene}})()')
const a=scene().grass,field=rootDensity(a)
const results=[]
const w=4096,h=2048
assert.equal(field.length,w*h)
let every=0,supported=0
for (let j=0;j<a.length;j+=8){
 const x=Math.floor(64*(a[j]+32)),z=Math.floor(64*(a[j+2]+8))
 if(a[j+7]>=3||x<16||x>=w-16||z<16||z>=h-16)continue
 every++
 if(field[x+w*z])supported++
}
assert(supported>every*.98)
for (let id of [2,17]){
 const [name,eye]=shots[id]
 let count=0
 for(let j=0;j<a.length;j+=8)
  if(a[j+7]<2&&Math.hypot(a[j]-eye[0],a[j+1]-eye[1],a[j+2]-eye[2])<5)count++
 assert(count>0)
 results.push({name,nearTuftsBeforeCulling:count,extraTrianglesBeforeCulling:20*count})
}
// A single tuft on a bare patch, then two, then a cleared patch.
const probe=new Float32Array([0,1,8,.06,.2,.3,.45,.6])
const once=rootDensity(probe),twice=rootDensity(new Float32Array([...probe,...probe]))
const at=w*1024+2048
assert(once[at]>0&&once[at]<twice[at]&&twice[at]<2*once[at])
assert.equal(twice[at+9],0)
assert.equal(rootDensity(new Float32Array())[at],0)
console.log(JSON.stringify({width:w,height:h,bytes:field.byteLength,rootsInInterior:every,nonzeroAtPlantCentre:supported,results},null,2))
