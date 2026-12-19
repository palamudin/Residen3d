// Independent procedural rock geometry. The supplied terrain example is a
// visual reference only. No imported heightmap, image or material pixels.
const BOX=Object.freeze({first:-10000,last:10000,step:100})
const sat=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t
const ease=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
function hash(x,z,seed){
  let h=Math.imul(x^9183,0x9e3779b1)^Math.imul(z^15157,0x85ebca6b)^seed
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b)
  return ((h^(h>>>16))>>>0)/4294967296
}
function value(x,z,seed){
  const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b,t=u*u*(3-2*u),q=v*v*(3-2*v)
  return mix(mix(hash(a,b,seed),hash(a+1,b,seed),t),mix(hash(a,b+1,seed),hash(a+1,b+1,seed),t),q)
}
const distance=(x,z,a,b)=>{const u=b.x-a.x,v=b.z-a.z,t=sat(((x-a.x)*u+(z-a.z)*v)/Math.max(.0001,u*u+v*v))
  return {t,d:Math.hypot(x-a.x-u*t,z-a.z-v*t),side:Math.sign(u*(z-a.z)-v*(x-a.x))}}
function boxIndex(segments,radius){
  const size=176,grid=new Map(),at=(a,b)=>a+','+b
  for(const s of segments){
    const {a,b}=s,r=radius(s)
    for(let j=Math.floor((Math.min(a.z,b.z)-r)/size);j<=Math.floor((Math.max(a.z,b.z)+r)/size);j++)
      for(let i=Math.floor((Math.min(a.x,b.x)-r)/size);i<=Math.floor((Math.max(a.x,b.x)+r)/size);i++){
        const k=at(i,j);if(!grid.has(k))grid.set(k,[])
        grid.get(k).push(s)
      }
  }
  return (x,z)=>grid.get(at(Math.floor(x/size),Math.floor(z/size)))??[]
}
const descend=(base,x,z)=>{
  const d=39,dx=(base(x-d,z)-base(x+d,z))/(2*d),dz=(base(x,z-d)-base(x,z+d))/(2*d)
  return {yaw:Math.atan2(dz,dx),slope:Math.hypot(dx,dz)}
}
function fans(base,seed){
  const paths=[],segments=[],span=620
  for(let j=-15;j<15;j++)for(let i=-15;i<15;i++){
    const chance=hash(i,j,seed^431)
    if(chance<.665)continue
    let x=(i+.13+.73*hash(i,j,seed^24))*span,z=(j+.13+.73*hash(i,j,seed^623))*span
    let y=base(x,z),direction=descend(base,x,z)
    if(y<455||direction.slope<.29)continue
    const cells=4+Math.floor(6*hash(i,j,seed^107)),points=[{x,y,z}],shape=hash(i,j,seed^56)
    for(let k=0;k<cells;k++){
      const step=62+46*hash(i+k,j,seed^8),yaw=direction.yaw
      let best=null
      for(const n of [-2,-1,0,1,2]){
        const turn=yaw+n*.265,xx=x+Math.cos(turn)*step,zz=z+Math.sin(turn)*step,yy=base(xx,zz)
        if(yy>y-step*.045||yy<260||xx<BOX.first||zz<BOX.first||xx>BOX.last||zz>BOX.last)continue
        const score=yy+4*Math.abs(n)+4*value(xx*.003,zz*.003,seed^313)
        if(!best||score<best.score)best={x:xx,y:yy,z:zz,yaw:turn,score}
      }
      if(!best)break
      points.push({x:best.x,y:best.y,z:best.z})
      x=best.x;y=best.y;z=best.z;direction={yaw:best.yaw}
    }
    if(points.length<4)continue
    const id=paths.length
    paths.push({id,points})
    for(let k=0;k<points.length-1;k++){
      const a=points[k],b=points[k+1],drop=a.y-b.y
      const w=(25+28*shape)*(1+.4*k/(points.length-1))
      const d=(14+16*shape+Math.min(13,drop*.12))*Math.min(1,.48+k*.21)
      segments.push({id,a,b,w,d,side:shape>.52?1:-1,mode:'main'})
      if(k!==1&&k!==3)continue
      // A shorter, asymmetric dry tributary from an actually higher
      // shoulder joins this downhill reach rather than painting a V.
      const heading=Math.atan2(b.z-a.z,b.x-a.x)+(shape>.46?1:-1)*2.13
      const arm=48+46*shape,tip={x:b.x+Math.cos(heading)*arm,z:b.z+Math.sin(heading)*arm}
      tip.y=base(tip.x,tip.z)
      if(tip.y>b.y+arm*.06)
        segments.push({id,a:tip,b,w:w*.66,d:d*.52,side:-1,mode:'spur'})
    }
  }
  return {paths,segments}
}
export function buildRockRelief({base,watershed,seed,detail=false}){
  const {first,last,step}=BOX,side=(last-first)/step+1,heights=new Float32Array(side*side)
  for(let j=0;j<side;j++)for(let i=0;i<side;i++)heights[j*side+i]=base(first+i*step,first+j*step)
  const sample=(i,j)=>heights[Math.max(0,Math.min(side-1,j))*side+Math.max(0,Math.min(side-1,i))]
  const {paths,segments}=fans(base,seed)
  const gullies=boxIndex(segments,s=>s.w*1.6)
  const wet=boxIndex(watershed.channels,s=>s.width*3.3)
  const roads=boxIndex(watershed.roads,()=>94)
  const pads=boxIndex(watershed.pads.map(a=>({a,b:a})),p=>p.a.rad+44)
  function localSlope(x,z){
    const a=(x-first)/step,b=(z-first)/step,i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j
    const interpolate=(dx,dz)=>mix(mix(sample(i+dx,j+dz),sample(i+dx+1,j+dz),u),
      mix(sample(i+dx,j+dz+1),sample(i+dx+1,j+dz+1),u),v)
    return Math.hypot(interpolate(1,0)-interpolate(-1,0),interpolate(0,1)-interpolate(0,-1))/(2*step)
  }
  function modify(x,z,original){
    const y=original.height
    if(y<120||original.water!==null||original.roadId!==null||original.padId!==null)return 0
    let guard=1
    for(const s of roads(x,z))guard=Math.min(guard,ease(46,83,distance(x,z,s.a,s.b).d))
    for(const s of pads(x,z))guard=Math.min(guard,ease(s.a.rad+18,s.a.rad+41,Math.hypot(x-s.a.x,z-s.a.z)))
    let wetFlank=0
    for(const s of wet(x,z)){
      const d=distance(x,z,s.a,s.b).d,u=d/s.width
      guard=Math.min(guard,ease(1.03,1.53,u))
      const valley=ease(1.26,1.76,u)*(1-ease(2.15,3.18,u))
      if(Math.max(s.a.h,s.b.h)>190)wetFlank=Math.max(wetFlank,valley*(5+s.width*.43))
    }
    if(guard<=0)return 0
    let cut=0,shoulder=0
    for(const g of gullies(x,z)){
      const {t,d,side:flank}=distance(x,z,g.a,g.b),u=d/g.w
      if(u>1.6)continue
      const bias=flank===g.side?1.13:.83
      const core=1-ease(.17,bias,u)
      const ends=g.mode==='main'?mix(.85,1,t):ease(0,.34,t)
      cut=Math.max(cut,g.d*core*ends)
      shoulder=Math.max(shoulder,g.d*.14*ease(.72,1.03,u)*(1-ease(1.18,1.6,u))*ends)
    }
    const broad=localSlope(x,z),warp=value(x*.0011,z*.0011,seed^889)
    // Coherent anisotropic joint bands with varying strike and width.
    // They perturb exposed flanks only, not the entire slope and sky.
    const along=.825*x+.566*z,cross=-.566*x+.825*z
    const litho=value(along*.0021+warp*.46,cross*.0067+warp*.52,seed^71)
    const chipped=value(along*.0073,cross*.0151,seed^103)
    const joint=(ease(.41,.71,litho)-.5)*(.45+.55*chipped)
    const bedrock=joint*15.0*ease(.26,.67,broad)*ease(230,620,y)
    // Add meso-scale ribs only on exposed terrain. Preserve the main
    // drainage cuts and all authoritatively level roads, pads and water.
    let ribs=0
    if(detail&&Math.max(cut,wetFlank)<9&&broad>.18&&y>240){
      const reach=ease(.18,.58,broad)*ease(240,680,y)*(1-ease(0,9,Math.max(cut,wetFlank)))
      const fault=value(along*.0027,cross*.0041,seed^149)
      const terrace=value(along*.0071+fault*.5,cross*.026+fault*1.6,seed^498)
      const flaw=value(along*.018,cross*.013,seed^560)
      ribs=reach*((ease(.34,.67,terrace)-.5)*14+(flaw-.5)*4)
    }
    return guard*(bedrock+shoulder-Math.max(cut,wetFlank)+ribs)
  }
  return {modify,paths,segments,report:{incisions:paths.length,mainSegments:segments.filter(s=>s.mode==='main').length,
    attachedSpurs:segments.filter(s=>s.mode==='spur').length,worldAreaKm2:400}}
}
