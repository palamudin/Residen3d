// One row describes a grain skeleton. Densities in kg/m³, pressures in kPa.
// [grain, loose, dense, half pressure, shear pressure, lateral yield,
// friction slope, capillary support, dry cohesion length, mobility, wet %, grain relief]
const grounds=[
 ['Sand',       [2650,1470,1780, 65, 49,.45,.625,1.00,.01,.95,  2,.10],'Loose grains slide down steep banks. A little water helps the ridges hold.'],
 ['Powder snow',[917,  100, 430, 28, 18,.16,.568,.66, 1.5,.38,  0,.17],'Air escapes as the ice skeleton packs. A second pass finds a denser bed.'],
 ['Packed snow',[917,  340, 575,145, 98,.13,.755,.49, 2.8,.27,  1,.13],'An older, denser bed with less room for further collapse.'],
 ['Gravel',     [2700,1520,1850,160,105,.40,.80, .19,.06,.89,  3,1.12],'Interlocking stones resist motion and roll into steep banks.'],
 ['Loam',       [2630,1120,1660,107, 72,.38,.72, .87,.65,.67, 28,.48],'Soil aggregates compact and break up. Moisture changes how the banks hold.'],
 ['Clay',       [2720,1420,1840,215,145,.49,.77, .68,2.4,.37, 54,.16],'Cohesive earth retains sharp tread detail. More pore water softens it.'],
 ['Mud',        [2650,1110,1580, 92, 31,.69,.48, .45,.71,.53, 91,.24],'Water fills the pores. Soft banks spread and the track slowly slumps.'],
 ['Asphalt',    [2510,2300,2390,2e5,8e4, 0,1,   0, 8,0,  7,.23],'A rigid reference with stone aggregate and a thin surface texture.']
];
const groundSize=192;
function groundCore(bytes){
 const w=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports,heap=w.memory.buffer;
 const values=(p,n)=>new Float32Array(heap,p,n);
 const params=values(w.parameters(),32),stats=values(w.stats(),48),field=values(w.display(),192*192*8),cam=values(w.uniforms(),64);
 const atlas=values(w.texture(),768*768*4);
 const at=(x,z)=>8*(Math.max(0,Math.min(191,Math.floor(x)))+192*Math.max(0,Math.min(191,Math.floor(z))));
 function reset(id,seed,water,packing){
   params.set(grounds[id][1]);w.reset(id,seed,water*.01,packing*.01)
 }
 return {w,heap,params,stats,field,cam,atlas,reset,at}
}
// Commands contain measured footprint dimensions in cells and load in kPa.
// Terrain can therefore be regenerated with the same path on any recipe.
function groundSample(kind){
 const a=[];
 function tyre(shift,width,phase){
  for(let i=0;i<=80;i++){
   let d=i*2.65-10;
   a.push([1,shift+.00185*(d-87)**2,d,.0037*(d-87),width,d+phase,1])
  }
 }
 if(kind===1||kind===3)tyre(kind===1?68:92,kind===1?46:54,14);
 if(kind===1||kind===2){
  const x=kind===1?137:95;
  for(let i=0;i<3;i++)a.push([2,x+[-9,10,-12][i],[159,96,33][i],[.11,-.18,.16][i],28,0,.67])
 }
 if(kind===4)for(let i=0;i<9;i++)a.push([4,96,96,0,44,0,1]);
 return a
}
function groundApply(core,path,pressure,override=0){
 for(const [t,x,z,a,w,d,k] of path)core.w.stamp(t,x,z,Math.sin(a),Math.cos(a),w,d,k*(override||pressure))
}


const groundColors=[[.842,.659,.433,.9],[.938,.976,.998,.86],[.826,.9,.966,.79],[.49,.475,.46,.82],[.39,.266,.161,.84],[.744,.371,.218,.79],[.368,.249,.153,.59],[.215,.224,.239,.83]];
function groundCam(){
 return {yaw:-.56,tilt:.752,zoom:1,dx:0,dy:0,az:-2.03,elev:.48,gain:1,mode:0,exposure:1.04}
}
function groundCamera(core,c,width,height,mat,pressure){
 const h=Math.sin(c.tilt),f=Math.cos(c.tilt),s=Math.sin(c.yaw),v=Math.cos(c.yaw);
 const eye=[s*f,h,v*f],L=[Math.sin(c.az)*Math.cos(c.elev),Math.sin(c.elev),Math.cos(c.az)*Math.cos(c.elev)];
 const sum=L.map((a,i)=>a+eye[i]),half=sum.map(a=>a/(Math.hypot(...sum)||1));
 const span=192*(Math.abs(v)+Math.abs(s));
 const scale=c.zoom*Math.min(width/(span*1.155),height/(span*h+36*f+25));
 const flat=mat===6?.75:mat===7?.12:.46;
 const hard=[.39,.69,.57,.18,.46,.65,.68,.13][mat];
 core.cam.set([v,0,-s,scale,-s*h,f,-v*h,0,...eye,0,width,height,width*(.5+c.dx),height*(.5+c.dy),
  ...L,c.gain,...half,0,...groundColors[mat],mat,c.mode,c.exposure,0,hard,flat,core.params[0],pressure,core.params[1],core.params[2],0,0])
}
