// Exercise the released geometry generators, including the independently packed worker.
// Run only on trusted builds. No rendering backend or network is required.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{gunzipSync}=require('node:zlib');
const html=fs.readFileSync(process.argv[2]||__dirname+'/../Pikes-Peak-Residen3d.html','utf8');
const value=name=>JSON.parse(html.split('const '+name+'=')[1].split('\n')[0].replace(/;$/,''));
const worker=gunzipSync(Buffer.from(value('packed').terrainSource,'base64')).toString('utf8');
function cut(s,a,b){
 const start=s.indexOf(a),end=s.indexOf(b,start+1);
 assert(start>=0&&end>start,'geometry source boundaries '+a+' to '+b);
 return s.slice(start,end)
}
function build(src){
 const data=cut(src,'const ROUTE_NOTE =','function worldData(');
 const world=src.slice(src.indexOf('function worldData('));
 const helpers=cut(world,'let attachment=0','function storeMesh(');
 const ribbon=cut(world,'const lip=[-1,-1];','if(j===96)continue;');
 const marker=cut(world,'if(entry?.post){','if(entry?.arrow&&entry.post)');
 return new Function('terrainWorker',data+'\n'+helpers+
  '\nfunction strip(s){const proxyOnly=false,a=[],id=[],bits=[],bidx=[];\n'+ribbon+
  '\n}return {a,id,bits,bidx,rows}}\n'+
  'function post(sign){const bits=[],bidx=[],entry=roadsideAt(24,sign);'+
  'const right=[1,0,0],f=[0,0,-1],r={right,d:f,p:[0,0,0],bank:0};\n'+marker+
  '\nattachment=0;return {bits,bidx,entry}}\nreturn {strip,post,road,at}')(true)
}
function test(src,name){
 const {post,strip,road,at}=build(src);
 const close=(x,y,label)=>assert(Math.abs(x-y)<1e-7,name+' '+label+': '+x+' vs '+y);
 // Flat fixture isolates height from the real bank and longitudinal grade.
 for(const sign of [-1,1]){
  const {bits,bidx,entry}=post(sign);
  assert(entry.post&&!entry.rail&&!entry.arrow,name+' isolated roadside marker');
  const {x,radius,bottom,top,id}=entry.post;
  close(x,sign*5.15,'roadside position');close(top,.955,'post top');
  const y={3:[],5:[]};
  for(const i of bidx){
   const k=i*10,tag=bits[k+9];
   assert.equal(Math.floor(tag/64),id,'post damage attachment');
   assert(Math.abs(bits[k]-x)<=radius+1e-7,'post crossed road envelope');
   y[tag%64].push(bits[k+1]);
  }
  // Weld by position so a shared cap ring can still have a hard normal seam.
  const sides=new Map();
  for(let k=0;k<bidx.length;k+=3){
   const p=bidx.slice(k,k+3).map(i=>bits.slice(10*i,10*i+3).join(','));
   assert.equal(new Set(p).size,3,'collapsed marker face');
   for(let j=0;j<3;j++){
    const a=p[j],b=p[(j+1)%3],edge=a+'>'+b;
    assert(!sides.has(edge),'duplicate marker edge');
    sides.set(edge,b+'>'+a);
   }
  }
  for(const reverse of sides.values())assert(sides.has(reverse),'unsealed marker ring');
  close(Math.min(...y[3]),bottom,'shaft base');
  close(Math.max(...y[3]),.625,'shaft intrudes into reflector');
  close(Math.min(...y[5]),.625,'reflector base');
  close(Math.max(...y[5]),.955,'reflector top');
 }
 for(const start of [-24,19848]){
  const {a,id,bits,bidx,rows}=strip(start);
  const n=rows.length;
  assert.equal(a.length,97*n*10);assert.equal(id.length,96*(n-1)*6);
  assert.equal(bits.length,97*2*6*10,'apron column count');
  assert.equal(new Set(id).size,a.length/10,'disconnected road vertices');
  assert.equal(new Set(bidx).size,bits.length/10,'disconnected apron vertices');
  for(let j=0;j<=96;j++){
   const r=road(start+j);
   for(const sign of [-1,1]){
    const side=sign<0?0:1;
    const base=10*((2*j+side)*6);
    const offset=w=>at(r,sign*w)[1];
    const deck=w=>a[10*(n*j+rows.indexOf(sign*w))+1]-offset(w);
    const apron=i=>bits[base+10*i+1]-offset(bits[base+10*i+6]);
    for(const [i,width] of [5.6,5.95,6.65].entries())
     close(bits[base+i*10+6],width,'apron station width');
    // Check the shared rim in world space. The two skirts should
    // separate immediately on either side, without a coplanar strip.
    const rim=10*(n*j+rows.indexOf(sign*5.95));
    for(let q=0;q<3;q++)close(a[rim+q],bits[base+10+q],'apron join');
    const h0=apron(0),h1=apron(1),h2=apron(2);
    const h56=.8*deck(5.575)+.2*deck(5.7);
    assert(h56>h0+.04,name+' apron skirt exposed');
    for(const w of [5.7,5.825])assert(deck(w)>h0+(h1-h0)*(w-5.6)/.35,'overlapping road faces');
    assert(deck(6.6)<h1+(h2-h1)*.65/.7-.05,'unburied road skirt');
    for(const width of [4.85,5.45,5.575,5.7,5.825,5.95,6.6]){
     const x=sign*width,col=rows.indexOf(x);
     assert(col>=0,name+' missing road column '+x);
     const i=10*(n*j+col);
     close(a[i+6],x,'road offset');close(a[i+7],start+j,'station');
     const center=at(r,x);
     close(a[i],center[0],'east');close(a[i+2],center[2],'north');
    }
   }
  }
 }
 console.log(name+' passed on both sides of the start and upper road')
}
test(html,'Local generator');test(worker,'Terrain worker');
const wg=value('shader');
assert.match(cut(wg,'fn patchVertex(','@vertex fn fineRoad'),/i\s*\/\s*403u/);
const indices=new Function(cut(html,'const stride=403;','const fineIndex=')+'return patch')();
assert.equal(indices.length,96*12*402*6,'fine road triangle count');
for(let j=0,k=0;j<96*12;j++)for(let x=0;x<402;x++,k+=6){
 const p=j*403+x;
 assert(indices[k]===p&&indices[k+1]===p+1&&indices[k+2]===p+404&&
  indices[k+3]===p&&indices[k+4]===p+404&&indices[k+5]===p+403,'fine road row wrap');
}
console.log('PASS. Separate post and reflector heights, connected shoulders and 403-column fine mesh.');
