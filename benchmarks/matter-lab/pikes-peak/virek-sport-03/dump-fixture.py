import pathlib,re,sys
for name,pth in [('before','../sport2/Pikes-Peak-Sport-02.html'),('after','Pikes-Peak-Sport-03.html')]:
 p=pathlib.Path(pth).read_text()
 def seg(a,b):return p[p.index(a):p.index(b,p.index(a))]
 js='const fs=require("fs"),zlib=require("zlib");\n'+seg('const Vadd=','const END=')+seg('const skins=','function turnPiece')+seg('function turnPiece','function looseWheelPose')+seg('function looseWheelPose','function pieceStep')+seg('function buildCar','// The bindings, rest geometry')+seg('function buildHT15Gear','// Surface Shift. One body')
 js+='\nconst driveCarBytes=new Uint8Array(zlib.gunzipSync(fs.readFileSync("sport-car.bin.gz")));\n'
 js+='\nconst name='+repr(name)+'; const B=createBodyMesh(false);fs.writeFileSync(name+"-base.f32",Buffer.from(B.base.buffer));fs.writeFileSync(name+"-indices.u32",Buffer.from(B.indices.buffer));\n'
 js+='''
 for(let i=0;i<7;i++){
   const u=new Uint32Array(B.aero[i]);fs.writeFileSync(name+"-kit"+i+".u32",Buffer.from(u.buffer));
   console.log(name,i,u.length/3)
 }
 console.log(name,B.indices.length/3,B.samples)
 '''
 pathlib.Path(name+'-fixture.cjs').write_text(js)
