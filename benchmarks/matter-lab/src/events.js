const materialNames=['Timber','Basalt','Alloy','Ceramic'];
const formNames=['Beam','Block','Column','Hollow shell'];
const testCases=[
 {name:'Deep freeze',form:0,mat:0,air:26,wet:92,temp:-155,travel:14,inlet:0,outlet:0,bond:94,ramp:148},
 {name:'Rock crush',form:1,mat:1,air:23,wet:10,temp:20,travel:25,inlet:0,outlet:0,bond:91,ramp:175},
 {name:'Buckling',form:2,mat:2,air:3,wet:0,temp:20,travel:16,inlet:0,outlet:0,bond:125,ramp:190},
 {name:'Implosion',form:3,mat:2,air:8,wet:0,temp:20,travel:0,inlet:0,outlet:88,bond:80,ramp:152},
 {name:'Burst',form:3,mat:3,air:6,wet:0,temp:20,travel:0,inlet:88,outlet:0,bond:87,ramp:148},
 {name:'Thermal cycle',form:1,mat:3,air:23,wet:68,temp:178,travel:0,inlet:0,outlet:0,bond:138,ramp:122,unload:1}
];
// [temperature, free linear strain, stiffness multiplier, failure strain multiplier, frozen fraction].
const curves=[
 [[-200,-.047,1.38,.25,1],[-80,-.024,1.27,.41,1],[-12,-.009,1.12,.71,1],[0,-.005,1.04,.88,0],[20,0,1,1,0],[100,.015,.81,.9,0],[200,.033,.56,.72,0]],
 [[-200,-.015,1.17,.7,1],[-12,-.002,1.03,.88,1],[0,-.001,1,.97,0],[20,0,1,1,0],[120,.008,.95,.9,0],[200,.022,.81,.77,0]],
 [[-200,-.022,1.22,.73,1],[-12,-.004,1.05,.91,1],[0,-.002,1.01,.97,0],[20,0,1,1,0],[200,.026,.77,1.12,0]],
 [[-200,-.023,1.12,.57,1],[-12,-.004,1.03,.91,1],[0,-.002,1,.96,0],[20,0,1,1,0],[100,.021,.89,.83,0],[200,.049,.81,.61,0]]
];
function eventEngine(binary){
 const mod=new WebAssembly.Module(binary),wasm=new WebAssembly.Instance(mod).exports;
 const heap=wasm.memory.buffer, f=(ptr,len)=>new Float32Array(heap,ptr,len);
 const poses=f(wasm.poses(),2048*16),report=f(wasm.stats(),32),params=f(wasm.args(),32),table=f(wasm.curves(),1025*4);
 const seed=f(wasm.seeds_ptr(),2048*12),pairs=f(wasm.pairs_ptr(),18000*4);
 const dead=new Int32Array(heap,wasm.split_ptr(),18000);
 let mesh;
 function init(model){
  mesh=model;
  const {particles,bonds,dims,form,material,air}=mesh;
  if(particles.length>2048||bonds.length>18000)throw Error('Cell budget exceeded');
  particles.forEach((p,i)=>seed.set([...p.pos,p.flaw,p.grain,p.density,p.edge,p.base,p.top,p.inner,p.outer,air*.01*(.41+1.18*p.flaw)],i*12));
  bonds.forEach((p,i)=>pairs.set([p.a,p.b,p.area,p.noise],i*4));
  const rows=curves[material];let j=1;
  for(let i=0;i<=1024;i++){
    const t=i/2.56-200;
    while(j<rows.length-1&&t>rows[j][0])j++;
    const a=rows[j-1],b=rows[j],u=(t-a[0])/(b[0]-a[0]);
    for(let k=0;k<4;k++)table[4*i+k]=a[k+1]+u*(b[k+1]-a[k+1])
  }
  wasm.init(particles.length,bonds.length,material,form,dims[0],dims[1],air*.01)
 }
 function tick(c){
  params.set([c.temp,c.wet*.01,c.rate*.01,c.bond*.01,c.travel*.01,c.inlet*.01,c.outlet*.01,c.ramp,+c.unload,c.gravity*.01]);
  wasm.step()
 }
 return {wasm,heap,poses,dead,params,report,table,init,tick}
}
const newExperiment=(i,seed=218)=>({seed,unload:0,rate:100,gravity:100,...testCases[i]});
const eventLimit=300;
