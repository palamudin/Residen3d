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
const [o,p]=process.argv.slice(2,4).map(load),pack={};
for(const i of [329,330]){
 const pick=f=>f.map(t=>t.map(v=>v.slice(0,6)));
 pack[i]=[pick(o.get(i)),pick(p.get(i))];
}
fs.writeFileSync(process.argv[4],JSON.stringify(pack));
