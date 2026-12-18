import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Original Cloudsurf fictional flyer. Y up, -Z forward, metres, sole origin.
export function createCloudsurfFlyer(){
  const root=new T.Group();root.name='CloudsurfFlyer'
  const body=new T.Group();body.name='Suit'
  root.add(body)
  const head=new T.Group();head.name='Helmet';body.add(head)
  const p={
    shell:[0xdddcd6,.82,0],reinforce:[0xbdbfc0,.91,0],rubber:[0x161b24,.86,0],
    harness:[0x242931,.56,0],visor:[0x182b3d,.17,.64],cloth:[0x551929,.78,0],
    lining:[0x772e40,.75,0],web:[0x2d101d,.85,0],case:[0x727c87,.43,.53],
    light:[0xf5a445,.3,.2],ceramic:[0xe1dcd3,.53,.24]
  }
  const mat={}
  for(const [k,[color,roughness,metalness]] of Object.entries(p))mat[k]=new T.MeshStandardMaterial({name:k,color,roughness,metalness,side:k==='cloth'||k==='lining'?T.DoubleSide:T.FrontSide,...(k==='light'?{emissive:color,emissiveIntensity:.4}:{})})
  const V=a=>new T.Vector3(...a),Y=V([0,1,0]),X=V([1,0,0])
  const batches=new Map(),rig={arms:[],legs:[],panels:[]}
  const clothMaterial=mat.cloth.clone()
  clothMaterial.color.set(0xffffff);clothMaterial.vertexColors=true
  clothMaterial.name='Wingsuit / burgundy ripstop'
  function joint(name,pivot){
    const outer=new T.Group(),inner=new T.Group()
    outer.name=name;outer.position.set(...pivot);inner.position.copy(outer.position).negate()
    body.add(outer);outer.add(inner)
    return {outer,inner,pivot:outer.position.clone()}
  }
  function put(group,key,g){
    // All surfaces carry position and normal; no textures or space-dependent UVs.
    g.deleteAttribute('uv')
    const m=batches.get(group)??new Map()
    if(!m.has(key))m.set(key,[])
    m.get(key).push(g);batches.set(group,m)
  }
  function egg(group,key,c,scale,segments=10,rings=7){
    const g=new T.SphereGeometry(1,segments,rings)
    g.scale(...scale);g.translate(...c);put(group,key,g)
  }
  function box(group,key,c,scale){
    const g=new T.BoxGeometry(...scale);g.translate(...c);put(group,key,g)
  }
  function cuff(group,key,a,b,r1,r2,n=10){
    const A=V(a),B=V(b),axis=B.clone().sub(A)
    const g=new T.CylinderGeometry(r2,r1,axis.length(),n,1,false)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,axis.normalize()))
    g.translate(...A.add(B).multiplyScalar(.5).toArray());put(group,key,g)
  }
  // Tapered, elliptical loft with smooth contact wrinkling and closed rings.
  function loft(group,key,rows,n=12){
    const positions=[],index=[],g=new T.BufferGeometry()
    for(let i=0;i<rows.length;i++){
      const [x,y,z,rx,rz]=rows[i]
      const at=V(rows[Math.max(i-1,0)].slice(0,3)),next=V(rows[Math.min(i+1,rows.length-1)].slice(0,3))
      const tangent=next.sub(at).normalize(),right=X.clone().addScaledVector(tangent,-X.dot(tangent)).normalize()
      const depth=tangent.clone().cross(right).normalize()
      for(let j=0;j<n;j++){
        const a=2*Math.PI*j/n
        const fold=1+.030*Math.sin(3*a+i*1.46)+.011*Math.cos(5*a-i)
        positions.push(...V([x,y,z]).addScaledVector(right,rx*fold*Math.cos(a)).addScaledVector(depth,rz*fold*Math.sin(a)).toArray())
      }
    }
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<n;j++){
      const a=i*n+j,b=i*n+(j+1)%n,c=b+n,d=a+n
      index.push(a,b,c,a,c,d)
    }
    const first=positions.length/3,last=(rows.length-1)*n
    positions.push(...rows[0].slice(0,3),...rows.at(-1).slice(0,3))
    for(let j=0;j<n;j++){index.push(first,(j+1)%n,j,first+1,last+j,last+(j+1)%n)}
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(index);g.computeVertexNormals();put(group,key,g)
  }
  function ribbon(group,key,points,width){
    for(let i=1;i<points.length;i++)cuff(group,key,points[i-1],points[i],width,width,5)
  }
  function panel(name,anchors){
    // The three edges remain sewn to their moving anchors. Only the interior
    // waves, and all visible seam tint is vertex colour (no extra draws).
    const N=12,g=new T.BufferGeometry(),cols=[],coords=[],index=[],colors=[]
    const clothColor=new T.Color(0x671d30),ribColor=new T.Color(0x8a3e4e),hemColor=new T.Color(0x330f21)
    for(let i=0;i<=N;i++){
      cols[i]=coords.length
      for(let j=0;j<=N-i;j++){
        const u=i/N,v=j/N,w=1-u-v
        coords.push([w,u,v])
        const c=Math.min(u,v,w)<.020?hemColor:(j%3===0?ribColor:clothColor)
        colors.push(c.r,c.g,c.b)
      }
    }
    for(let i=0;i<N;i++)for(let j=0;j<N-i;j++){
      const a=cols[i]+j,b=cols[i+1]+j
      index.push(a,b,a+1)
      if(j<N-i-1)index.push(b,b+1,a+1)
    }
    const attr=new T.BufferAttribute(new Float32Array(coords.length*3),3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position',attr);g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(index)
    const mesh=new T.Mesh(g,clothMaterial)
    mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;body.add(mesh)
    const temp=anchors.map(()=>new T.Vector3())
    rig.panels.push({mesh,coords,anchors,temp})
  }

  loft(body,'shell',[[0,.78,.024,.136,.081],[0,.835,.013,.190,.106],[0,.95,-.002,.171,.105],
    [0,1.1,.002,.191,.130],[0,1.245,.001,.241,.134],[0,1.354,.009,.238,.119],
    [0,1.414,.009,.168,.093],[0,1.44,.012,.076,.066]],14)
  egg(head,'rubber',[0,1.449,.011],[.085,.046,.087])
  egg(head,'rubber',[0,1.603,.005],[.115,.145,.120],16,10)
  egg(head,'harness',[0,1.665,.027],[.111,.073,.107],14,7)
  egg(head,'visor',[0,1.613,-.073],[.109,.074,.065],14,7)
  egg(head,'rubber',[0,1.534,-.063],[.081,.042,.052],12,7)
  egg(body,'ceramic',[0,1.246,.141],[.139,.193,.068],12,9)
  egg(body,'harness',[0,1.243,.153],[.131,.188,.071],12,9)
  box(body,'harness',[0,1.018,-.119],[.354,.051,.039])
  box(body,'case',[0,1.022,-.150],[.064,.046,.023])
  box(body,'rubber',[0,1.021,-.165],[.041,.022,.006])
  ribbon(body,'reinforce',[[0,1.028,-.121],[0,1.2,-.134],[0,1.357,-.119],[0,1.422,-.068]],.007)
  box(body,'case',[0,1.327,-.123],[.017,.029,.011])
  box(body,'light',[-.177,1.342,-.079],[.043,.012,.012])
  for(const side of [-1,1]){
    const N=side<0?'L':'R'
    const P=(x,y,z)=>[side*x,y,z],row=(x,y,z,a,b)=>[...P(x,y,z),a,b]
    const arm=joint('Arm_'+N,P(.208,1.333,.016)),leg=joint('Leg_'+N,P(.105,.838,.025))
    rig.arms.push(arm);rig.legs.push(leg)
    panel('ArmMembrane_'+N,[[P(.18,1.315,.034),null],[P(.648,1.057,.021),arm],[P(.198,.754,.035),leg]])
    loft(arm.inner,'shell',[row(.184,1.34,.016,.085,.081),row(.248,1.316,.012,.082,.075),row(.328,1.276,.012,.072,.061),
      row(.415,1.224,.010,.066,.052),row(.47,1.179,.007,.063,.051),row(.554,1.116,.005,.055,.043),
      row(.618,1.075,-.002,.043,.036),row(.663,1.047,-.004,.034,.029)])
    egg(arm.inner,'rubber',P(.685,1.032,-.012),[.052,.039,.032])
    cuff(arm.inner,'harness',P(.632,1.065,-.003),P(.668,1.045,-.005),.038,.035)
    egg(arm.inner,'rubber',P(.679,1.015,-.036),[.025,.027,.020],9,6)
    egg(arm.inner,'reinforce',P(.253,1.333,-.034),[.073,.053,.035],12,6)
    ribbon(arm.inner,'web',[P(.265,1.289,.053),P(.424,1.224,.042),P(.557,1.109,.039),P(.647,1.063,.029)],.006)
    loft(leg.inner,'shell',[row(.096,.855,.028,.101,.096),row(.117,.798,.025,.115,.103),row(.151,.67,.026,.108,.092),
      row(.188,.531,.036,.090,.078),row(.211,.424,.037,.076,.070),row(.235,.33,.042,.068,.068),
      row(.266,.244,.037,.074,.063),row(.288,.146,.031,.061,.058),row(.303,.078,.026,.059,.052)],14)
    egg(leg.inner,'reinforce',P(.201,.465,-.036),[.054,.071,.023],12,8)
    egg(leg.inner,'rubber',P(.31,.061,-.023),[.078,.057,.139],12,7)
    egg(leg.inner,'harness',P(.312,.029,-.038),[.081,.025,.132],12,7)
    egg(leg.inner,'ceramic',P(.309,.073,-.108),[.059,.030,.049],12,7)
    cuff(body,'harness',P(.191,1.347,-.063),P(.13,1.095,-.108),.022,.024)
    cuff(body,'harness',P(.191,1.35,.079),P(.139,1.105,.108),.021,.024)
    box(body,'case',P(.151,1.163,-.131),[.039,.047,.016])
    box(body,'rubber',P(.151,1.163,-.141),[.024,.027,.006])
    ribbon(body,'harness',[P(.145,.976,-.086),P(.124,.89,-.086),P(.170,.805,-.058)],.023)
    ribbon(body,'harness',[P(.176,.806,-.067),P(.222,.863,.008),P(.181,.947,.075)],.020)
    for(const y of [.238,.323])cuff(leg.inner,'harness',P(.278,y,.036),P(.280,y+.024,.035),.082,.082)

    const pod=new T.Group();pod.name='Booster_'+N
    pod.position.set(side*.368,.276,.043)
    pod.rotation.x=Math.PI/2 // Neutral standing prop; points down the flight line when prone.
    leg.inner.add(pod)
    const barrel=(key,z0,z1,r0,r1,n=14)=>cuff(pod,key,[0,0,z0],[0,0,z1],r0,r1,n)
    barrel('case',-.123,-.089,.026,.048)
    barrel('ceramic',-.089,.072,.048,.048)
    barrel('case',.072,.107,.048,.055)
    barrel('rubber',-.045,-.027,.050,.051)
    barrel('harness',.054,.069,.052,.052)
    barrel('case',.105,.134,.055,.052)
    barrel('rubber',.134,.135,.044,.044)
    barrel('light',.135,.136,.031,.031)
    barrel('rubber',.136,.137,.019,.019)
    box(pod,'harness',[0,-.053,0],[.058,.022,.104])
    box(pod,'light',[side*.049,.013,-.034],[.006,.013,.028])
    const exit=new T.Object3D();exit.name='Exhaust_'+N;exit.position.z=.137
    pod.add(exit)
  }
  const [left,right]=rig.legs
  const A=[[-.12,.813,.048],left],B=[[.12,.813,.048],right],C=[[0,.217,.063],null]
  panel('TailCentre',[A,B,C])
  panel('TailLeft',[A,C,[[-.270,.208,.032],left]])
  panel('TailRight',[B,[[.270,.208,.032],right],C])

  for(const [group,list] of batches)for(const [key,parts] of list){
    const g=mergeGeometries(parts)
    parts.forEach(x=>x.dispose());g.computeBoundingBox();g.computeBoundingSphere()
    const mesh=new T.Mesh(g,mat[key]);mesh.name=group.name+'_'+key;mesh.castShadow=true;mesh.receiveShadow=true
    group.add(mesh)
  }
  root.userData={forward:[0,0,-1],up:[0,1,0],eye:[0,1.615,-.119],waist:[0,.90,0],
    boostAxis:[0,1,0],kind:'Cloudsurf original fictional game asset'}
  rigs.set(root,rig)
  updateCloudsurfFlyer(root)
  return root
}

