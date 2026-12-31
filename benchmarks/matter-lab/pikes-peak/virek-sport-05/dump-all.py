import pathlib,re,sys
for name,pth in [('before','../sport4/Pikes-Peak-Sport-04.html'),('after','PP-geometry.html')]:
 p=pathlib.Path(pth).read_text()
 def seg(a,b):return p[p.index(a):p.index(b,p.index(a))]
 js='const fs=require("fs"),zlib=require("zlib");\n'+seg('const Vadd=','const END=')+seg('const skins=','function turnPiece')+seg('function turnPiece','function looseWheelPose')+seg('function looseWheelPose','function pieceStep')+seg('function buildCar','// The bindings, rest geometry')+seg('function buildHT15Gear','// Surface Shift. One body')
 packet='../sport4/sport-car.bin.gz' if name=='before' else 'sport-car.bin.gz'
 js+='\nconst driveCarBytes=new Uint8Array(zlib.gunzipSync(fs.readFileSync('+repr(packet)+')));\n'
 js+='\nconst name='+repr(name)+'; const B=createBodyMesh(true);\n'
 js+='''
 for(const [key,data] of Object.entries({base:B.base,indices:B.indices,detail:B.detail,source:B.source,rows:B.data,...Object.fromEntries(B.aero.map((x,i)=>['kit'+i,new Uint32Array(x)]))}))fs.writeFileSync(name+"-"+key+".bin",Buffer.from(data.buffer,data.byteOffset,data.byteLength));
 console.log(name,B.base.length/10,B.indices.length/3,B.detail.length/3,B.aero.map(x=>x.length/3));
 '''
 pathlib.Path(name+'-all.cjs').write_text(js)
