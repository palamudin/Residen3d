// Geometry counts are measured submissions for the three spatial partitions,
// before hardware raster culling, excluding stencils, rocks and vegetation.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
process.chdir(path.resolve(__dirname,'..'))
const read=x=>fs.readFileSync(x,'utf8')
global.relief=new Int16Array(new Uint8Array(fs.readFileSync('assets/bed')).buffer)
const source=['pines','scene','pages','frustum'].map(p=>read(p+'.js')).join('\n')
const create=vm.runInThisContext('(()=>{'+source+'\nreturn {shots,camera,norm,sub,scene,pageTriangles,createResidentTreeFrustum}})()')
;(async()=>{
 const clip=await create.createResidentTreeFrustum(Buffer.from(read('assets/sim.b64'),'base64'))
 const m=create.scene()
 const before=m.indices.slice(),wi=m.wi.slice()
 create.pageTriangles(m)
 const {partition}=m
 function fingerprint(a){
   const f=new Int32Array(a.length/3)
   for(let i=0;i<a.length;i+=3)f[i/3]=(Math.imul(73939,a[i])+Math.imul(2374189,a[i+1]))^Math.imul(83492791,a[i+2])
   return f.sort()
 }
 assert.deepEqual(fingerprint(before),fingerprint(m.indices))
 assert.deepEqual(fingerprint(wi),fingerprint(m.wi))
 let total=0
 for(let group of Object.values(partition))total+=group.reduce((s,c)=>s+c.n/3,0)
 const views=[]
 for(let [title,e,target,fov] of create.shots){
   const m=create.camera(e,create.norm(create.sub(target,e)),fov,16/9,2.75,2560,1440)
   clip.setFromProjectionMatrix({elements:m.subarray(0,16)},false)
   const counts={}
   let submitted=0
   for(const [name,group] of Object.entries(partition)){
      counts[name]=group.reduce((s,c)=>s+(clip.intersectsSphere(c)?c.n/3:0),0)
      submitted+=counts[name]
   }
   assert.ok(submitted>0&&submitted<=total)
   views.push({title,...counts,submitted,rejectedPercent:+(100*(1-submitted/total)).toFixed(1)})
 }
 console.log(JSON.stringify({total,views},null,2))
})()
