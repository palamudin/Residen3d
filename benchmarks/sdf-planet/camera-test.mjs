import test from 'node:test'
import assert from 'node:assert/strict'
import {DURATION,RADIUS,SHOTS,fly,tour} from './camera.mjs'

const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0)
const delta=(a,b)=>a.map((v,i)=>v-b[i])
const radial=c=>delta(c.eye,[0,-RADIUS,0])
const altitude=c=>Math.hypot(...radial(c))-RADIUS
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`)

function frame(c){
  const {forward:f,right:r,up:u}=c
  assert.ok(c.eye.every(Number.isFinite)&&c.fov>0&&c.fov<180)
  for(const v of [f,r,u])close(dot(v,v),1)
  close(dot(f,r),0);close(dot(r,u),0);close(dot(u,f),0)
  // Screen right crossed with forward is screen up.
  close(dot([r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]],u),1)
}

test('the entire 60 Hz tour stays above the reference sphere and loops smoothly',()=>{
  assert.equal(DURATION,48)
  assert.deepEqual(tour(0),tour(DURATION))
  assert.deepEqual(tour(-.25),tour(DURATION-.25))
  let last=tour(0)
  for(let i=1;i<=DURATION*60;i++){
    const c=tour(i/60)
    frame(c)
    assert.ok(altitude(c)>3)
    // No single step rotates the view by even one degree.
    assert.ok(dot(c.forward,last.forward)>Math.cos(Math.PI/180))
    assert.ok(dot(c.up,last.up)>Math.cos(Math.PI/180))
    last=c
  }
  const a=tour(-.001),b=tour(0),c=tour(.001)
  for(const key of ['eye','forward','up']){
    const second=delta(delta(c[key],b[key]),delta(b[key],a[key]))
    assert.ok(Math.hypot(...second)<.00001)
  }
})

test('the orbit preset centres the entire globe and keeps a visible margin',()=>{
  const c=tour(SHOTS.find(s=>s.name==='Orbit').time)
  const d=Math.hypot(...radial(c))
  close(dot(c.forward,radial(c))/d,-1)
  assert.ok(Math.asin(RADIUS/d)<c.fov*Math.PI/360-.05)
})

test('look deltas work at ground and nadir without depending on frame time',()=>{
  for(const t of [0,24]){
    const c=tour(t)
    assert.deepEqual(fly(c,1/60),c)
    const y=fly(c,0,{yaw:.1}),p=fly(c,0,{pitch:.1})
    assert.ok(dot(y.forward,c.right)>.09)
    assert.ok(dot(p.forward,c.up)>.09)
    assert.deepEqual(y.forward,fly(c,.01,{yaw:.1}).forward)
    assert.deepEqual(c,tour(t))
  }
})

test('free flight transports a level strafe across the globe and caps stale inputs',()=>{
  let c=tour(24)
  for(let i=0;i<1200;i++)c=fly(c,1/60,{right:1,boost:true})
  frame(c)
  close(altitude(c),altitude(tour(24)),1e-5)
  close(dot(c.forward,radial(c))/Math.hypot(...radial(c)),-1)
  assert.deepEqual(fly(c,10,{forward:1}),fly(c,.1,{forward:1}))
  const out=fly(c,.1,{up:1,boost:true})
  assert.ok(altitude(fly(out,.1,{up:1,boost:true}))-altitude(out)<=20000.00001)
  for(let i=0;i<400;i++)c=fly(c,1/60,{forward:1,boost:true})
  frame(c)
  close(altitude(c),1,1e-7)
})
