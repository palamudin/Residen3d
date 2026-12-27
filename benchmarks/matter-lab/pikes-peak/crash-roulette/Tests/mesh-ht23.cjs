const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
function load(p) {
 const h=fs.readFileSync(p,'utf8'),s=h.split('<script>')[1],packed=JSON.parse(s.split('const packed=')[1].split(';\n')[0]);
 const need=(a,b)=>{const i=s.indexOf(a);assert(i>=0,a);return s.slice(i,s.indexOf(b,i))};
 const helper=`const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
 const Vadd=(a,b)=>a.map((v,i)=>v+b[i]),Vmul=(a,s)=>a.map(v=>v*s),Vnorm=a=>Vmul(a,1/(Math.hypot(...a)||1)),cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];`;
 const build=new Function('src',helper+need('let driveCarBytes;','// Build each aggregate plane')+'\n'+need(s.includes('function virekFit22')?'// HT22: apply':'function buildCar(tri)','// Detail fittings')+'\ndriveCarBytes=restoreBody(src);return buildCar')(zlib.gunzipSync(Buffer.from(packed.car,'base64')));
 const parts=new Map();
 build((a,b,c,col,m,w,id)=>{if(!parts.has(id))parts.set(id,[]);parts.get(id).push([a,b,c])});
 return parts;
}
const [a,b]=process.argv.slice(2).map(load);
const reshape=xs=>xs.flat();
const no=(a,b,c)=>{const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];};
const mn=(v,i)=>Math.min(...v.map(q=>q[i])),mx=(v,i)=>Math.max(...v.map(q=>q[i]));
const stats={};
for(const id of [2,3,329,330,83,89,91,94,97,393]){
 const x=a.get(id),y=b.get(id);assert.equal(x.length,y.length);
 let changed=0,flipped=0,nonfinite=0;
 for(let j=0;j<x.length;j++){
  const A=x[j],B=y[j];changed+=+A.some((p,i)=>p.slice(0,3).some((v,k)=>v!==B[i][k]));
  const n=no(...A),m=no(...B);
  if(Math.hypot(...n)>1e-8 && n.reduce((t,v,i)=>t+v*m[i],0)<0){flipped++;console.log(id,j,A.map(v=>v.slice(0,3)),n,m)}
  nonfinite+=+B.some(v=>v.slice(0,6).some(w=>!Number.isFinite(w)));
 }
 stats[id]={faces:x.length,changed,flipped,nonfinite,left:[mn(reshape(x),0),mn(reshape(y),0)],right:[mx(reshape(x),0),mx(reshape(y),0)]};
 assert.equal(nonfinite,0,{id});assert.equal(flipped,0,"triangle winding "+id);
}
const X=reshape(a.get(97)),Y=reshape(b.get(97));const frA=reshape(a.get(393)),frB=reshape(b.get(393));
const matches=[];
const idx=new Map(frA.map((q,i)=>[q.slice(0,3).join(','),i]));
for(let i=0;i<X.length;i++){const j=idx.get(X[i].slice(0,3).join(','));if(j!==undefined)matches.push(Math.hypot(...Y[i].slice(0,3).map((v,k)=>v-frB[j][k])));}
console.log({stats,matchedSeamSamples:matches.length,seamDistance:Math.max(...matches)});
assert(matches.length>5);assert.equal(Math.max(...matches),0);
assert(stats[97].left[1]-stats[97].left[0]<-.035 && stats[97].right[1]-stats[97].right[0]>.035);
