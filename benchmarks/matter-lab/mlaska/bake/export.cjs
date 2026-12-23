const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
process.chdir(path.join(__dirname,'..'))
fs.mkdirSync('work',{recursive:true})
global.relief=new Int16Array(new Uint8Array(fs.readFileSync('assets/bed')).buffer)
for(const f of ['pines','scene'])vm.runInThisContext(fs.readFileSync(f+'.js','utf8'))
const m=scene()
for(const k of ['mesh','indices','trees'])fs.writeFileSync('work/'+k,m[k])
fs.writeFileSync('work/stones',Buffer.concat(m.rocks.map(x=>Buffer.from(x.buffer))))
for(let [name,n,z,dx,x0,z0] of [['island',256,256,2,-256,-256],['far',256,256,.625,-80,-112],['near',192,144,.16,-15.36,-11.52]]){
 let field=new Float32Array(n*z)
 for(let j=0;j<z;j++)for(let i=0;i<n;i++)field[i+j*n]=terrain(x0+(i+.5)*dx,z0+(j+.5)*dx)
 fs.writeFileSync('work/'+name,field)
}

console.log({shots:shots.length,static:m.shingle.length/8,reef:m.rawRocks,meshStones:m.rocks.reduce((n,s)=>n+s.length/8,0),tri:m.indices.length/3,crowns:m.trees.length/8,tufts:m.grass.length/8})
