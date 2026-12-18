// One directed demonstration watershed. All distances and elevations are
// absolute metres. The 62.5 m routing grid plans topology; it is not the
// rendered mesh. Stream banks, carriageways and pads are analytic surfaces.
export const BASIN=Object.freeze({x0:-3750,z0:-2812.5,step:62.5,cols:104,rows:142})
const lo=(x,a,b)=>Math.max(a,Math.min(b,x))
const blend=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,x)=>{const t=lo((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const D=[[-1,0],[0,-1],[1,0],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]
const hash=(a,b)=>{let x=Math.imul(a^b,0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return ((x^(x>>>16))>>>0)/4294967296}
const project=(x,z,a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz
  const t=l?lo(((x-a.x)*dx+(z-a.z)*dz)/l,0,1):0
  return {t,d:Math.hypot(x-a.x-t*dx,z-a.z-t*dz)}
}
function heap(priority){
  const rows=[]
  const before=(a,b)=>priority[a]<priority[b]||priority[a]===priority[b]&&a<b
  return {get size(){return rows.length},push(id){
    let i=rows.length;rows.push(id)
    while(i){const p=(i-1)>>1;if(!before(id,rows[p]))break;rows[i]=rows[p];i=p}rows[i]=id
  },pop(){
    const first=rows[0],last=rows.pop();if(!rows.length)return first
    let i=0
    while(i*2+1<rows.length){
      let c=i*2+1;if(c+1<rows.length&&before(rows[c+1],rows[c]))c++
      if(!before(rows[c],last))break;rows[i]=rows[c];i=c
    }rows[i]=last;return first
  }}
}
function indexOfSegments(segments,radius){
  const span=128,bins=new Map(),tag=(i,j)=>i+':'+j
  for(const s of segments){
    const r=radius(s)
    for(let j=Math.floor((Math.min(s.a.z,s.b.z)-r)/span);j<=Math.floor((Math.max(s.a.z,s.b.z)+r)/span);j++)
      for(let i=Math.floor((Math.min(s.a.x,s.b.x)-r)/span);i<=Math.floor((Math.max(s.a.x,s.b.x)+r)/span);i++){
        const key=tag(i,j);if(!bins.has(key))bins.set(key,[])
        bins.get(key).push(s)
      }
  }
  return (x,z)=>bins.get(tag(Math.floor(x/span),Math.floor(z/span)))??[]
}
export function buildWatershed({base,shoreZ,seed}){
  const {x0,z0,step,cols,rows}=BASIN,N=cols*rows
  const node=i=>({x:x0+(i%cols)*step,z:z0+Math.floor(i/cols)*step})
  const raw=new Float32Array(N),spill=new Float32Array(N),down=new Int32Array(N).fill(-1),flow=new Uint32Array(N).fill(1)
  const visited=new Uint8Array(N),order=[]
  const queue=heap(spill)
  function seedNode(i){visited[i]=1;spill[i]=raw[i];queue.push(i)}
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const k=j*cols+i,{x,z}=node(k)
    raw[k]=base(x,z)
    if(i===0||j===0||i===cols-1||j===rows-1||z<shoreZ(x)+12&&raw[k]<1)seedNode(k)
  }
  // Priority flood: receivers are already opened before their donors.
  // Filling is only a drainage computation, not a rendered elevation edit.
  while(queue.size){
    const n=queue.pop(),i=n%cols,j=Math.floor(n/cols)
    order.push(n)
    for(const [u,v] of D){
      const x=i+u,z=j+v,m=z*cols+x
      if(x<0||x>=cols||z<0||z>=rows||visited[m])continue
      visited[m]=1;down[m]=n;spill[m]=Math.max(raw[m],spill[n]);queue.push(m)
    }
  }
  for(let i=order.length-1;i>=0;i--){
    const n=order[i],d=down[n];if(d>=0)flow[d]+=flow[n]
  }
  const linked=new Uint8Array(N),lakeSites=[]
  for(let n=0;n<N;n++){
    if(linked[n]||raw[n]<7||spill[n]-raw[n]<.65)continue
    const level=spill[n],open=[n];let volume=0,maxDepth=0
    linked[n]=1
    for(let head=0;head<open.length;head++){
      const k=open[head],i=k%cols,j=Math.floor(k/cols),depth=level-raw[k]
      volume+=Math.max(0,depth)*step*step;maxDepth=Math.max(maxDepth,depth)
      for(const [u,v] of D){
        const a=i+u,b=j+v,m=b*cols+a
        if(a<3||b<3||a>=cols-3||b>=rows-3||linked[m]||raw[m]<5||
          Math.abs(spill[m]-level)>.055||level-raw[m]<.3)continue
        linked[m]=1;open.push(m)
      }
    }
    if(open.length>=4)lakeSites.push({nodes:open,level,volume,maxDepth})
  }
  const lake=lakeSites.sort((a,b)=>b.volume-a.volume)[0]??null
  const lakeMark=new Uint8Array(N)
  if(lake){
    let x=0,z=0
    for(const k of lake.nodes){lakeMark[k]=1;const n=node(k);x+=n.x;z+=n.z}
    lake.centre=[x/lake.nodes.length,z/lake.nodes.length]
  }
  const bed=Float32Array.from(raw,h=>h-.48),channels=[]
  for(let i=order.length-1;i>=0;i--){
    const n=order[i],d=down[n];if(d<0||flow[n]<39)continue
    bed[d]=Math.min(bed[d],bed[n]-.14)
  }
  function boundaryFade(x,z){
    return Math.min(smooth(x0+90,x0+400,x),1-smooth(x0+(cols-1)*step-400,x0+(cols-1)*step-90,x),
      smooth(z0+40,z0+170,z),1-smooth(z0+(rows-1)*step-330,z0+(rows-1)*step-70,z))
  }
  for(let n=0;n<N;n++){
    const d=down[n],q=flow[n]
    if(d<0||q<39||raw[n]<-.2)continue
    const a={...node(n),h:bed[n]},b={...node(d),h:bed[d]}
    if(!boundaryFade(a.x,a.z)||!boundaryFade(b.x,b.z))continue
    const width=lo(7.4+Math.sqrt(q)*.63,10,28)
    channels.push({id:n,to:d,a,b,width,stage:.25+Math.sqrt(q)*.007})
  }
  const channelAt=indexOfSegments(channels,s=>s.width*2.65)
  function drainage(x,z,source){
    let h=source,silt=0,water=null,feature=null
    const fence=boundaryFade(x,z)
    if(!fence)return {h,silt,water,feature}
    for(const s of channelAt(x,z)){
      const {d,t}=project(x,z,s.a,s.b)
      if(d>=s.width*2.65)continue
      const g=blend(s.a.h,s.b.h,t),u=d/s.width
      const bottom=g+(s.stage+.17)*u*u+4.2*Math.max(0,u-.80)
      const grace=(1-smooth(.82,2.65,u))*fence
      h=Math.min(h,blend(source,Math.min(source,bottom),grace))
      silt=Math.max(silt,grace*(1-smooth(.54,1.37,u)))
      const stage=g+s.stage
      if(u<.95&&h<stage&&fence>.32&&(water===null||stage>water)){water=stage;feature=s.id}
    }
    if(lake){
      const ix=Math.round((x-x0)/step),iz=Math.round((z-z0)/step)
      let inside=false
      for(let j=iz-1;j<=iz+1&&!inside;j++)for(let i=ix-1;i<=ix+1;i++)
        if(i>=0&&j>=0&&i<cols&&j<rows&&lakeMark[j*cols+i]&&Math.hypot((x-x0)/step-i,(z-z0)/step-j)<1.22){inside=true;break}
      if(inside&&h<lake.level){water=lake.level;feature='lake';silt=Math.max(silt,.22)}
    }
    return {h,silt,water,feature}
  }
  // Route follows the dry shoulder of a traversable valley; it does not
  // cut a straight line through ridges. Apply a symmetric grade limiter,
  // then tiny reserved pads only where the existing site supports them.
  const gradeLimit=.058,road=[]
  const centre=z=>-1300+1250*Math.sin((z+620)/3100)+260*Math.sin(z/990)
  for(let i=0;i<68;i++){
    const z=-1250+i*82,baseX=centre(z)+330+15*Math.sin(z*.0018+seed)
    let best=null
    for(let k=-7;k<=7;k++){
      const x=baseX+k*24,y=base(x,z),prev=road.at(-1)
      if(prev&&Math.abs(x-prev.x)>96)continue
      const land=drainage(x,z,y),bank=drainage(x-10,z,base(x-10,z)),bank2=drainage(x+10,z,base(x+10,z))
      if([land,bank,bank2].some(v=>v.water!==null)||y<3)continue
      const score=Math.abs(x-baseX)*.019+(prev?Math.abs(y-prev.h)*2+Math.abs(x-prev.x)*.043:0)+
        Math.abs(bank.h-bank2.h)*2+hash(i*31+k,seed)*.3
      if(!best||score<best.score)best={x,z,h:land.h,score}
    }
    if(best)road.push(best)
    else if(road.length)break
  }
  for(let pass=0;pass<3;pass++){
    for(let i=1;i<road.length;i++){
      const p=road[i-1],q=road[i],s=gradeLimit*Math.hypot(p.x-q.x,p.z-q.z)
      q.h=lo(q.h,p.h-s,p.h+s)
    }
    for(let i=road.length-2;i>=0;i--){
      const p=road[i+1],q=road[i],s=gradeLimit*Math.hypot(p.x-q.x,p.z-q.z)
      q.h=lo(q.h,p.h-s,p.h+s)
    }
  }
  const roads=road.slice(1).map((b,i)=>({a:road[i],b,id:i})),roadsAt=indexOfSegments(roads,()=>46)
  const bridges=[]
  for(const s of roads){
    const length=Math.hypot(s.a.x-s.b.x,s.a.z-s.b.z),count=Math.ceil(length/2.5)
    const wet=[]
    for(let i=0;i<=count;i++){
      const t=i/count,x=blend(s.a.x,s.b.x,t),z=blend(s.a.z,s.b.z,t),sample=drainage(x,z,base(x,z))
      if(sample.water!==null)wet.push({x,z,stage:sample.water})
    }
    if(wet.length)bridges.push({roadId:s.id,first:wet[0],last:wet.at(-1)})
  }
  const pads=[]
  for(let i=5;i<road.length-3;i++){
    if(pads.length>=5)break
    const at=road[i];if(!at)continue
    for(const sign of [1,-1]){
      const x=at.x+47*sign,z=at.z,rad=23,y=base(x,z)
      if(pads.some(p=>Math.hypot(p.x-x,p.z-z)<280)||Math.abs(y-at.h)>4||drainage(x,z,y).feature!==null)continue
      const samples=D.map(([a,b])=>drainage(x+rad*a,z+rad*b,base(x+rad*a,z+rad*b)))
      if(samples.some(v=>v.water!==null||Math.abs(v.h-y)>5))continue
      pads.push({x,z,h:at.h,rad,id:'parcel-'+(pads.length+1)})
      break
    }
  }
  const padsAt=indexOfSegments(pads.map(p=>({a:p,b:p})),({a})=>a.rad+18)
  function sample(x,z){
    const start=base(x,z),g=drainage(x,z,start)
    let roadWeight=0,padWeight=0,roadId=null,padId=null
    if(g.water===null){
      let closer=Infinity,segment=null,along=0
      for(const s of roadsAt(x,z)){
        const {t,d}=project(x,z,s.a,s.b)
        if(d>=closer||d>46)continue
        closer=d;segment=s;along=t
      }
      if(segment){
        roadId=segment.id;roadWeight=1-smooth(4.4,7.2,closer)
        const shelf=blend(segment.a.h,segment.b.h,along),w=1-smooth(5.3,43,closer)
        g.h=blend(g.h,shelf,w)
      }
      for(const {a:p} of padsAt(x,z)){
        const d=Math.hypot(p.x-x,p.z-z)
        if(d>p.rad+18)continue
        padWeight=1-smooth(p.rad*.83,p.rad,d);padId=p.id
        g.h=blend(g.h,p.h,(1-smooth(p.rad,p.rad+18,d))*(1-roadWeight))
      }
    }
    return {height:g.h,water:g.water,waterDepth:g.water===null?0:Math.max(0,g.water-g.h),
      drainage:g.feature,sediment:g.silt,road:roadWeight,parcel:padWeight,roadId,padId}
  }
  return {sample,channels,roads,pads,lake,bridges,report:{nodes:N,outlets:down.reduce((n,x)=>n+Number(x<0),0),gradeLimit,
    channelCount:channels.length,roadMetres:roads.reduce((metres,{a,b})=>metres+Math.hypot(a.x-b.x,a.z-b.z),0),
    parcels:pads.length,bridgeReservations:bridges,lake:lake&&{area:lake.nodes.length*step**2,level:lake.level,volume:lake.volume,maxDepth:lake.maxDepth,centre:lake.centre}}}
}
