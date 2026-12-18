// Samples the pilot's actual vertical wind, not a second decorative field.
// Presentation only. Cache refills one fixed batch per visible frame.
export const HEAT=Object.freeze({id:'resident-thermal-vision/1',width:36,height:28,depth:36,
  metreXZ:103,metreY:64,hop:6,columnsPerFrame:162,cap:64,particles:216,minLift:4,
  bands:[[4,.80,.02,.045],[14,1,.19,.025],[28,1,.52,.07],[43,1,.91,.27],[55,1,.99,.94]].map(Object.freeze)})
const {width,height,depth,metreXZ,metreY,hop,columnsPerFrame,cap,particles,minLift}=HEAT
const sat=x=>Math.max(0,Math.min(1,x)),mix=(a,b,w)=>a+(b-a)*w
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
const key=(x,z)=>x+','+z
function noise(x,z,s){
  let n=Math.imul(x^9713,0x9e3779b1)^Math.imul(z^8783,0x85ebca6b)^s
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
export function heatColour(mps){
  let prev=HEAT.bands[0]
  for(const next of HEAT.bands.slice(1)){
    if(mps<next[0])return prev.slice(1).map((v,k)=>mix(v,next[k+1],smooth(prev[0],next[0],mps)))
    prev=next
  }
  return prev.slice(1)
}
export function createHeatField(){
  let pending=null,ready=null,source=null,lastTime=null
  const data=new Float32Array(particles*8)
  return {
    update(pose,time,wind){
      if(!wind?.column){lastTime=null;return {active:false}}
      if(wind!==source){source=wind;ready=pending=null;lastTime=null}
      const ix=Math.round(pose[0]/(metreXZ*hop))*hop-width/2,iz=Math.round(pose[2]/(metreXZ*hop))*hop-depth/2
      const id=key(ix,iz)
      if(pending?.id!==id&&ready?.id!==id)pending={id,ix,iz,at:0,field:new Uint8Array(width*height*depth),candidates:[]}
      let staged=null
      if(pending&&pending.id!==id)pending=null
      if(pending){
        let i=pending.at;const end=Math.min(width*depth,i+columnsPerFrame)
        for(;i<end;i++){
          const ux=i%width,uz=Math.floor(i/width),u=ix+ux,v=iz+uz
          const x=(u+.5)*metreXZ,z=(v+.5)*metreXZ,col=wind.column(x,z)
          let best=0
          for(let j=0;j<height;j++){
            const y=(j+.5)*metreY
            const value=y>col.floor?col.vertical(y):0
            best=Math.max(best,value)
            pending.field[(uz*height+j)*width+ux]=Math.round(sat(value/cap)*255)
          }
          if(best<minLift+3)continue
          const px=(u+.27+noise(u,v,78)*.46)*metreXZ,pz=(v+.23+noise(u,v,931)*.54)*metreXZ
          const sample=wind.column(px,pz),lo=Math.max(48,sample.floor+43),hi=Math.min(1620,lo+1190)
          if(hi-lo<77)continue
          for(let k=0;k<3;k++){
            const a=(.16+.68*noise(u,v,61+33*k)+k)/3,span=(hi-lo)/3
            const lower=lo+k*span,upper=lower+span,y=lo+(hi-lo)*a
            if(sample.vertical(y)<minLift+1)continue
            const order=Math.hypot(px-pose[0],pz-pose[2])*.64+noise(u,v,101+k)*285-8*best
            pending.candidates.push({key:key(u,v)+','+k,px,pz,lower,upper,y,sample,order,phase:noise(u,v,155+k)})
          }
        }
        if((pending.at=end)===width*depth){
          const reuse=new Map(ready?.motes?.map(p=>[p.key,p.y])??[])
          pending.motes=pending.candidates.sort((a,b)=>a.order-b.order).slice(0,particles)
          for(const p of pending.motes)if(reuse.has(p.key))p.y=reuse.get(p.key)
          staged=ready=pending;pending=null
        }
      }
      const dt=lastTime===null?0:Math.max(0,Math.min(.10,time-lastTime));lastTime=time
      let count=0
      for(const p of ready?.motes??[]){
        const speed=p.sample.vertical(p.y)
        p.y+=speed*dt
        if(p.y>p.upper||speed<minLift*.70)p.y=p.lower+(p.upper-p.lower)*p.phase*.11
        const a=smooth(p.lower,p.lower+14,p.y)*(1-smooth(p.upper-17,p.upper,p.y))*smooth(minLift,minLift+8,speed)
        if(a<.02)continue
        data.set([p.px,p.y,p.pz,speed,2.1+speed*.105,1.8+p.phase*1.4,a,0],count++*8)
      }
      return {active:true,ready:Boolean(ready),pending:Boolean(pending),staged:staged?.field??null,
        box:ready?[ready.ix*metreXZ,0,ready.iz*metreXZ,0,1/(width*metreXZ),1/(height*metreY),1/(depth*metreXZ),0]:null,
        data:data.subarray(0,count*8),count,sampled:pending?.at??width*depth}
    }
  }
}
