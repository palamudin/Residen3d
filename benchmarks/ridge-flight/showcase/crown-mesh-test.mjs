import test from 'node:test'
import assert from 'node:assert/strict'
import {crownExtent,crownBox,meshViews} from './crown-mesh.mjs'
import {ridgeCullPlanes} from './ridge-cull.mjs'

test('animated tree bounds cover vertex spread, drift, twist, lean and the full wind range',()=>{
  const vertices=[[.16,0,.05],[-.14,-.14,0],[.54,.92,.28],[.06,1.35,-.32]]
  const floats=new Float32Array(vertices.flatMap(p=>[...p,...Array(9).fill(0)]))
  const extent=crownExtent([{floats}])
  assert.equal(crownExtent([]),null)
  assert.equal(crownExtent([{}]),null)
  const box=new Float64Array(6)
  for(let k=0;k<61;k++){
    const turn=k*.77,twist=.34*k-.8,lean=Math.sin(k)*.3
    const t=new Float32Array([4080+k,50,-9000,2+.35*k,Math.cos(turn),Math.sin(turn),.6+k*.011,0,lean,1.5-.02*k,twist,-lean])
    assert.ok(crownBox(extent,t,box))
    for(const [x,y,z] of vertices)for(const u of [-1.58,-.26])for(const v of [-.045,.385])for(const flutter of [-1,1]){
      const a=turn+t[10]*y,sway=Math.max(0,Math.min(1.3,y))**2
      const X=x*t[6],Z=z*t[6]*t[9]
      const p=[Math.cos(a)*X-Math.sin(a)*Z+t[8]*y+sway*(.034*u+.0021*flutter),
        y-.006*sway*Math.hypot(u,v),
        Math.sin(a)*X+Math.cos(a)*Z+t[11]*.24*y+sway*(.034*v+.0013*flutter)]
      for(let i=0;i<3;i++){
        const w=Math.fround(t[i]+t[3]*p[i])
        assert.ok(w>=box[i]&&w<=box[i+3])
      }
    }
  }
})
test('view and reflection select ordered mesh ranges while retaining boundary cases',()=>{
  const camera=[1,0,0,0,0,1,0,0,0,0,1,0,0,-2,0,1]
  const mirror=[...camera];mirror[5]=-1
  const roots=[2,-2,-2,2,2,3].map(y=>({transform:[0,y,.4,.5,1,0,1,0,0,1,0,0]}))
  const views=[0,1].map(()=>({meshCulled:0,trianglesRemoved:0}))
  const runs=meshViews({low:0,high:1,radius:.1},roots,[camera,mirror].map(ridgeCullPlanes),97,views)
  assert.deepEqual(runs,[[0,1,3,3],[1,2]])
  assert.deepEqual(views,[{meshCulled:2,trianglesRemoved:194},{meshCulled:4,trianglesRemoved:388}])
  assert.equal(meshViews(null,roots,[],0,views),null)
})
