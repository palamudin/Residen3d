import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Original Cloudsurf fictional flyer. Y up, -Z forward, metres, sole origin.
export function createCloudsurfFlyer(){
  const root=new T.Group();root.name='CloudsurfFlyer'
  const body=new T.Group();body.name='Suit'
  root.add(body)
  const head=new T.Group();head.name='Helmet';body.add(head)
  const p={
    shell:[0x55636b,.94,0],reinforce:[0x363f43,.94,0],rubber:[0x161b24,.86,0],
    harness:[0x282b30,.72,0],visor:[0x202d38,.21,.29],cloth:[0x471c26,.9,0],
    lining:[0x602936,.91,0],web:[0x2d101d,.85,0],case:[0x3e484b,.53,.44],
    light:[0xf5a445,.3,.2],ceramic:[0x49545a,.75,.13]
  }
  p.skin=[0x725449,.83,0];p.lensSeal=[0x111318,.66,.05]
  p.shell[0]=0x555e63
  p.reinforce[0]=0x3a4b5a
  const mat={}
  for(const [k,[color,roughness,metalness]] of Object.entries(p))mat[k]=new T.MeshStandardMaterial({name:k,color,roughness,metalness,side:k==='cloth'||k==='lining'?T.DoubleSide:T.FrontSide,...(k==='light'?{emissive:color,emissiveIntensity:.4}:{})})
  const V=a=>new T.Vector3(...a),Y=V([0,1,0]),X=V([1,0,0])
  const batches=new Map(),rig={arms:[],legs:[],panels:[]}
  // Landmark ratios measured from an authorized private reference inform
  // fit only. All vertices remain original. Leave feet, knee, and eye fixed.
  const fitY=y=>{
    const u=clamp((y-.50)/.38,0,1),v=clamp((1.457-y)/.115,0,1)
    return y+.040*u*u*(3-2*u)*v*v*(3-2*v)
  }
  const fitX=(x,name)=>name.startsWith('Arm')?Math.sign(x)*(.180+(Math.abs(x)-.180)*.930):x
  const fitted=([x,y,z],name)=>[fitX(x,name),name==='Helmet'||name.startsWith('Booster')?y:fitY(y),z]
  const clothMaterial=mat.cloth.clone()
  clothMaterial.color.set(0xffffff);clothMaterial.vertexColors=true
  clothMaterial.name='Wingsuit / burgundy ripstop'
  function joint(name,pivot){
    const outer=new T.Group(),inner=new T.Group();inner.name=name+'_skin'
    outer.name=name;outer.position.set(...fitted(pivot,name));inner.position.copy(outer.position).negate()
    body.add(outer);outer.add(inner)
    return {outer,inner,pivot:outer.position.clone()}
  }
  function put(group,key,g){
    // All surfaces carry position and normal; no textures or space-dependent UVs.
    g.deleteAttribute('uv')
    const pos=g.attributes.position
    for(let i=0;i<pos.count;i++)pos.setXYZ(i,...fitted([pos.getX(i),pos.getY(i),pos.getZ(i)],group.name))
    g.computeVertexNormals()
    const n=g.attributes.normal
    for(let i=0;i<n.count;i++){
      const x=n.getX(i),y=n.getY(i),z=n.getZ(i),length=Math.hypot(x,y,z)
      if(length<1e-6)n.setXYZ(i,0,1,0)
      else if(Math.abs(length-1)>1e-5)n.setXYZ(i,x/length,y/length,z/length)
    }
    const m=batches.get(group)??new Map()
    if(!m.has(key))m.set(key,[])
    m.get(key).push(g);batches.set(group,m)
  }
  function egg(group,key,c,scale,segments=10,rings=7){
    const g=new T.SphereGeometry(1,segments,rings)
    g.scale(...scale);g.translate(...c);put(group,key,g)
  }
  function detail(group,key,g){put(group,key,g)}
  // Helmet lens follows the compound curvature of the shell, not a
  // protruding sphere. The rounded rectangular opening wraps the temples.
  function lens(group,key,edge=0){
    const g=new T.BufferGeometry(),pts=[],ids=[],N=26,M=8
    for(let i=0;i<=N;i++){
      const t=2*i/N-1,phi=t*(1.05+edge)
      const depth=Math.cos(phi)
      const top=1.677-.024*Math.abs(t)**2+edge*.035
      const low=1.570+.025*Math.abs(t)**2-edge*.033
      for(let j=0;j<=M;j++){
        const k=j/M,y=low+(top-low)*k,blend=Math.sqrt(Math.max(.17,1-((y-1.622)/.132)**2))
        pts.push(Math.sin(phi)*(.108+edge*.007)*blend,y,.013-depth*(.136+edge*.007)*blend-.003*Math.sin(k*Math.PI))
      }
    }
    for(let i=0;i<N;i++)for(let j=0;j<M;j++){
      const a=i*(M+1)+j,b=a+M+1;ids.push(a,a+1,b,b,a+1,b+1)
    }
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(ids);g.computeVertexNormals();detail(group,key,g)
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
  function loft(group,key,rows,n=22){
    const positions=[],index=[],colors=[],g=new T.BufferGeometry()
    for(let i=0;i<rows.length;i++){
      const [x,y,z,rx,rz,crease=0]=rows[i]
      const at=V(rows[Math.max(i-1,0)].slice(0,3)),next=V(rows[Math.min(i+1,rows.length-1)].slice(0,3))
      const tangent=next.sub(at).normalize(),right=X.clone().addScaledVector(tangent,-X.dot(tangent)).normalize()
      const depth=tangent.clone().cross(right).normalize()
      for(let j=0;j<n;j++){
        const a=2*Math.PI*j/n
        const fold=1+.022*Math.cos(2*a+.27*i)+crease*(.53+.36*Math.cos(3*a+i*.65)+.11*Math.sin(5*a-i*.2))+.008*Math.sin(7*a+i*.6)
        if(key==='shell'){
          const fabric=1-.027*(.5+.5*Math.sin(4*a+.9*i))-.03*Math.abs(crease)*Math.sin(3*a-i)
          const front=Math.max(0,Math.sign(tangent.y)*Math.sin(a))
          const torso=group===body
          const legged=group.name.startsWith('Leg')
          const lower=legged?Math.max(0,Math.min(1,(.360-y)*7)):0
          const dart=legged&&y>.435&&y<.554?front**6*.19:0
          const shoulder=(1-legged)*(1-torso)*Math.min(1,Math.max(0,(y-1.19)*6))
          const rib=torso?Math.min(1,Math.max(0,(.30-front)*3.1))*.27:0
          const block=.25*lower+.39*shoulder+rib+dart
          const f=fabric-block
          colors.push(f*.97,f,f*1.015)
        }
        positions.push(...V([x,y,z]).addScaledVector(right,rx*fold*Math.cos(a)).addScaledVector(depth,rz*fold*Math.sin(a)).toArray())
      }
    }
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<n;j++){
      const a=i*n+j,b=i*n+(j+1)%n,c=b+n,d=a+n
      index.push(a,b,c,a,c,d)
    }
    if(group.name.startsWith('Leg')&&rows[0][1]<.02)for(let j=1;j<positions.length;j+=3)positions[j]=Math.max(.002,positions[j]);
    const first=positions.length/3,last=(rows.length-1)*n
    positions.push(...rows[0].slice(0,3),...rows.at(-1).slice(0,3))
    for(let j=0;j<n;j++){index.push(first,(j+1)%n,j,first+1,last+j,last+(j+1)%n)}
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    if(key==='shell'){colors.push(1,1,1,1,1,1);g.setAttribute('color',new T.Float32BufferAttribute(colors,3));mat.shell.vertexColors=true}
    g.setIndex(index);g.computeVertexNormals();put(group,key,g)
  }
  function webbing(group,key,points,width){
    const pts=[],idx=[],g=new T.BufferGeometry()
    for(let i=0;i<points.length;i++){
      const [x,y,z]=points[i],before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)]
      const dx=after[0]-before[0],dy=after[1]-before[1],d=Math.max(.0001,Math.hypot(dx,dy))
      pts.push(x+dy/d*width,y-dx/d*width,z,x-dy/d*width,y+dx/d*width,z)
      if(i){const a=i*2-2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
    }
    const both=idx.concat(Array.from({length:idx.length/3},(_,i)=>[idx[i*3+2],idx[i*3+1],idx[i*3]]).flat())
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(idx);g.computeVertexNormals()
    const n=g.getAttribute('normal')
    // Harness strips are on either side of the torso; use actor-local facing.
    const isBack=points.reduce((a,p)=>a+p[2],0)>0
    if((n.getZ(0)>0)!==isBack){
      g.setIndex(Array.from({length:idx.length/3},(_,i)=>[idx[i*3+2],idx[i*3+1],idx[i*3]]).flat());g.computeVertexNormals()
    }
    detail(group,key,g)
  }
  function ribbon(group,key,points,width){
    for(let i=1;i<points.length;i++)cuff(group,key,points[i-1],points[i],width,width,5)
  }
  function panel(name,anchors){
    // The three edges remain sewn to their moving anchors. Only the interior
    // waves, and all visible seam tint is vertex colour (no extra draws).
    const N=20,g=new T.BufferGeometry(),cols=[],coords=[],index=[],colors=[]
    const wing=name.startsWith('ArmMembrane')
    // Discrete inflated cells with darker seams and alternating tension;
    // no separate cloth or wrinkle simulation.
    const bays=wing?4:3
    const clothColor=new T.Color(wing?0x253a51:0x273749),hemColor=new T.Color(0x172431),tapeColor=new T.Color(0x57636a)
    for(let i=0;i<=N;i++){
      cols[i]=coords.length
      for(let j=0;j<=N-i;j++){
        const u=i/N,v=j/N,w=1-u-v
        const phase=u*bays+v*.32*Math.sin(u*Math.PI)
        const seam=Math.abs(phase-Math.round(phase))
        const pillow=Math.sin(Math.PI*Math.min(.5,seam))**1.35
        const edge=Math.min(u,v,w)
        const c=clothColor.clone().multiplyScalar((.86+.20*pillow)*(.99+.017*Math.sin(i*.51+j*2.2)))
        if(edge<.055)c.lerp(hemColor,.81-.35*edge/.055)
        if(seam<.07&&edge>.04)c.lerp(hemColor,.74*(1-seam/.07))
        const panelStripe=wing&&i>9&&i<13&&v<.065
        if(panelStripe)c.lerp(tapeColor,.46*(.96+.04*Math.sin(j*7)))
        coords.push([w,u,v,pillow,seam])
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
    anchors=anchors.map(([point,limb])=>[fitted(point,limb?.inner.name??body.name),limb])
    const temp=anchors.map(()=>new T.Vector3())
    rig.panels.push({mesh,coords,anchors,temp,wing})
  }

  loft(body,'shell',[[0,.765,.014,.097,.059],[0,.797,.013,.136,.090],[0,.849,.019,.171,.103],
    [0,.889,.014,.167,.103],[0,.925,.016,.150,.092,.023],[0,.954,.018,.139,.091,-.024],
    [0,.988,.018,.141,.094],[0,1.025,.016,.153,.105,.033],[0,1.082,.015,.165,.111],
    [0,1.146,.015,.188,.117],[0,1.224,.012,.202,.122],[0,1.296,.012,.207,.110],
    [0,1.344,.013,.200,.103],[0,1.364,.014,.181,.094],[0,1.388,.019,.152,.080],[0,1.411,.024,.124,.071],
    [0,1.436,.020,.073,.060]],28)
  loft(head,'rubber',[[0,1.412,.014,.064,.055],[0,1.435,.015,.075,.063],[0,1.471,.016,.068,.051]],18)
  loft(head,'skin',[[0,1.461,.022,.055,.048],[0,1.491,.019,.059,.053],[0,1.520,.022,.061,.057]],18)
  loft(head,'rubber',[[0,1.482,.010,.059,.059],[0,1.506,.013,.081,.089],[0,1.534,.014,.098,.109],
    [0,1.570,.013,.106,.123],[0,1.607,.013,.108,.129],[0,1.653,.015,.102,.116],[0,1.693,.025,.091,.099],
    [0,1.723,.028,.069,.074],[0,1.745,.029,.031,.033]],34)
  lens(head,'lensSeal',.17);lens(head,'visor',0)
  for(const sign of [-1,1]){
    box(head,'case',[sign*.097,1.628,-.019],[.020,.027,.036])
    box(head,'harness',[sign*.107,1.628,-.018],[.006,.013,.019])
  }
  // Structured parachute rig with contained sidewall, shoulder-contoured
  // cap, shingled closing flaps and curved continuous piping.
  loft(body,'harness',[[0,1.025,.115,.052,.019],[0,1.047,.132,.098,.034],
   [0,1.082,.143,.116,.046],[0,1.139,.148,.125,.051],[0,1.210,.149,.126,.054],
   [0,1.267,.140,.120,.049],[0,1.310,.123,.112,.041],[0,1.341,.107,.086,.028],
   [0,1.349,.091,.057,.020]],24)
  loft(body,'reinforce',[[0,1.058,.168,.067,.010],[0,1.078,.181,.101,.013],
   [0,1.130,.191,.104,.015],[0,1.200,.194,.110,.014],[0,1.248,.185,.102,.015],
   [0,1.270,.177,.086,.011],[0,1.281,.161,.071,.009]],22)
  for(const side of [-1,1]){
    ribbon(body,'harness',[[side*.080,1.278,.162],[side*.092,1.247,.186],
      [side*.103,1.199,.192],[side*.103,1.137,.188],[side*.089,1.091,.175],[side*.068,1.077,.167]],.0034)
  }
  webbing(body,'web',[[-.079,1.226,.198],[-.059,1.206,.208],[0,1.186,.211],[.062,1.207,.206],[.078,1.227,.196]],.0047)
  webbing(body,'reinforce',[[-.017,1.106,.201],[.019,1.107,.201]],.010)
  box(body,'light',[.029,1.11,.199],[.013,.011,.006])
  webbing(body,'harness',[[-.155,1.020,-.068],[-.10,1.018,-.094],[0,1.017,-.103],[.10,1.016,-.094],[.155,1.02,-.068]],.020)
  box(body,'case',[0,1.019,-.108],[.045,.030,.012])
  box(body,'rubber',[0,1.019,-.116],[.028,.014,.004])
  webbing(body,'reinforce',[[0,.935,-.077],[0,1.07,-.096],[0,1.22,-.115],[0,1.32,-.092],[0,1.412,-.054]],.006)
  ribbon(body,'web',[[.010,.983,-.078],[.010,1.083,-.098],[.010,1.22,-.115],[.010,1.33,-.093]],.0024)
  box(body,'case',[.003,1.315,-.097],[.011,.021,.010])
  for(const side of [-1,1]){
    const N=side<0?'L':'R'
    const P=(x,y,z)=>[side*x,y,z],row=(x,y,z,a,b)=>[...P(x,y,z),a,b]
    const arm=joint('Arm_'+N,P(.180,1.340,.028)),leg=joint('Leg_'+N,P(.103,.847,.021))
    rig.arms.push(arm);rig.legs.push(leg)
    panel('ArmMembrane_'+N,[[P(.177,1.345,.025),null],[P(.649,1.066,.054),arm],[P(.196,.438,.035),leg]])
    loft(arm.inner,'shell',[row(.096,1.322,.005,.043,.051),row(.134,1.325,.008,.051,.056),
      row(.172,1.329,.014,.060,.062),row(.206,1.331,.021,.066,.068),
      row(.235,1.329,.025,.072,.072),row(.267,1.317,.030,.076,.073),row(.328,1.288,.032,.072,.066),
      row(.382,1.257,.039,.065,.058),[...row(.413,1.231,.052,.060,.055),.060],
      [...row(.437,1.212,.055,.056,.052),-.036],[...row(.454,1.201,.052,.061,.052),.048],
      row(.492,1.170,.043,.065,.050),row(.535,1.130,.029,.057,.048),row(.591,1.094,.008,.045,.039),
      [...row(.626,1.073,-.004,.034,.031),.028],row(.651,1.057,-.012,.031,.029)],22)
    cuff(arm.inner,'harness',P(.626,1.074,-.007),P(.653,1.056,-.015),.034,.031,16)
    loft(arm.inner,'rubber',[row(.650,1.058,-.015,.031,.030),row(.675,1.041,-.021,.034,.029),
      row(.702,1.025,-.025,.035,.025),row(.708,1.016,-.026,.032,.022)],18)
    for(let finger=0;finger<4;finger++){
      const dy=(finger-1.6)*.012
      cuff(arm.inner,'rubber',P(.696,1.020+dy,-.027+dy*.3),P(.719-finger*.002,1.012+dy,-.034+dy*.3),.011,.010,8)
      egg(arm.inner,'rubber',P(.719-finger*.002,1.012+dy,-.043+dy*.3),[.010,.009,.011],9,5)
    }
    cuff(arm.inner,'rubber',P(.67,1.047,-.031),P(.679,1.061,-.045),.016,.013,8)

    loft(leg.inner,'shell',[row(.091,.868,.019,.083,.086),row(.107,.829,.021,.098,.099),
      row(.122,.764,.027,.101,.091),row(.143,.708,.026,.094,.092),row(.156,.646,.020,.091,.086),
      row(.173,.572,.016,.083,.080),[...row(.191,.522,.012,.077,.074),.05],
      [...row(.197,.486,.017,.073,.070),-.032],[...row(.204,.450,.027,.075,.068),.036],
      row(.216,.404,.040,.073,.066),row(.231,.348,.044,.072,.066),row(.248,.292,.048,.067,.063),
      row(.263,.239,.041,.059,.058),[...row(.278,.197,.031,.056,.055),.052],
      [...row(.291,.153,.023,.054,.051),-.047],row(.305,.107,.019,.052,.050)],24)
    ribbon(leg.inner,'reinforce',[P(.169,.555,-.059),P(.178,.528,-.059),P(.189,.509,-.058)],.0026)
    loft(leg.inner,'harness',[row(.313,.011,-.039,.063,.115),row(.312,.027,-.039,.071,.125),
      row(.312,.044,-.039,.069,.124),row(.311,.062,-.029,.063,.111),row(.31,.083,-.009,.061,.088),
      row(.307,.118,.021,.055,.063),row(.302,.153,.022,.051,.050)],22)
    webbing(leg.inner,'case',[P(.259,.064,-.100),P(.289,.073,-.107),P(.317,.077,-.108),P(.356,.062,-.091)],.006)
    webbing(leg.inner,'case',[P(.268,.071,-.076),P(.296,.080,-.082),P(.326,.083,-.080),P(.352,.069,-.072)],.005)
    webbing(leg.inner,'web',[P(.149,.737,-.052),P(.186,.608,-.057),P(.232,.395,-.022),P(.286,.203,-.017)],.004)
    webbing(body,'harness',[P(.086,1.388,-.057),P(.110,1.359,-.069),P(.129,1.322,-.080),P(.136,1.285,-.092),P(.133,1.244,-.102),P(.115,1.170,-.103),P(.135,1.040,-.072)],.020)
    webbing(body,'harness',[P(.093,1.374,.090),P(.104,1.351,.107),P(.111,1.315,.115),P(.116,1.259,.120),P(.121,1.190,.117),P(.118,1.112,.112)],.020)
    // Short tapered shoulder relief and the small, covered handle.
    webbing(body,'reinforce',[P(.066,1.391,-.053),P(.084,1.363,-.075),P(.088,1.316,-.096)],.005)
    box(body,'case',P(.133,1.241,-.111),[.034,.036,.012])
    box(body,'rubber',P(.133,1.241,-.120),[.024,.021,.005])
    webbing(body,'harness',[P(.151,1.017,-.072),P(.147,.951,-.073),P(.119,.891,-.082),P(.136,.844,-.066)],.022)
    webbing(leg.inner,'harness',[P(.137,.848,-.077),P(.161,.826,-.065),P(.188,.812,-.034),P(.204,.810,.016),P(.199,.821,.052)],.022)
    for(const [x,y,r] of [[.258,.267,.070],[.242,.336,.075]])cuff(leg.inner,'harness',P(x,y,.040),P(x,y+.018,.039),r,r,14)

    const pod=new T.Group();pod.name='Booster_'+N
    pod.position.set(side*.368,.276,.043)
    pod.rotation.x=Math.PI/2 // Neutral standing prop; points down the flight line when prone.
    leg.inner.add(pod)
    const barrel=(key,z0,z1,r0,r1,n=14)=>cuff(pod,key,[0,0,z0],[0,0,z1],r0,r1,n)
    barrel('case',-.123,-.089,.026,.048)
    barrel('ceramic',-.089,.072,.048,.048)
    barrel('case',.072,.107,.048,.055)
    barrel('rubber',-.045,-.036,.048,.049)
    barrel('harness',.054,.063,.048,.049)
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
  root.userData={fit:'Original topology; private anatomical proportions used as scale-only reference',forward:[0,0,-1],up:[0,1,0],eye:[0,1.615,-.119],waist:[0,.90,0],
    boostAxis:[0,1,0],kind:'Cloudsurf original fictional game asset'}
  rigs.set(root,rig)
  updateCloudsurfFlyer(root)
  return root
}

const rigs=new WeakMap()
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
// Purely cosmetic input, no flight integration or draw calls. Only 1,155 mesh
// positions change; the shell, equipment and appendages remain rigid meshes.
export function updateCloudsurfFlyer(root,{seconds=0,pitch=0,bank=0,strafe=0,gust=0,boosting=false,airborne=true,wingTuck=0,wingFlare=0}={}){
  const rig=rigs.get(root)
  if(!rig)return root
  const q=clamp(gust/5,0,1),time=seconds,flow=airborne?1:0
  const tuck=flow*clamp(wingTuck,0,1),flare=flow*(1-tuck)*clamp(wingFlare,0,1)
  for(let i=0;i<2;i++){
    const side=i===0?-1:1,arm=rig.arms[i],leg=rig.legs[i]
    const noise=Math.sin(time*9.6+side)*.048*q
    arm.outer.rotation.set(flow*(-pitch*.18+noise+side*.021)+.21*tuck-.14*flare,
      flow*(side*pitch*.065-strafe*.045)+side*.29*tuck,
      side*(.347-.94*tuck+.165*flare)+flow*(side*.025*Math.sin(time*5.6)+bank*.108+noise))
    leg.outer.rotation.set(flow*(pitch*.13+noise*.4)+.13*tuck-.075*flare,
      flow*(side*.036+strafe*.04)+side*.08*tuck,
      flow*(bank*.056+noise*.7)+side*(-.11*tuck+.13*flare))
  }
  for(const {mesh,coords,anchors,temp,wing} of rig.panels){
    for(let j=0;j<3;j++){
      const [base,limb]=anchors[j],t=temp[j];t.set(...base)
      if(limb)t.sub(limb.pivot).applyQuaternion(limb.outer.quaternion).add(limb.pivot)
    }
    const pos=mesh.geometry.attributes.position
    for(let j=0;j<coords.length;j++){
      const [i,u,v,pillow,seam]=coords[j],a=temp[0],b=temp[1],c=temp[2],shape=27*i*u*v
      // More pressure across the cell body, almost no motion near the
      // pinched rib/hem. Motion is strongest in the final third of span.
      const slack=.35+.65*Math.max(0,1-i*2)
      const flutter=flow*shape*slack*(.004+q*.013+(boosting ? .007 : 0))*Math.sin(time*(boosting?22:14)+u*9-v*7)
      // Scallop the long trailing edge, exact at wrist and knee pins.
      const taper=wing?4*u*v*(u+v)*(.124+.044*tuck-.034*flare):0
      pos.setXYZ(j,a.x*i+b.x*u+c.x*v-Math.sign(b.x)*taper,a.y*i+b.y*u+c.y*v+.28*taper,
        a.z*i+b.z*u+c.z*v+
        shape*((.035+(wing ? .039 : .023)*pillow)*(1-.77*tuck+.28*flare)+
        ((.0026+.0024*Math.exp(-seam*8))+.009*tuck)*Math.cos(34*v+26*u))+flutter*(1+.27*tuck-.36*flare))
    }
    pos.needsUpdate=true;mesh.geometry.computeVertexNormals()
    if(!mesh.geometry.boundingBox){mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere()}
  }
  return root
}

