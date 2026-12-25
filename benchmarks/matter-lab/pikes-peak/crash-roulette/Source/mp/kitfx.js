// Partition the authored enamel into long irregular scraps once. The
// geometric stream contains indices into the live posed GPU mesh, so folded
// fenders and buckled doors emit their actual deformed pieces.
function vinylAtlas(base,indices){
 const groups=new Map();
 let size=0;
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*10;
  if(base[a+9]!==11)continue;
  const b=indices[i+1]*10,c=indices[i+2]*10;
  const avg=k=>(base[a+k]+base[b+k]+base[c+k])/3;
  const x=avg(0),y=avg(1),z=avg(2),nx=avg(3),ny=avg(4),nz=avg(5);
  if(y<.18||x*nx+y*ny+z*nz<.27)continue;
  const key=Math.floor(5.8*(x+.058*Math.sin(z*9+y*7)))+48*Math.floor(5.7*(y+.047*Math.sin(z*12+x*7)))+2048*Math.floor(2.5*(z+.075*Math.cos(x*13+y)));
  let g=groups.get(key);
  if(!g){g={ids:[],n:[0,0,0],c:[0,0,0]};groups.set(key,g)}
  for(let k=0;k<3;k++){g.n[k]+=avg(3+k);g.c[k]+=avg(k);g.ids.push(indices[i+k])}
  size+=3
 }
 const v=new Float32Array(size*10),emit=new Float32Array(groups.size*10);
 let j=0,h=0;
 for(const [key,g] of groups){
  const [x,y,z]=g.c.map(x=>x*3/g.ids.length);
  const n=g.n.map(x=>x/(Math.hypot(...g.n)||1));
  let nearest=Infinity,pivot=0;
  for(const id of g.ids){
   const i=id*10,d=(base[i]-x)**2+(base[i+1]-y)**2+(base[i+2]-z)**2;
   if(d<nearest){nearest=d;pivot=id}
  }
  const r=(Math.imul(key,1597334677)>>>0)/4294967296;
  const t=.11*(2.58-z+.123*y+.022*Math.sin(11*x+3*z)+.014*Math.sin(31*y));
  for(const id of g.ids){
   for(let l=0;l<3;l++){v[j+l]=base[id*10+l];v[j+3+l]=n[l]}
   v[j+6]=id;v[j+7]=pivot;v[j+8]=r;v[j+9]=t;j+=10
  }
  emit.set(v.subarray(j-10,j),h);h+=10
 }
 return [v,emit]
}