const rigs=new WeakMap()
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
// Purely cosmetic input, no flight integration or draw calls. Only 455 mesh
// positions change; the shell, equipment and appendages remain rigid meshes.
export function updateCloudsurfFlyer(root,{seconds=0,pitch=0,bank=0,strafe=0,pitchInput=0,gust=0,boosting=false,airborne=true}={}){
  const rig=rigs.get(root)
  if(!rig)return root
  const q=clamp(gust/5,0,1),time=seconds,flow=airborne?1:0
  for(let i=0;i<2;i++){
    const side=i===0?-1:1,arm=rig.arms[i],leg=rig.legs[i]
    const noise=Math.sin(time*9.6+side)*.048*q
    arm.outer.rotation.set(flow*(-pitch*.18-pitchInput*.095+noise),flow*(side*pitch*.065-strafe*.045),
      flow*(side*.052*Math.sin(time*5.6)+bank*.108+noise))
    leg.outer.rotation.set(flow*(pitch*.13+pitchInput*.05+noise*.4),flow*(side*.036+strafe*.04),flow*(bank*.056+noise*.7))
  }
  for(const {mesh,coords,anchors,temp} of rig.panels){
    for(let j=0;j<3;j++){
      const [base,limb]=anchors[j],t=temp[j];t.set(...base)
      if(limb)t.sub(limb.pivot).applyQuaternion(limb.outer.quaternion).add(limb.pivot)
    }
    const pos=mesh.geometry.attributes.position
    for(let j=0;j<coords.length;j++){
      const [i,u,v]=coords[j],a=temp[0],b=temp[1],c=temp[2],shape=27*i*u*v
      const flutter=flow*shape*(.010+q*.024+(boosting ? .012 : 0))*Math.sin(time*(boosting?24:17)+u*9-v*7)
      pos.setXYZ(j,a.x*i+b.x*u+c.x*v,a.y*i+b.y*u+c.y*v,
        a.z*i+b.z*u+c.z*v+.051*shape+.012*shape*Math.cos((u-v)*29)+flutter)
    }
    pos.needsUpdate=true;mesh.geometry.computeVertexNormals()
    if(!mesh.geometry.boundingBox){mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere()}
  }
  return root
}

