// Metres, Y up, planet centre [0, -RADIUS, 0]. At the valley, +X is
// camera right and -Z is forward. All camera vectors remain in world space.
export const RADIUS=32000
export const DURATION=48
export const SHOTS=Object.freeze([
  {name:'Valley',time:0},{name:'Overhang',time:6},{name:'Ridgeline',time:12},
  {name:'Horizon',time:18},{name:'Orbit',time:24},{name:'Descent',time:35}
].map(Object.freeze))

const rad=Math.PI/180
const add=(a,b)=>a.map((x,i)=>x+b[i])
const scale=(a,s)=>a.map(x=>x*s)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const unit=a=>scale(a,1/Math.hypot(...a))
const combine=(a,s,b,t)=>add(scale(a,s),scale(b,t))
const eyeAt=(normal,h)=>add(scale(normal,RADIUS+h),[0,-RADIUS,0])

// Seconds, two angular offsets expressed in metres on the reference sphere,
// radial altitude, heading, pitch, vertical FOV. Interpolate log altitude so
// kilometre-scale keys cannot drag the camera below the ground near a rock.
const keys=[
  [0,       0,    18,   3.8,   9.5,-2.8,55],
  [3,       3,     4,   3.6,    16,  -3,54],
  [6,       6,   -12,   5.5,    25,-4.5,54],
  [7.4,     5,   -21,   7.7,    28,  -6,54],
  [8.5,     3,   -34,    12,    11,-4.5,54],
  [10,      0,   -72,    42,    -5,  -3,54],
  [12,    -38,  -202,   218,   -14,  -8,54],
  [14,   -110,  -610,   930,    -9, -16,53],
  [16,    460, -1980,  3300,     2, -29,52],
  [18,   2200, -5120, 13100,     6, -52,51],
  [20,   6500,-10600, 34600,    12, -72,50],
  [22,  13000,-13000, 64800,    10, -90,49],
  [24,   9500, -8700, 72700,     5, -90,49],
  [26,    100, -1300, 72000,     0, -90,49],
  [28, -11100,  4100, 59400,    -4, -86,50],
  [30, -11400,  4600, 25300,     7, -66,51],
  [32,  -5500,  2450,  8600,    17, -43,52],
  [34,  -2350,  1420,  3270,    21, -28,53],
  [36,   -690,   830,  1370,    16, -23,54],
  [38,   -210,   468,   396,    12, -17,55],
  [40,    -58,   270,    95,     6,  -8,55],
  [42,    -15,   148,    26,     0,  -4,55],
  [45,     -4,    47,     8,     1,  -5,55]
].map(([time,x,z,h,yaw,pitch,fov])=>({time,v:[x,z,Math.log(h),yaw*rad,pitch*rad,fov]}))

// Monotone cubic interpolation, including the seam of the repeating tape.
// Opposing secants give a stationary tangent, preventing overshoot.
const span=(a,b)=>b.time-a.time+(b.time<=a.time?DURATION:0)
const tangents=keys.map((k,i)=>{
  const prev=keys.at(i-1),next=keys[(i+1)%keys.length]
  return k.v.map((value,j)=>{
    const l=(value-prev.v[j])/span(prev,k),r=(next.v[j]-value)/span(k,next)
    return l*r>0?2*l*r/(l+r):0
  })
})
export function tour(seconds){
  const time=((seconds%DURATION)+DURATION)%DURATION
  const i=keys.findLastIndex(k=>k.time<=time),j=(i+1)%keys.length
  const a=keys[i],b=keys[j],dt=span(a,b),u=(time-a.time)/dt,w=1-u
  const [x,z,logH,yaw,pitch,fov]=a.v.map((v,k)=>
    v+(b.v[k]-v)*u*u*(3-2*u)+dt*u*w*(w*tangents[i][k]-u*tangents[j][k]))
  const sx=Math.sin(x/RADIUS),cx=Math.cos(x/RADIUS)
  const sz=Math.sin(z/RADIUS),cz=Math.cos(z/RADIUS)
  const normal=[sx*cz,cx*cz,sz],east=[cx,-sx,0],north=[sx*sz,cx*sz,-cz]
  // Build the axes from the heading before pitching. They remain defined
  // even in orbit, where the viewing direction points exactly down.
  const right=combine(east,Math.cos(yaw),north,-Math.sin(yaw))
  const level=combine(north,Math.cos(yaw),east,Math.sin(yaw))
  const forward=combine(level,Math.cos(pitch),normal,Math.sin(pitch))
  return {eye:eyeAt(normal,Math.exp(logH)),forward,right,up:cross(right,forward),fov}
}

function rotate(v,axis,angle){
  const c=Math.cos(angle),s=Math.sin(angle)
  return add(combine(v,c,cross(axis,v),s),scale(axis,dot(axis,v)*(1-c)))
}

// Mouse inputs are angular deltas. Translation uses signed axis amounts.
// The floor protects the reference sphere only, not individual landforms.
export function fly(camera,dtSeconds,{forward=0,right=0,up=0,yaw=0,pitch=0,boost=false}={}){
  if(!yaw&&!pitch&&!forward&&!right&&!up)return {...camera}
  const offset=add(camera.eye,[0,RADIUS,0]),radius=Math.hypot(...offset)
  let normal=scale(offset,1/radius),h=radius-RADIUS
  // Turn around local vertical in the valley, screen up when looking at
  // the globe. This keeps the horizon level and avoids a pole singularity.
  const tilt=Math.min(1,Math.max(0,(Math.abs(dot(normal,camera.forward))-.65)/.3))
  const axis=unit(combine(normal,1-tilt,camera.up,tilt))
  let r=rotate(camera.right,axis,-yaw)
  let f=rotate(rotate(camera.forward,axis,-yaw),r,pitch)
  const motion=add(combine(f,forward,r,right),scale(normal,up))
  const dir=scale(motion,1/Math.max(1,Math.hypot(...motion)))
  const climb=dot(dir,normal),turn=cross(normal,dir),lateral=Math.hypot(...turn)
  // Integrate speed proportional to altitude plus a walking-speed offset.
  // Cap a single input tick so a sleeping tab cannot fling the pilot away.
  const time=Math.max(0,Math.min(dtSeconds,.1))*(boost?4:1)
  const rate=.6*climb
  // Stop accelerating beyond orbit. A held key must not push the world
  // out of float32 precision exponentially while the pilot looks away.
  const distance=Math.min(50000*time,(5+.6*h)*(rate===0?time:Math.expm1(rate*time)/rate))
  const altitude=Math.max(1,h+climb*distance)
  if(lateral>1e-10){
    // Parallel transport keeps the view steady as local vertical changes.
    const arc=distance*lateral/(RADIUS+.5*(h+altitude)),pole=scale(turn,1/lateral)
    normal=rotate(normal,pole,arc)
    r=rotate(r,pole,arc)
    f=rotate(f,pole,arc)
  }
  f=unit(f)
  const vertical=unit(cross(r,f))
  return {eye:eyeAt(normal,altitude),forward:f,right:cross(f,vertical),up:vertical,fov:camera.fov}
}
