// Exercise the actual skin, beam fields, hub pickups and authored HT15 plates.
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const car=require('node:zlib').gunzipSync(Buffer.from(html.match(/"car":\s*"([^"]+)"/)[1],'base64'));
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const setup=html.slice(html.indexOf('let driveCarBytes;'),html.indexOf('// Build each aggregate plane'));
const {Structure,rig,mesh}=new Function('asset','globalThis',setup+'driveCarBytes=restoreBody(asset);'+sim+'\nreturn {Structure,rig:VIREK_RIG,mesh:createBodyMesh(true)};')(car,{});

const norm=(array,node)=>Math.hypot(...array.subarray(3*node,3*node+3));
function hit(x,y,z,n,e,kind='bank',c=new Structure()){
 c.hit(x,y,z,n,e,kind);assert(c.flush());assert(!c.flush());
 assert(c.delta.every(Number.isFinite));assert(c.hubs.every(Number.isFinite));
 return c
}
const scratch=hit(.8,.73,1,[-1,0,0],1200,'post');
assert.equal(scratch.beams,undefined);assert(scratch.maxFrame<.05);
const nose=hit(0,.43,2.27,[0,0,-1],380000,'block');
const L=hit(-.8,.44,1.88,[.8,0,-.6],400000,'tree');
const R=hit(.8,.44,1.88,[-.8,0,-.6],400000,'tree');
const side=hit(.89,.51,0,[-1,0,0],410000,'tree');
const roof=hit(.66,1.46,-.87,[0,-1,0],540000);
const floor=hit(.75,.19,-1.87,[0,1,0],460000);
const vec=(c,i)=>Array.from(c.delta.subarray(3*i,3*i+3),x=>+x.toFixed(3));
for(const [k,c] of Object.entries({scratch,nose,L,R,side,roof,floor})){
 console.log(k,'frame',c.maxFrame.toFixed(3),'cabin',c.maxCabin.toFixed(3),'rails',vec(c,6),vec(c,98),vec(c,20),'torn',c.seams||0);
}
assert(nose.maxFrame>.65);assert(nose.delta[6*3+2]<-.55);
assert(Math.abs(nose.delta[6*3+2]-nose.delta[98*3+2])<.01);
assert(L.delta[98*3]>.25&&R.delta[6*3]<-.25);
assert(Math.abs(L.delta[98*3]+R.delta[6*3])<.012);
assert(norm(L.delta,20)<.08);
assert(roof.maxCabin>.4);assert(side.maxCabin>.2);
assert(side.seams>0);const oldWelds=side.openWelds.slice();
hit(.92,.42,-1.94,[-.8,0,.6],278000,'tree',side);
assert(oldWelds.every((v,i)=>side.openWelds[i]>=v));
assert(floor.delta[20*3+1]>.27);
const copy=R.delta.slice();
mesh.update({structure:R});assert.deepEqual(copy,R.delta);
let count=0,max=0;
for(let i=0;i<mesh.source.length;i++){
 const j=10*i;
 if(mesh.data[mesh.source[i]*16+3]!==70||mesh.base[j+1]>.25||mesh.base[j+2]<1.05)continue;
 const d=Math.hypot(...[0,1,2].map(k=>mesh.vertices[j+k]-mesh.base[j+k]));
 assert(Number.isFinite(d));if(d>.09)count++;max=Math.max(max,d)
}
assert(count>250);assert(max>.29);
console.log('HT15 front underbody vertices moving over 90 mm',count,'max m',max.toFixed(3));
const clamped=new Structure();
for(let i=0;i<72;i++){
 const q=i%4,w=Math.sign(2-q)||1;
 hit(w*.77,.45,1.89,[-w*.8,0,-.6],420000,'tree',clamped);
 assert(clamped.maxFrame<2.7)
}
assert(!mesh.update({structure:R}));assert(mesh.update({structure:new Structure()}));
assert.deepEqual(mesh.base,mesh.vertices);
console.log('PASS. Direction, mirrored rail loads, small dent, rollover, permanent weld failure, floor loading, repeated strikes, actual underbody and pristine mesh restoration.');
