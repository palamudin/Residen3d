import pathlib,re,json,base64,sys
p=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else "Pikes-Peak-Sport-03.html").read_text()
def seg(a,b):return p[p.index(a):p.index(b,p.index(a))]
js='const fs=require("fs"),zlib=require("zlib");\n'+seg('const Vadd=','const END=')+seg('const skins=','function turnPiece')+seg('function turnPiece','function looseWheelPose')+seg('function looseWheelPose','function pieceStep')+seg('function buildCar','// The bindings, rest geometry')+seg('function buildHT15Gear','// Surface Shift. One body')
js+='\nconst driveCarBytes=new Uint8Array(zlib.gunzipSync(fs.readFileSync("sport-car.bin.gz")));\n'
js+=r'''
const assert=require('assert');
function stats(B,changed){
 let rows=0,bad=0,max=0, moved=0,by={};
 for(let i=1;i<B.samples;i++){
  const o=i*16,part=B.data[o+3];let sum=0;
  for(let j=8;j<16;j++){const n=B.data[o+j];if(n){assert((n&4095)<VIREK_RIG.id.length);sum+=n>>>12}}
  if(sum!==4095){bad++;}
  rows++;
  by[part]=(by[part]||0)+1;
 }
 if(changed)for(let i=0;i<B.vertices.length;i+=10){
  const d=Math.hypot(B.vertices[i]-B.base[i],B.vertices[i+1]-B.base[i+1],B.vertices[i+2]-B.base[i+2]);if(d>.0001)moved++;max=Math.max(max,d)
 }
 assert(B.vertices.every(Number.isFinite));return {rows,bad,vertices:B.vertices.length/10,triangles:B.indices.length/3,moved,max,by};
}
let imported=0;buildCar((a,b,c,col,m,w)=>{for(const v of [a,b,c])if(w)assert(!v.skin);else assert(Math.abs(v.skin.filter((x,i)=>i%2).reduce((a,b)=>a+b,0)-1)<1e-9);imported++});assert(imported>373289);let report={imported};
for(const running of [false,true]){
 const B=createBodyMesh(running),rest=stats(B,false);if(!running){fs.writeFileSync("preview-rest.bin",Buffer.from(B.base.buffer));fs.writeFileSync("preview-indices.bin",Buffer.from(B.indices.buffer))}
 // Procedural suspension may have weights below one because travel is supplied separately;
 // every imported Sport vertex itself has exact normalized packed weights.
 console.log('rest',running,JSON.stringify(rest));
 let results=[];
 for(const [label,p,n] of [['nose',[0,.55,2.19],[0,0,-1]],['rear',[0,.55,-2.25],[0,0,1]],['left',[-.91,.65,.32],[1,0,0]],['right',[.91,.65,.32],[-1,0,0]],['roof',[0,1.43,-.1],[0,-1,0]]]){
  const C=new Structure();C.hit(...p,n,40000,'barrier');C.flush();
  const car={structure:C,partMask:0};B.update(car,null);
  if(!running&&label==="nose")fs.writeFileSync("preview-hit.bin",Buffer.from(B.vertices.buffer));const s=stats(B,true);assert(s.moved>0,label);results.push({label,moved:s.moved,max:s.max,work:C.work});
 }
 let C=new Structure();C.stone(.5,.5,.9);B.update({structure:C,partMask:0},null);
 let wind=0;for(let i=0;i<B.source.length;i++)if(B.data[B.source[i]*16+3]===97&&B.vertices[i*10+6]>1)wind++;
 assert(wind>0);
 const tear=skinList(B.data,B.source);const islands=Array(10).fill(0);for(const t of tear)islands[t>>>24]++;
 assert(islands.every(n=>n>0));
 let detach=[];
 for(let i=0;i<10;i++){
  const C=new Structure();C.version=1;
  const shape=releasedShape({structure:C},i);assert(shape.points.length>=18&&shape.h.every(v=>v>0));
  const f=[];f[i]={pivot:shape.pivot,p:[shape.pivot[0]+.4,shape.pivot[1],shape.pivot[2]],axes:[[1,0,0],[0,1,0],[0,0,1]],sleep:true};
  const car={structure:C,partMask:1<<i,fragments:f};
  B.update(car,{p:[0,0,0],x:[1,0,0],y:[0,1,0],f:[0,0,1]});
  let n=0,max=0,out=0;
  for(let j=0;j<B.source.length;j++){
   const k=tearIds[B.data[B.source[j]*16+3]],o=j*10;
   if(k===i+1){n++;max=Math.max(max,Math.abs(B.vertices[o]-B.base[o]-.4),Math.abs(B.vertices[o+1]-B.base[o+1]),Math.abs(B.vertices[o+2]-B.base[o+2]))}
   else out=Math.max(out,Math.abs(B.vertices[o]-B.base[o]),Math.abs(B.vertices[o+1]-B.base[o+1]),Math.abs(B.vertices[o+2]-B.base[o+2]));
  }
  assert(n&&max<.00001&&out<.00001,JSON.stringify({i,n,max,out}));detach.push({island:i,n,max,out});
 }
 report[running?'gpuMesh':'liteMesh']={rest:{...rest,by:undefined},results,wind,detachableVertices:islands,detach};
}
console.log(JSON.stringify(report,null,2));fs.writeFileSync('tested.json',JSON.stringify(report,null,2))
'''
# turnPiece range includes game function unrelated identifiers but only declarations, no execution.
pathlib.Path('test.cjs').write_text(js)
