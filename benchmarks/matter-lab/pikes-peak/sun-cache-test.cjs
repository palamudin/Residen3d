const assert=require('node:assert/strict');
const {sunWindow,shadowOverlap}=new Function(require('node:fs').readFileSync(__dirname+'/source/sun-cache.js','utf8')+';return {sunWindow,shadowOverlap}')();
const plan=sunWindow(),N=32,atlas=new Int32Array(N*N*2);
let checks=0,full=0,partial=0;
function step(x,y,light=0,size=8192,cache=true,mode){
 const lens=new Float32Array(16);
 lens[12]=-1-2*x/N;lens[13]=1+2*y/N;lens[6]=1/400;
 const p=plan(lens,light,size,cache);
 if(mode!==undefined)assert.equal(p.mode,mode);
 if(p.mode===1||p.mode===3){full++;assert.equal(p.area,1)}
 if(p.mode===2){partial++;assert(p.area>0&&p.area<=1)}
 if(!p.mode)assert.equal(p.tiles.length,0);
 const touched=new Uint8Array(N*N);
 const k=size/N;
 for(const t of p.tiles){
  const X=(-t.cast[12]-1)*N/2,Y=(t.cast[13]-1)*N/2;
  assert(t.x>=0&&t.y>=0&&t.x+t.w<=size&&t.y+t.h<=size);
  for(let j=t.y/k;j<(t.y+t.h)/k;j++)for(let i=t.x/k;i<(t.x+t.w)/k;i++){
   const cell=j*N+i;
   assert.equal(touched[cell]++,0);
   atlas[2*cell]=X+i;atlas[2*cell+1]=Y+j
  }
 }
 assert.equal(touched.reduce((a,b)=>a+b,0),p.area*N*N);
 const L=(-lens[12]-1)*N/2,T=(lens[13]-1)*N/2;
 assert(Math.abs(x-L-p.fadeX*N/2)<.0001&&Math.abs(y-T+p.fadeY*N/2)<.0001);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const cell=((j+p.v*N)%N)*N+(i+p.u*N)%N;
  assert.equal(atlas[2*cell],L+i);assert.equal(atlas[2*cell+1],T+j)
 }
 checks++;
}
step(-3,-7,0,8192,true,1);
step(-2.25,-7.75,0,8192,true,0);
step(-2.20,-7.80,0,8192,true,2);
for(let i=-127;i<=127;i++)step(i,Math.round(43*Math.sin(i*.29)));
for(let i=127;i>=-127;i--)step(i,29-i,0,8192,i%7!==0);
step(-127,156,0,8192,true,0);
step(-127,156,2,8192,true,1);
step(-127,156,2,2048,true,1);
step(-158,187,2,2048,true,2);
step(-126,187,2,2048,true,1);
step(-126,188,2,2048,false,3);
step(-126,188,2,2048,true,0);
const identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const overlaps=(x,y,z)=>shadowOverlap([x,y,z,.25,.25,.25],identity,-1,1,1,-1);
assert(overlaps(1.25,-1.25,-.25));assert(overlaps(0,0,1.25));
assert(!overlaps(1.251,0,0));assert(!overlaps(0,0,-.251));assert(!overlaps(0,-1.251,0));
console.log('Verified',checks,'atlas windows,',partial,'partial and',full,'full updates');
