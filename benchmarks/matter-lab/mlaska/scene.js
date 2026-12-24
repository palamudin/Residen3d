// Right handed world in metres. x follows the public beach from the terrace to the jetty.
// The shoreline knots follow the supplied aerial views. Underwater relief is inferred.
const {sin,cos,sqrt,hypot,atan2,abs,PI,max,min,floor,exp,pow}=Math
const mix=(a,b,t)=>a+(b-a)*t,sat=t=>min(1,max(0,t)),smooth=(a,b,x)=>{let u=sat((x-a)/(b-a));return u*u*(3-2*u)}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{let d=hypot(...a)||1;return a.map(v=>v/d)},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>a.map((x,i)=>x-b[i]),plus=(a,b,t=1)=>a.map((x,i)=>x+t*b[i])
const rnd=random(218),rr=(a,b)=>mix(a,b,rnd()),tau=PI*2,up=[0,1,0]
function hash(x,z){let h=(Math.imul(x,73856093)^Math.imul(z,19349663));h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;return (h>>>0)/4294967296}
function noise(x,z){let i=floor(x),j=floor(z),a=smooth(0,1,x-i),b=smooth(0,1,z-j);return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b)}
const outline=[[-1600,-270],[-420,-197],[-245,-162],[-198,-146],[-180,-168],[-147,-154],[-124,-143],[-105,-118],[-90,-91],[-86,-69],[-79,-56],[-74,-46],[-66,-42],[-56,-43],[-50,-48],[-45,-56],[-42,-59],[-35,-59],[-30,-55],[-26,-49],[-23,-40],[-21,-31],[-20,-22],[-21,-15],[-19,-9],[-16,-4],[-12,-1.15],[-7,-.39],[0,0],[7,-.39],[12,-1.15],[17,-3.4],[22,-9],[28,-17],[33,-26],[37,-34],[43,-45],[44,-54],[48,-63],[52,-76],[58,-90],[66,-115],[71,-130],[80,-135],[91,-123],[95,-95],[97,-75],[105,-45],[118,-11],[140,15],[173,32],[240,26],[320,-30],[427,-48],[1500,8],[1500,1600],[-1600,1600]]
function shoreDist(x,z){
 let d=1e10,inside=false
 for(let i=0,j=outline.length-1;i<outline.length;j=i++){
  let a=outline[j],b=outline[i],u=x-a[0],v=z-a[1],dx=b[0]-a[0],dz=b[1]-a[1]
  let t=sat((u*dx+v*dz)/(dx*dx+dz*dz))
  d=min(d,(u-t*dx)**2+(v-t*dz)**2)
  if((a[1]>z)!=(b[1]>z)&&u<dx*v/dz)inside=!inside
 }
 return (inside?1:-1)*sqrt(d)
}
const bend=x=>.008*x*x
const walks=[[[-13,2.9],[-17,1],[-21,-5],[-23,-13],[-22,-22],[-24,-31],[-26,-40],[-29,-48],[-33,-54],[-38,-56],[-43,-55],[-48,-50]],[[12,3.7],[17,1],[23,-5],[30,-14],[35,-22],[41,-34],[45,-41],[47,-49]]]
function laneDist(x,z){
 let line=walks[x<0?0:1],d=100
 for(let i=1;i<line.length;i++){
 const [a,b]=line[i-1],[u,v]=line[i],dx=u-a,dz=v-b,t=sat(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz))
 d=min(d,(x-a-t*dx)**2+(z-b-t*dz)**2)
 }return sqrt(d)
}
// Compression lives on the surface in world metres. Sample the very same
// bed for plant roots, rock seats, the static GI volume and camera floor.
const trail=random(53725), impressions=[], steps=new Map()
for(const [x0,z0,dx,dz,count] of [[-5.57,7.29,.207,-.65,8],[4.65,3.07,.275,.59,10],[-18.2,-5.83,-.31,-.594,6]]){
 for(let j=0;j<count;j++){
  const side=j%2?-1:1, a=atan2(dx,dz)+side*(.091+.149*trail())
  const x=x0+j*dx+side*.109*cos(a)+.06*(trail()-.5)+.081*sin(j*1.13)
  const z=z0+j*dz-side*.109*sin(a)+.063*(trail()-.5)
  const data={x,z,side,cos:cos(a),sin:sin(a),weight:.76+.33*trail()}
  impressions.push(data)
  for(let i=floor(x-.26);i<=floor(x+.26);i++)for(let k=floor(z-.26);k<=floor(z+.26);k++){
   const key=i+4096*k
   if(!steps.has(key))steps.set(key,[])
   steps.get(key).push(data)
  }
 }
}
// Heel, asymmetric instep, forefoot and toe pads. Moist sand is pushed
// into a rim before settling. The impressions stay in the bed after baking.
function printDepth(x,z){
 const marks=steps.get(floor(x)+4096*floor(z))
 if(!marks)return 0
 let sum=0
 for(const s of marks){
  const u=((x-s.x)*s.cos-(z-s.z)*s.sin)*s.side,v=(x-s.x)*s.sin+(z-s.z)*s.cos
  if(abs(u)>.097||abs(v)>.193)continue
  const bowl=(a,b,w,h)=>((u-a)/w)**2+((v-b)/h)**2
  const heel=bowl(.003,-.084,.044,.058),ball=bowl(-.003,.051,.058,.054)
  const arch=bowl(.021,-.009,.024,.068)
  let d=min(heel,ball,arch)
  for(let i=0;i<5;i++){
   const r=.017-.00153*i
   d=min(d,bowl(-.039+.024*i,.125-.0029*i*i,r,1.22*r))
  }
  const edge=sqrt(d)
  const squeeze=.021*(1.-smooth(.41,1.13,edge))*(.83+.19*smooth(.16,.93,abs(v*11)))
  const berm=.0076*exp(-((edge-1.27)**2)/.089)
  sum+=s.weight*(berm-squeeze)
 }
 return sum
}
function bedRelief(x,z,d){
 if(d< -1.65||d>20||abs(x)>63||z< -61||z>24)return 0
 const u=z+bend(x)
 const local=1.-smooth(12,17,abs(x))
 const damp=smooth(.94,3.21,u)*local+(1-local)*smooth(-1.45,.17,d)
 if(damp<.0001)return 0
 const fines=noise(8.24*x+31.2,z*8.24)
 const chip=noise(3.5*x-5.2,3.5*z)
 const slab=noise(1.74*x,.95*z-5)
 const corrugation=(.013*(fines-.5)+.048*(chip-.5)+.071*(slab-.5))
 const chalk=(1.-local)*smooth(.28,.73,noise(x*1.53,z*1.53))*smooth(2.7,1.4,d)
 const plate=chalk*(.037*(chip-.5)+.117*smooth(.39,.52,slab))
 // Ruts in the loose approach to the beach. Dense soil near paving carries
 // little of the depression. Positive shoulders account for displaced sand.
 let rut=0
 if(z>6&&z<14&&abs(x)<13){
  const r=abs(abs(z-9.32+.067*x-.2*sin(.59*x))-.647)
  const wheel=.017*exp(-((r-.137)**2)/.00185)-.037*exp(-((r/.096)**4))
  rut=wheel*smooth(5.9,8,z)*smooth(12,8,abs(x))*(.37+.81*chip)
 }
 return damp*(corrugation+plate+rut+printDepth(x,z))*smooth(20,14,d)*smooth(63,53,abs(x))*smooth(-61,-50,z)
}

function terrain(x,z,d=shoreDist(x,z)){
 const far=hypot(x,z+40),u=z+bend(x),a=x/24*tau
 let f=noise(.031*x,.031*z),g=noise(.115*x,.115*z),n=noise(.52*x,.52*z)
 let jagged=smooth(13,24,abs(x))
 let coast=d+jagged*(1.5*(g-.5)+.43*(n-.5))
 let rugged=smooth(45,93,far),steep=mix(.23,.56,rugged)
 let hill=(.37+.63*noise(x*.009,z*.009))*(.8+.2*f)
 let y=coast<0?max(-24,coast*(.075+.06*rugged)*(1+.58*f)+min(0,coast+48)*.086):min(1.56+1.2*rugged,steep*coast)
 y+=max(0,coast-6)*smooth(4,23,coast)*(.075+.44*rugged)*hill
 y+=smooth(5,49,d)*(4.5*f+1.6*g+.76*n-1)*(.25+.75*rugged)
 y+=smooth(0,4,d)*rugged*1.4*g
 y+=smooth(25,78,-z)*smooth(98,72,x)*smooth(38,71,x)*max(0,min(1,coast*.12))*7
 y+=.18*(n-.5)*smooth(0,3,abs(d))
 if(abs(x)<19&&u>-14&&u<15){
   const shoal=.023*sin(a+.42*u)+.014*sin(3*a+.87*u)+.0045*sin(6*a-2.8*u)+.002*sin(9*a+5*u)
   let v=max(-.38,u*.125+shoal*sat((u+4.8)/1.1))+.085*min(0,u+5)
   const ca=(x*2.5+256)%256,cb=(u+14)*5,at=(i,j)=>relief[(i%256)*160+min(159,max(0,j))]*.0005
   const j=floor(cb),i=floor(ca),sand=mix(mix(at(i,j),at(i+1,j),ca-i),mix(at(i,j+1),at(i+1,j+1),ca-i),cb-j)
   y=mix(y,v+sand*.56*smooth(2,5,abs(u)),(1-smooth(12,18,abs(x)))*smooth(-14,-6,u)*(1-smooth(7,14,u)))
 }
 if(abs(x)>9&&abs(x)<54&&z<10&&z>-61){
   let ld=laneDist(x,z)
   y=mix(y,min(y,.59+.4*max(0,ld-1.55)),1-smooth(2.9,4,ld))
 }
 if(z>0&&z<30&&abs(x)<21)y+=.049*(noise(x*1.22,z*1.22)-.5)*smooth(.1,3,z)
 // Confine growth beyond the planted island. Eliminate tall triangular
 // spikes where the coarse outer grid used to amplify the high frequencies.
 if(far>221&&d>0){
   let h=smooth(221,347,far)
   let ridge=(.175+.076*noise(.004*x,.004*z))*d+6*f+1.6*g
   y=mix(y,min(y, ridge),h)
 }
 return y+bedRelief(x,z,d)
}
// Contact in the first few centimetres above the soil. Reproduce the
// radial offsets in blade.wgsl. Nearby roots progressively close the
// remaining gaps, without painting black dots at overlapping tufts.
function rootDensity(plants){
 const px=typeof ML_PHONE!=='undefined'&&ML_PHONE?32:64
 const w=64*px,h=32*px,field=new Uint8Array(w*h)
 for(let i=0;i<plants.length;i+=8){
  const species=floor(plants[i+7])
  if(species>2)continue
  const x=px*(plants[i]+32)-.5,z=px*(plants[i+2]+8)-.5
  if(x<12||x>=w-12||z<12||z>=h-12)continue
  const size=plants[i+3],n=[5,3,1][species]
  const radius=(2.17+size*4.6+(species===1?.51:0))*px/64
  const alpha=(species===1?.39:.29)*(.61+.39*sat(plants[i+4]*5))
  for(let k=0;k<n;k++){
   const angle=plants[i+6]*6.283185+k*2.39996
   const r=species===2?0:px*size*(.038+.053*k)
   const a=x+r*cos(angle),b=z+r*sin(angle)
   for(let v=Math.ceil(b-radius);v<=b+radius;v++)for(let u=Math.ceil(a-radius);u<=a+radius;u++){
    const q=max(0,1-((u-a)**2+(v-b)**2)/(radius*radius))
    const at=v*w+u
    field[at]+=Math.round((255-field[at])*q*q*alpha)
   }
  }
 }
 return field
}
const shots=[
 ['Velika Mlaska',[65,58,-118],[-7,0,-35],.87],
 ['Shingle',[6.9,1.13,.88],[-6,.22,-5.3],.93],
 ['Camp shade',[-7.5,3.39,14.4],[6,1.2,-19],1.06],
 ['Breakwater',[27,2.6,-57.5],[-10,2.5,-6],.76],
 ['Mala Mlaska',[-55,16,-86],[-67,1,-43],.88],
 ['Counterflow',[2.65,.51,-.68],[-3.6,.15,-1.82],.8],
 ['Overhead',[0,94,-36],[0,0,-36.21],1.02],
 ['Afterglow',[7,1.6,-69],[-72,12,-87],.93],
 ['Rock garden',[21.2,-2.11,-85.4],[25.1,-1.82,-81.24],1.19],
 ['Swash',[2.44,.296,.933],[.63,.079,-.085],.916],
 ['Shallows',[-10,10.5,-9.2],[-10,0,-9.24],.99],
 ['Quay',[-19.86,1.13,-16.2],[-20.72,-1.78,-27.6],.93],
 ['Footfalls',[-4.36,1.642,5.79],[-4.83,.68,4.69],.94],
 ['Bark',[-11.32,2.38,10.15],[-11.624,2.73,7.908],.84],
 ['Foam',[1.54,.79,-1.04],[1.33,.05,-1.46],.84],
 ['Rock wake',[-.96,1.31,-.60],[-1.,.04,-1.21],.879],
 ['Windward',[8.32,4.2,-56.35],[-18.,7.1,7.7],.391],
 ['Tufts',[-7.13,2.12,11.66],[-6.62,1.60,10.12],.88],
 ['Impact',[.44,.83,2.25],[0,.096,.77],.85],
 ['Curl',[0,.28,.27],[0,.127,-.496],.63]
]
function camera(eye,dir,fov,aspect,t,W,H,exposure=1,mirror=false){
 let F=norm(dir),R=norm(cross(F,up)),U=cross(R,F)
 if(mirror){eye=[eye[0],-eye[1],eye[2]];for(let v of [F,R,U])v[1]*=-1}
 let f=1/Math.tan(fov/2),near=.038,far=4800,d=far/(far-near)
 const vp=new Float32Array(16)
 for(let i=0;i<4;i++){
   let val=v=>i<3?v[i]:-dot(eye,v)
   vp.set([val(R)*f/aspect,val(U)*f,val(F)*d-(i===3?near*d:0),val(F)],4*i)
 }
 return new Float32Array([...vp,...eye,t,...R,aspect/f,...U,1/f,...F,+mirror,W,H,exposure,fov])
}
function scene(){
const phone=typeof ML_PHONE!=='undefined'&&ML_PHONE
let pts=phone?new Float32Array(12*180000):[],vertexEnd=0
// Avoid a second copy of each mobile stream during transfer. The estimates
// are initial capacities. Extra instances can grow independently.
function stream(size,Type=Float32Array){
 if(!phone)return []
 let data=new Type(size)
 return {
   length:0,
   push(...a){
     if(this.length+a.length>data.length){
       const larger=new Type(data.length+Math.max(16384,a.length))
       larger.set(data);data=larger
     }
     data.set(a,this.length);this.length+=a.length
   },
   view(){return data.subarray(0,this.length)}
 }
}
const finish=(a,Type=Float32Array)=>phone?a.view():new Type(a)
const indices=stream(612000,Uint32Array),water=stream(92000),wi=stream(132000,Uint32Array)
const leaves=stream(144000),grasses=stream(248000),rocks=Array.from({length:24},()=>[])
// Write the largest stream straight into a compact buffer on small devices.
// The desktop build keeps double precision for its terrain bake.
const vert=(p,n,col,kind=0,uv=[0,0])=>{
 const i=vertexEnd/12
 if(phone){
   if(vertexEnd+12>pts.length){
     const more=new Float32Array(pts.length+12*32768)
     more.set(pts);pts=more
   }
   pts.set(p,vertexEnd);pts.set(n,vertexEnd+3);pts.set(col,vertexEnd+6)
   pts[vertexEnd+9]=kind;pts[vertexEnd+10]=uv[0];pts[vertexEnd+11]=uv[1]
 }else pts.push(...p,...n,...col,kind,...uv)
 vertexEnd+=12
 return i
}
const tri=(a,b,c,d)=>indices.push(a,b,c,c,b,d)
function quad(a,b,c,d,col,kind=1){
 let n=norm(cross(sub(b,a),sub(c,a)));let i=vert(a,n,col,kind)
 vert(b,n,col,kind);vert(c,n,col,kind);vert(d,n,col,kind);tri(i,i+1,i+2,i+3)
}
function block(x,y,z,w,h,l,col,yaw=0,k=1){
 const P=(a,b,c)=>[x+.5*(a*w*cos(yaw)-c*l*sin(yaw)),y+.5*b*h,z+.5*(a*w*sin(yaw)+c*l*cos(yaw))]
 for(const m of [-1,1]){
 quad(P(-m,m,-1),P(-m,m,1),P(m,m,-1),P(m,m,1),col,k)
 quad(P(m,-1,-m),P(m,1,-m),P(m,-1,m),P(m,1,m),col,k)
 quad(P(-m,-1,m),P(m,-1,m),P(-m,1,m),P(m,1,m),col,k)
 }
}
let wood=[],rootY=0
function limb(a,b,r,s,c,k=1,N=5,main=false){
 // Keep the skin for shadow/GI baking. Replace the main woody stems in
 // the eye and mirror passes with the same endpoints and tapered radii.
 if(phone){
   if(k===4&&!main&&max(r,s)<.028)return
   N=min(N,k===4?(main?5:3):k===3.1?3:6)
 }
 const stem=k===4&&(main||max(r,s)>=.033)
 if(stem)wood.push(...a,r,...b,s,rootY,+main,0,0)
 let n=norm(sub(b,a)),e=norm(cross(n,abs(n[1])<.85?up:[1,0,0])),f=cross(n,e)
 // Cap the backup skin, including fine twigs, and overlap rings at bends.
 const start=vertexEnd/12
 if(k===4){a=plus(a,n,-r*.21);b=plus(b,n,s*.21)}
 for(let j=0;j<=N;j++){
  let ang=tau*j/N,v=plus(e.map(x=>x*cos(ang)),f,sin(ang))
  let i=vert(plus(a,v,r),v,c,k);vert(plus(b,v,s),v,c,k)
  if(stem)pts[12*i+11]=pts[12*i+23]=1
  if(k===4&&j>1&&j<N)indices.push(start,i,i-2,start+1,i-1,i+1)
  if(j)tri(i-2,i-1,i,i+1)
 }
}
function grid(ax,az,sea=false,local=false){
 let start=sea?water.length/4:vertexEnd/12
 for(let j=0;j<az.length;j++)for(let i=0;i<ax.length;i++){
   let x=ax[i],u=az[j],z=local?u-bend(x)*(1-smooth(12,19,abs(x))):u
   let k=start+j*ax.length+i
   let d=shoreDist(x,z),h=terrain(x,z,d)
   if(sea)water.push(x,h,z,d)
   else vert([x,h,z],[0,1,0],[d,smooth(8,20,abs(x)),0],0)
   if(i*j){
    let a=k-ax.length-1
    if(sea){
      if(!local||abs(x-.0001)>12.00001||u<=-4.7999||u>6.681)wi.push(a,k-1,a+1,a+1,k-1,k)
    }else tri(a,k-1,a+1,k)
   }
 }
}
const axis=(...spans)=>{let out=[spans.shift()];for(let [end,step] of spans){let x=out.at(-1),n=Math.ceil((end-x)/step);for(let i=1;i<=n;i++)out.push(mix(x,end,i/n))}return out}
// The base grid stays unchanged offshore. Refine the walkable band locally.
// Bridge the inner row to the same coarse edge on both sides of every cell.
function solidGrid(ax,az){
 const w=ax.length,h=az.length,extra=new Uint8Array(w*h)
 let start=vertexEnd/12
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const x=ax[i],z=az[j],d=shoreDist(x,z)
   vert([x,terrain(x,z,d),z],[0,1,0],[d,smooth(8,20,abs(x)),printDepth(x,z)],0)
   if(i>=w-1||j>=h-1||abs(x)>63||z< -59||z>20||d< -2.7||d>19)continue
   const span=max(ax[i+1]-x,az[j+1]-z)
   const nearQuay=abs(x)>14&&d<3.3&&z> -51
   let n=nearQuay?(x< -16&&x> -25&&z> -28?10:3):d>2&&d<13&&abs(x)<15?3:1
   if(d<.87&&abs(x)<13)n=1
   // Finer cells around toes, rims and the tread shoulders.
   const stamps=steps.get(floor(x)+floor(z)*4096)
   if(stamps||d>1.9&&d<8.5&&abs(x)<8||nearQuay&&x> -24&&x< -16&&z> -12){
    const cx=(ax[i+1]+x)*.5,cz=(az[j+1]+z)*.5
    for(const a of impressions){
     if(abs(cx-a.x)>.21+(ax[i+1]-x)*.5||abs(cz-a.z)>.21+(az[j+1]-z)*.5)continue
     n=Math.min(44,Math.ceil(span/.0115));break
    }
   }
   // Retain the impression and quay boundaries but budget their fine detail
   // in metres. The same edge stitcher handles both neighbourhoods.
   extra[i+j*w]=phone?(n>10?min(9,Math.ceil(span/.043)):nearQuay?min(2,n):1):n
 }
 const kMax=45,table=new Int32Array(kMax*kMax)
 for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){
   const cell=i+j*w,a=start+cell,n=extra[cell]||1
   if(n===1){tri(a,a+w,a+1,a+w+1);continue}
   const count=cell=>min(n,extra[cell]||1)
   const top=count(cell-w),bottom=count(cell+w),left=count(cell-1),right=count(cell+1)

   const point=(fx,fz)=>{
    const x=mix(ax[i],ax[i+1],fx),z=mix(az[j],az[j+1],fz),d=shoreDist(x,z)
    return vert([x,terrain(x,z,d),z],[0,1,0],[d,smooth(8,20,abs(x)),printDepth(x,z)],0)
   }
   for(let v=1;v<n;v++)for(let u=1;u<n;u++){
    const k=u+kMax*v
    table[k]=point(u/n,v/n)
    if(u>1&&v>1)tri(table[k-kMax-1],table[k-1],table[k-kMax],table[k])
   }
   function stitch(size,side,start,end,first,step){
    let u=0,v=1,last=start
    while(u<size||v<n-1){
      const inner=table[first+(v-1)*step]
      if(u<size&&(v===n-1||(2*u+1)*n<=size*(2*v+1))){
        const t=++u/size
        const next=u===size?end:side===0?point(t,0):side===1?point(1,t):side===2?point((size-u)/size,1):point(0,(size-u)/size)
        indices.push(last,inner,next)
        last=next
      }else{
        indices.push(last,inner,table[first+v*step])
        v++
      }
    }
   }
   stitch(top,0,a,a+1,1+kMax,1)
   stitch(right,1,a+1,a+w+1,n-1+kMax,kMax)
   stitch(bottom,2,a+w+1,a+w,(n-1)*(1+kMax),-1)
   stitch(left,3,a+w,a,1+(n-1)*kMax,-kMax)
 }
}
// Keep the bay lip and the solver seam in world space. Only coarsen
// sampling away from the wet contact band and the camp path.
if(phone)solidGrid(axis(-1260,[-190,56],[-62,6],[-16,1.5],[-12,.47],[12,.36],[16,.47],[65,1.7],[156,6],[1230,56]),
                   axis(-370,[-149,23],[-67,4],[-10,1.8],[-4,.58],[3,.16],[11,.33],[26,1.5],[126,5],[870,36]))
else solidGrid(axis(-1260,[-190,12],[-62,1.6],[-16,.6],[16,.22],[65,.65],[156,1.6],[1230,13]),axis(-370,[-149,5],[-67,1],[-10,.65],[8,.113],[26,.46],[126,1.6],[870,9]))
const soilEnd=vertexEnd
if(phone)grid(axis(-1750,[-175,65],[-72,6],[-20,2.5],[-12,1.],[12,.75],[20,1.],[74,2.5],[195,6],[1850,65]),
              axis(-2400,[-159,72],[-66,6],[-12,2],[-4.8,.9],[6.68,.82],[34,2.3],[120,7]),true,true)
else grid(axis(-1750,[-175,14],[-72,1.6],[-20,.75],[-12,.3],[12,.3],[20,.3],[74,.8],[195,2],[1850,15]),axis(-2400,[-159,20],[-66,2.1],[-12,.84],[-4.8,.39],[6.68,.33],[34,.6],[120,3]),true,true)
const shoreIndices=indices.length
// A chain of foreshortened karst spurs across the channel. Lower slopes
// project towards the sea. Independent gullies cross-cut the limestone.
for(let i=0;i<442;i++)rnd() // preserve the campsite's seeded layout
for(let layer=0;layer<3;layer++){
 const rows=phone?8:20, columns=phone?216:650
 for(let i=0;i<=columns;i++){
  const x=(i-columns/2)*(phone?6630/columns:10.2)
  const ridge=layer*3.85+4.7
  const crag=(x,s)=>1-abs(2*noise(x/s,ridge+s)-1)
  const top=36+layer*73+noise(x*.0027,ridge)*77+crag(x,127)*29+crag(x,53)*11+crag(x,12)*6
  for(let j=0;j<=rows;j++){
   const q=j/rows
   const u=x+(1-q)*(sin(x*.004)*84+31*noise(x*.016,ridge))
   const flank=crag(u,192)*84+crag(u,80)*29+crag(u,37)*16+crag(u,17)*5
   const z=-1050-470*layer-145*noise(x*.0014,ridge+3)+(1-q)*(211+flank)+flank*.41
   const y=-8+(top+7)*q+sin(q*PI)*(flank*.27-20)+4*noise(u*.043,q*17)
   let k=vert([x,y,z],[0,1,0],[q,layer,flank/124],6)
   if(i&&j)tri(k-rows-2,k-rows-1,k-1,k)
  }
 }
}
const ivory=[.87,.85,.77],chalk=[.95,.945,.902],dark=[.12,.16,.165],timber=[.39,.277,.166],blue=[.12,.29,.388],red=[.64,.235,.103],iron=[.65,.69,.665]
// Once the coast is fitted, keep its random sequence stable across profiles.
// Tiny shingle uses the existing ray/ellipsoid shader on phones. A mesh
// stone costs 108 vertex invocations, an analytic stone costs four.
const finePages=phone?new Map():null
function pebble(x,y,z,r,k,material=0){
 const l=rr(.68,1.28),v=rr(.42,.82)
 const model=floor(rnd()*8),turn=rr(0,tau),grain=rr(.15,.94)
 if(phone){
   if(k===2&&r<.044){
     const u=floor(x/2)*2+1,w=floor(z/2)*2+1,key=u+128*w
     if(!finePages.has(key))finePages.set(key,{x:u,z:w,items:[]})
     finePages.get(key).items.push(x,y,z,r,l,v,turn,grain)
     return
   }
   if(k<2){
     // Retain the larger silhouette stones. A lower triangle tier covers
     // the outer shore where small overlapping rocks are subpixel.
     const inner=Math.abs(x)<36&&z> -44
     if(r<(inner?.30:.51)&&hash(floor(100*x),floor(100*z))>(inner?.64:.20))return
     if(!inner||r<.5)k=1
   }
 }
 rocks[k*8+model].push(x,y,z,r,l,v,turn,material+grain)
}
for(let i=0;i<34400;i++){
 let x=rr(-16,16),u=rr(-1.7,6.5),z=u-bend(x)
 let f=noise(x*.39,u*.75)
 if(rnd()>.095+.81*exp(-((u-1.65+1.4*(f-.5))**2)/1.2)+.23*f)continue
 let r=.012+.068*pow(rnd(),3);pebble(x,terrain(x,z)+r*.115,z,r,2,rnd()<.77?0:rnd()<.6?1:2)
}
for(let j=1;j<outline.length-3;j++){
 let [x,z]=outline[j-1],[u,v]=outline[j]
 if(abs(x)>190||abs(x)<14||abs(u)<14)continue
 const n=floor(hypot(u-x,v-z)*15)
 for(let i=0;i<n;i++){
  let t=rnd(),a=mix(x,u,t)+rr(-1.62,1.62),b=mix(z,v,t)+rr(-1.4,1.4)
  let r=rr(.17,.81)*(abs(a)>48?1.45:.88)
  pebble(a,terrain(a,b),b,r,i%2,rnd()<.93?0:1)
 }
}
const [walkL,walkR]=walks
// Material channels consumed by land() in render.wgsl.
const glass=1.1,metal=1.2,gel=1.3,oak=1.4,canvas=1.5,clay=1.6,plaster=1.7,lime=1.8,rubber=1.9
const tar=[.084,.094,.096],bronze=[.27,.23,.185],pane=[.108,.205,.22],navy=[.095,.20,.286],seaGreen=[.219,.332,.303]
const tint=(a,b)=>a.map(v=>v*b)
const frame=(x,y,z,a)=>{
 const c=cos(a),s=sin(a)
 const P=(u,h,v)=>[x+c*u-s*v,y+h,z+s*u+c*v]
 const B=(u,h,v,w,H,d,col,k=gel)=>block(...P(u,h,v),w,H,d,col,a,k)
 const Q=(a,b,c,d,col,k=gel)=>quad(P(...a),P(...b),P(...c),P(...d),col,k)
 const L=(a,b,r,col,k=metal,n=5,r2=r)=>limb(P(...a),P(...b),r,r2,col,k,n)
 function cap(points,color,k){
   let first=vertexEnd/12
   let t=points.map(a=>P(...a)),n=norm(cross(sub(t[1],t[0]),sub(t[2],t[0])))
   for(let v of t)vert(v,n,color,k)
   for(let j=1;j<t.length-1;j++)indices.push(first,first+j,first+j+1)
 }
 // Glossy rounded face. side 1/-1 faces Z, side 2/-2 faces X.
 function panel(u,h,v,w,H,r,side,col,k){
   let points=[]
   for(let j=0;j<4;j++)for(let i=0;i<3;i++){
    let t=PI*(j*.5+i*.25),dx=(j===0||j===3?1:-1)*(w/2-r)+cos(t)*r,dy=(j<2?1:-1)*(H/2-r)+sin(t)*r
    points.push([abs(side)===1?u+dx:u,h+dy,abs(side)===1?v:v+dx])
   }
   cap(side===-1||side===2?points.reverse():points,col,k)
 }
 return {P,B,Q,L,cap,panel}
}
// Quay caps in short, uneven limestone runs over a recessed toe.
function promenade(route,y,width,pier=false){
 for(let j=1;j<route.length;j++){
   let [x,z]=route[j-1],[u,v]=route[j],d=hypot(u-x,v-z),a=atan2(v-z,u-x)
   const {P,B,Q,L}=frame(x,y,z,a)
   B(d/2,-.91,0,d+.18,1.73,width-.04,[.434,.394,.327],lime)
   const cnt=Math.ceil(d/1.37),rows=max(1,Math.round(width/1.11)),span=width+.079
   function paving(cx,cz,w,b,h,seed){
     // The plan and height of the outer rim vary independently. Corners
     // are eased in plan, with occasional larger spalls along exposed lips.
     const random=i=>hash(seed,i+13*j)
     const honey=random(7),t=.92+.093*random(3)
     const color=tint([.76-.032*honey,.726-.043*honey,.658-.056*honey],t)
     if(phone){
       const l=cx-w*.5,r=cx+w*.5,t=cz-b*.5,f=cz+b*.5
       Q([l,h,t],[l,h,f],[r,h,t],[r,h,f],color,2)
       return
     }
     const ring=[],mid=vert(P(cx,h,cz),up,color,2)
     function rim(x,z,nx,nz,chip){
       const cut=.005+.004*random(ring.length+43)+chip
       const edge=[cx+x,h-cut*.82,cz+z]
       const top=[cx+x+cut*nx,h,cz+z+cut*nz]
       const toe=[cx+x,-.053,cz+z]
       ring.push({edge,top,toe,index:vert(P(...top),up,color,2)})
     }
     const hw=w*.5,hb=b*.5
     for(let side=0;side<4;side++){
       const dx=[0,1,0,-1][side],dz=[1,0,-1,0][side]
       const scale=dx?hw:hb
       const mark=(t,chip)=>rim(dx*t-dz*hw,dz*t+dx*hb,dz,-dx,chip)
       mark(-scale+.017,0)
       if(random(side+12)<.49){
         const centre=(random(21+side)-.5)*scale*1.26
         const bite=.009+.018*random(side+31)
         mark(centre-.068,0);mark(centre,bite);mark(centre+.045,.003)
       }
       mark(scale-.017,0)
     }
     for(let k=0;k<ring.length;k++){
       const m=ring[k],n=ring[(k+1)%ring.length]
       indices.push(mid,m.index,n.index)
       Q(m.toe,n.toe,m.edge,n.edge,color,2)
       Q(m.edge,n.edge,m.top,n.top,color,2)
     }
   }
   for(let i=0;i<cnt;i++){
     let dx=d/cnt,p=(i+.5)*dx
     // Warm recessed pointing, a few millimetres below each dressed edge.
     B(p,-.0025,0,dx-.0008,.078,span-.029,[.48,.446,.379],lime)
     for(let row=0;row<rows;row++){
       const seed=(x*32|0)+79*(z*32|0)+13*i+row
       const level=.054+.006*hash(seed,57)
       const centre=span*((row+.5)/rows-.5)
       paving(p,centre,dx-.011,span/rows-.010,level,seed)
     }
     for(let side of [-1,1]){
       let back=(width*.5-.004)*side
       for(let k=0;k<3;k++){
         let len=(.96+.03*hash(i+k,j))*dx,h=-.22-.318*k
         let c=tint([.61,.555,.472],.68+.43*hash(k*37+i,3*j))
         Q([p-len*.5,h-.15,back],[p+len*.5,h-.15,back],[p-len*.5,h+.15,back],[p+len*.5,h+.15,back],c,lime)
       }
     }
   }
   if(pier)for(let i=.55;i<d;i+=2.62)for(let s of [-1,1]){
      let v=s*(width*.5-.192)
      B(i,.089,v,.23,.06,.198,tar,metal)
      L([i,.11,v],[i,.233,v],.064,dark,metal,8)
      L([i-.153,.235,v],[i+.153,.235,v],.046,dark,metal,7)
      L([i,-.019,v+s*.24],[i,-.433,v+s*.24],.097,tar,rubber,8)
   }
 }
}
promenade(walkL,.78,2.05);promenade(walkR,.84,2.13)
promenade([[47,-49],[42,-50],[38,-55],[32,-58],[26,-58.5]],.65,3.6,true)
promenade([[39,-38],[33,-40],[30,-41]],.46,1.45,true)
promenade([[-23,-13],[-17,-14]],.62,2.1,true)
for(let i=0;i<5;i++)block(11.6-i*.36,.34-i*.086,4,.49,.85,2.7,ivory,0,lime)
// Whitewashed masonry, deep reveals, shutters and terracotta roofs.
function house(x,z,w,l,h,yaw,main=false){
 let y=terrain(x,z),U=w/2,V=l/2,e=main?.51:.33,R=l*.145
 const {B,L,Q,cap}=frame(x,y,z,yaw)
 B(0,-1.81,0,w+.21,4.18,l+.21,[.617,.562,.457],lime)
 B(0,h*.5+.115,0,w,h-.246,l,ivory,plaster)
 B(0,.36,0,w+.13,.104,l+.13,chalk,lime)
 for(let s of [-1,1]){
   cap([[s*U,h-.018,-V-.033],[s*U,h-.018,V+.033],[s*U,h+R,0]],ivory,plaster)
   Q([-U-e,h+R,0],[U+e,h+R,0],[-U-e,h,s*(V+e)],[U+e,h,s*(V+e)],red,clay)
   B(0,h-.037,s*(V+e),w+2*e,.123,.107,timber,oak)
   L([-U-e,h+.052,s*(V+e+.06)],[U+e,h+.052,s*(V+e+.06)],.071,bronze,metal,6)
   const count=phone?0:Math.ceil(w/(main?.18:.33))
   for(let i=0;i<count;i++){
    let u=(w+2*e)*((i+.5)/count-.5)
    L([u,h+R,-s*.009],[u,h-.005,s*(V+e+.038)],main?.059:.078,tint([.73,.305,.161],.8+.32*hash(i,17)),clay,4)
   }
   const rows=main?17:7
   for(let j=1;j<rows;j++){
     const b=j/rows,dy=h+R*(1-b)+.012
     Q([-U-e,dy,s*(V+e)*b],[U+e,dy,s*(V+e)*b],[-U-e,dy-.012,s*((V+e)*b+.054)],[U+e,dy-.012,s*((V+e)*b+.054)],[.45,.17,.1],clay)
   }
   let countW=main?5:phone?2:3
   for(let i=0;i<countW;i++){
    let u=(i-(countW-1)*.5)*(w-.61)/countW,t=s*(V+.018)
    B(u,1.73,t,1.204,1.65,.126,chalk,lime)
    B(u,1.72,t+.066*s,.986,1.44,.037,dark,oak)
    B(u,1.72,t+.096*s,.892,1.33,.045,pane,glass)
    B(u,1.72,t+.136*s,.045,1.403,.059,ivory,oak)
    B(u,1.03,t+.12*s,1.43,.1,.31,ivory,lime)
    for(let j of [-1,1]){
      let q=u+j*.793
      B(q,1.705,t+.09*s,.441,1.47,.087,seaGreen,oak)
      if(main&&!phone)for(let r=-4;r<=4;r++)B(q,1.705+r*.14,t+.14*s,.354,.038,.056,tint(seaGreen,.68),oak)
    }
   }
   let bays=main?8:phone?2:4,span=l*.81/bays
   for(let i=0;i<bays;i++){
    let v=(i+.5-bays*.5)*span
    B(s*(U+.041),1.728,v,.104,2.668,span-.038,tint(pane,.74+.37*hash(i,2)),glass)
    B(s*(U+.12),1.75,v-.5*span,.14,2.76,.092,timber,oak)
    B(s*(U+.146),1.94,v,.06,.047,span,bronze,metal)
   }
   B(s*(U+.114),3.13,0,.28,.18,l*.841,chalk,lime)
   for(let a of [-1,1])L([s*(U+e),h+R,0],[s*(U+e),h,a*(V+e)],.081,tint(timber,.84),oak,5)
 }
 L([-U-e,h+R+.048,0],[U+e,h+R+.048,0],.102,tint(red,1.12),clay,8)
 B(-U*.55,h+R+.13,.5,.61,1.48,.55,ivory,plaster)
 B(-U*.55,h+R+.82,.5,.79,.12,.71,red,clay)
 if(!main)return
 // The seaward restaurant loggia has a timber structure and scalloped pelmet.
 B(U+1.45,-.85,0,3.08,2.032,l*.92,[.646,.587,.477],lime)
 B(U+1.45,.22,0,3.08,.159,l*.945,ivory,lime)
 for(let i=0;i<=6;i++){
  let v=(i-3)*l*.15
  B(U+2.62,1.67,v,.13,2.87,.13,timber,oak)
  B(U+2.62,.56,v,.235,.58,.235,ivory,lime)
  L([U+2.62,2.44,v],[U+1.88,3.1,v],.066,timber,oak)
  L([U+.07,3.43,v],[U+2.96,2.98,v],.082,timber,oak)
 }
 for(let i=0;i<32;i++){
   let v=(i-16)*l*.0288,w=l*.0288
   let col=i%2?ivory:[.709,.647,.513]
   Q([U,3.53,v],[U,3.53,v+w],[U+3.07,3.042,v],[U+3.07,3.042,v+w],col,canvas)
   cap([[U+3.07,3.042,v],[U+3.07,3.042,v+w],[U+3.07,2.87,v+w],[U+3.07,2.807,v+w*.5],[U+3.07,2.87,v]],col,canvas)
 }
 for(let i=-2;i<=2;i++){
   let v=i*1.84
   B(U+1.63,1.06,v,.822,.063,.821,ivory,oak)
   B(U+1.63,.69,v,.08,.74,.08,iron,metal)
   for(let j of [-1,1]){
     B(U+1.63,.736,v+j*.556,.417,.05,.408,timber,oak)
     B(U+1.63,.91,v+j*.753,.425,.409,.055,seaGreen,oak)
     B(U+1.63,.52,v+j*.556,.086,.425,.105,bronze,metal)
   }
 }
}
house(-35,-34,14,12,3.86,.25,true);house(-51,-24,8,10,3.57,.53)
for(let j=0;j<7;j++)house(-54-j*4,6+j*6,6.5,5,3.27,.53)
// Touring pitches. Body panels are lofted around rounded shoulders. A sloping
// windshield, wheel assemblies, glazing seals and accessories define each rig.
const vans=[[-17,8,.21],[-25,1,-.15],[-29,-10,.22],[-31,-18,-.23],[-35,-46,.55],[17,8,-.42],[25,1,-.85],[31,-7,-.7],[37,-16,-1],[44,-29,-1.17],[51,-40,-1.2],[-68,-34,-.22]]
for(const [index,[x,z,a]] of vans.entries()){
 const pad=terrain(x,z),{P,B,Q,L,panel,cap}=frame(x,pad,z,a)
 const awning=rnd()<.5?ivory:navy
 const tone=[navy,[.385,.344,.292],[.324,.42,.45],[.486,.221,.161],seaGreen][index%5]
 const coat=tint([chalk,ivory,[.88,.9,.889]][index%3],.96+.046*hash(index,7))
 const H=2.54+.13*hash(index,6),R=2.86+hash(index,8)*.191
 function body(outline,half,paint){
   for(let j=0;j<outline.length;j++){
    const [u,h]=outline[j],[v,k]=outline[(j+1)%outline.length]
    Q([u,h,-half],[v,k,-half],[u,h,half],[v,k,half],paint,gel)
   }
   for(let s of [-1,1]){
    let contour=outline.map(([u,h])=>[u,h,s*half])
    cap(s<0?contour.reverse():contour,paint,gel)
   }
 }
 body([[-1.90,.443],[R-.087,.443],[R,.536],[R,H-.183],[R-.067,H-.063],[R-.187,H],[-1.69,H],[-1.849,H-.072],[-1.90,H-.227]],1.126,coat)
 body([[-3.53,.398],[-1.889,.398],[-1.889,2.145],[-2.548,2.145],[-2.89,1.996],[-3.414,1.207],[-3.55,.943]],1.05,coat)
 B(-2.711,.334,0,1.799,.233,2.059,dark,rubber)
 B(.321,.321,0,5.24,.196,1.74,tar,rubber)
 B(.48,.455,0,4.777,.22,2.234,tint(iron,.76),metal)
 if(index%3!==1){
   body([[-3.009,2.14],[-1.898,2.14],[-1.898,H-.037],[-2.686,H-.042],[-3.05,2.408],[-3.139,2.257]],1.103,coat)
 }
 Q([-3.438,1.223,-.981],[-3.438,1.223,.981],[-2.914,1.989,-.97],[-2.914,1.989,.97],pane,glass)
 for(let j=0;j<4;j++)B(-3.562,.526+j*.094,0,.056,.054,1.182,tar,rubber)
 B(-3.591,.506,0,.041,.104,.498,ivory)
 for(let s of [-1,1]){
   for(let u of [-2.594,1.782]){
     const [tx,,tz]=P(u,0,s*1.068)
     let h=.35+min(.07,terrain(tx,tz)-pad)
     let dz=s*1.197
     L([u,h,s*.949],[u,h,dz],.345,tar,rubber,18)
     panel(u,h,dz+.003*s,.69,.69,.344,s,tar,rubber)
     panel(u,h,dz+.014*s,.436,.436,.217,s,iron,metal)
     panel(u,h,dz+.026*s,.312,.312,.155,s,dark,metal)
     for(let j=0;j<6;j++){
       let t=j*PI/3
       L([u,h,dz+.031*s],[u+.172*cos(t),h+.172*sin(t),dz+.031*s],.022,iron,metal,4)
     }
     panel(u,h,dz+.059*s,.119,.119,.059,s,iron,metal)
     if(h<.335)B(u,.207,dz-s*.06,.57,.414,.141,tar,rubber)
   }
   panel(-2.376,1.148,s*1.056,.957,1.68,.127,s,tint(coat,.84),gel)
   panel(-2.376,1.148,s*1.064,.908,1.638,.109,s,coat,gel)
   cap([[-3.25,1.236,s*1.088],[-2.03,1.236,s*1.088],[-2.03,1.973,s*1.088],[-2.783,1.973,s*1.088]],pane,glass)
   L([-2.743,1.215,s*1.09],[-2.621,2.005,s*1.09],.022,tar,rubber)
   B(-2.171,1.093,s*1.089,.177,.048,.067,dark,rubber)
   L([-3.032,1.294,s*1.039],[-3.003,1.462,s*1.348],.03,tar,rubber)
   panel(-2.983,1.556,s*1.358,.185,.343,.056,s,tar,rubber)
   B(-3.547,.906,s*.801,.078,.19,.422,ivory,glass)
   B(-3.558,.806,s*.87,.051,.038,.22,[.887,.415,.067])
   for(let [u,w] of [[-1.076,1.184],[1.814,1.438]]){
     panel(u,1.719,s*1.143,w,.739,.112,s,tar,rubber)
     panel(u,1.722,s*1.154,w-.084,.661,.085,s,pane,glass)
     B(u,1.726,s*1.165,.034,.636,.03,iron,metal)
     if(hash(u*100,index)>.52) B(u,1.934,s*1.167,w-.18,.127,.017,tint(iron,.75))
   }
   panel(.248,1.408,s*1.138,.686,1.921,.098,s,dark,rubber)
   panel(.248,1.408,s*1.149,.64,1.88,.087,s,coat,gel)
   panel(.248,1.75,s*1.163,.307,.631,.107,s,pane,glass)
   B(.476,1.321,s*1.171,.059,.116,.045,tar)
   Q([-1.862,.821,s*1.174],[-1.862,.858,s*1.174],[R-.144,1.016,s*1.174],[R-.144,1.212,s*1.174],tone)
   Q([-1.86,.766,s*1.17],[-1.86,.8,s*1.17],[R-.144,.871,s*1.17],[R-.144,.968,s*1.17],tint(iron,.84))
   B(.46,H-.124,s*1.131,4.514,.064,.049,iron,metal)
   for(let j=0;j<4;j++)B(-1.524,.939+.053*j,s*1.152,.438,.028,.057,tint(iron,.66),metal)
   panel(R+.022,.928,s*.975,.182,.729,.08,2,dark,rubber)
   panel(R+.037,1.009,s*.975,.143,.424,.055,2,[.677,.057,.044],gel)
   panel(R+.038,.704,s*.975,.139,.112,.047,2,ivory,glass)
 }
 panel(R+.009,1.67,0,1.716,.802,.136,2,dark,rubber)
 panel(R+.019,1.67,0,1.628,.719,.118,2,pane,glass)
 B(R+.031,1.67,0,.021,.688,.042,iron,metal)
 B(R+.041,1.006,0,.046,.134,1.684,tone)
 B(R+.043,.657,0,.047,.172,.592,dark,rubber)
 B(R+.071,.657,0,.022,.12,.54,ivory)
 B(R+.015,.388,0,.174,.166,2.162,tint(iron,.71),metal)
 B(R+.018,H-.242,0,.052,.076,.442,[.654,.066,.04])
 if(index%3!==0){
  for(let s of [-1,1]){
    L([R+.151,.69,.613+s*.169],[R+.151,H+.077,.613+s*.169],.022,iron)
    L([R+.151,H+.077,.613+s*.169],[R-.196,H+.077,.613+s*.169],.022,iron)
  }
  for(let r=0;r<8;r++)L([R+.151,.713+r*.259,.433],[R+.151,.713+r*.259,.793],.017,iron)
 }
 B(.73,H+.098,0,.621,.194,.642,ivory)
 B(.73,H+.194,0,.754,.054,.752,chalk)
 B(-.763,H+.049,0,1.562,.089,1.08,iron,metal)
 B(-.763,H+.112,0,1.496,.045,1.032,navy,glass)
 if(index%4===2)continue
 for(let j=0;j<12;j++){
   let u=-1.622+j*.369
   let color=j%2?ivory:awning
   Q([u,H-.081,-1.154],[u+.369,H-.081,-1.154],[u,2.029,-3.264],[u+.369,2.029,-3.264],color,canvas)
   Q([u,2.03,-3.264],[u+.369,2.03,-3.264],[u,1.878,-3.276],[u+.369,1.878,-3.276],color,canvas)
 }
 for(let u of [-1.59,2.743]){
   let p=P(u,0,-3.236)
   L([u,terrain(p[0],p[2])-pad-.067,-3.236],[u,2.024,-3.236],.028,iron)
   L([u,2.018,-3.236],[u,H-.1,-1.132],.031,iron)
 }
}
function tent(x,z,r,color){
 const {P,L,Q,cap}=frame(x,terrain(x,z)-.063,z,.27)
 const pt=(a,b,flap=0)=>{
   const t=b*PI*.5,u=r*cos(t)*cos(a),v=r*1.08*cos(t)*sin(a),s=.927+.073*cos(4*a-PI)
   return [u*s,r*.802*sin(t),v*s-flap]
 }
 const n=28
 for(let k=0;k<n;k++){
   const a=k*tau/n,b=a+tau/n
   for(let j=0;j<8;j++){
     const u=j*.125,v=(j+1)*.125
     const lining=j===0?dark:k>=18&&k<=23&&j<6?tar:tint(color,k%7===3?1.04:.97)
     if(j<7)Q(pt(a,u),pt(b,u),pt(a,v),pt(b,v),lining,canvas)
     else cap([pt(a,u),pt(b,u),pt(a,1)],lining,canvas)
     if(k%7===3)L(pt(a,u),pt(a,v),.015,iron,metal,5)
   }
   if(k%7===3){
    let peg=[1.33*r*cos(a),0,1.41*r*sin(a)]
    L(peg,pt(a,.42),.006,ivory,canvas,4)
   }
 }
 for(let s of [-1,1]){
   const p=[s*.665*r,0,-1.09*r]
   cap([p,[s*.321*r,.69*r,-.411*r],[s*.685*r,.081*r,-.731*r]],tint(color,1.2),canvas)
   L(p,[s*.321*r,.69*r,-.411*r],.019,chalk,canvas)
 }
}
tent(-12,11.9,2.15,[.165,.45,.53]);tent(-1,13.8,1.67,[.65,.45,.19]);tent(6,12,1.72,[.215,.415,.26]);tent(22,5.4,1.45,[.23,.43,.61])
function chair(x,z,a,color){
 const {Q,L}=frame(x,terrain(x,z)-.04,z,a)
 for(let j=0;j<9;j++){
  const u=j*.061-.2745,c=j%2?tint(color,.89):ivory
  Q([u,.456,-.218],[u+.061,.456,-.218],[u,.362,.211],[u+.061,.362,.211],c,canvas)
  Q([u,.362,.211],[u+.061,.362,.211],[u,1.008,.5],[u+.061,1.008,.5],c,canvas)
 }
 for(let u of [-.286,.286]){
   L([u,.005,-.304],[u,.556,.341],.017,iron)
   L([u,.028,.326],[u,.547,-.293],.017,iron)
   L([u,.337,.188],[u,1.028,.52],.018,iron)
   L([u,.576,-.295],[u,.603,.302],.024,timber,oak)
 }
 L([-.267,.456,-.221],[.267,.456,-.221],.021,iron)
 L([-.287,1.008,.5],[.287,1.008,.5],.018,iron)
}
chair(-10.143,9.384,-.55,seaGreen);chair(-8.932,9.863,-.28,navy)
chair(5.578,9.409,.93,[.68,.282,.145])
for(const [x,z] of [[21,1.5],[-23,6],[-19,6],[-34,-24],[15,7.2],[-38,-47]]){
 const {B,Q,L,cap}=frame(x,terrain(x,z),z,.11)
 B(0,.76,0,1.46,.075,.76,ivory)
 for(let j of [-1,1]){
   for(let k of [-1,1])L([j*.677,-.17,k*.326],[j*.527,.725,-k*.237],.031,iron)
   chair(x+j*1.026,z+.08,j*PI*.51,j>0?seaGreen:blue)
 }
 L([0,0,0],[0,2.849,0],.038,timber,oak,8)
 for(let i=0;i<12;i++){
   let a=tau*i/12,b=tau*(i+1)/12,tip=[0,2.87,0]
   let p=t=>[1.448*cos(t),2.318,1.448*sin(t)]
   let c=i%2?ivory:[.749,.619,.409]
   cap([p(a),p(b),tip],c,canvas)
   Q(p(a),p(b),plus(p(a),up,-.176),plus(p(b),up,-.176),c,canvas)
   L([0,2.669,0],p(a),.013,timber,oak,4)
 }
}
// Displacement hulls. Longitudinal waterlines converge at a raked bow.
// Deck hardware and spars are sized in metres, independent of boat length.
function moored(start,x,z){
 for(let k=start;k<vertexEnd;k+=12){pts[k+10]=x;pts[k+11]=z}
}
function boat(x,z,l,yaw,c,sail=false){
 const start=vertexEnd
 const {P,B,Q,L,cap,panel}=frame(x,0,z,yaw),beam=l*(sail?.168:.181)
 const trim=sail?navy:c
 const sheer=t=>l*((sail?.105:.114)+.044*t**4+.016*(1-t)**5)
 const row=(s,t,h=1)=>{
  let half=beam*(.81+.197*sin(t*PI)-.167*t)*(1-t**3.8)*s
  return [(t-.5)*l-(1-h)*.064*l*t*t,sheer(t)*h-.241*(1-h),half*(.693+.307*h)]
 }
 const N=phone?9:18
 for(let s of [-1,1]){
  for(let i=0;i<N;i++){
    let a=i/N,b=(i+1)/N
    const pt=(i,h,offset=0)=>plus(row(s,i,h),[0,0,s],offset)
    let r=pt(a,1),q=pt(b,1)
    Q(pt(a,0),pt(b,0),pt(a,.56),pt(b,.56),tint(chalk,.866))
    Q(pt(a,.56),pt(b,.56),r,q,chalk)
    Q(pt(a,.225,.014),pt(b,.225,.014),pt(a,.286,.014),pt(b,.286,.014),trim)
    Q(pt(a,.831,.012),pt(b,.831,.012),pt(a,.873,.012),pt(b,.873,.012),trim)
    Q(r,q,[r[0],r[1],0],[q[0],q[1],0],sail?[.727,.599,.451]:ivory,sail?oak:gel)
    L(r,q,.033,tint(iron,.89),metal,6)
    if(sail||a>.47){
     const gun=(p,h)=>plus(p,up,h)
     L(gun(r,.546),gun(q,.546),.016,iron,metal,4)
     L(gun(r,.288),gun(q,.288),.008,iron,metal,3)
     if(i%3===0)L(r,gun(r,.55),.017,iron)
    }
  }
  for(let i=0;i<4;i++){
    const u=l*(i*.143-.257),di=.184*l
    panel(u,l*.073,(beam*(.81+.197*sin((.5+u/l)*PI)-.167*(.5+u/l))*(1-(.5+u/l)**3.8)*.947+.03)*s,di*.387,.111,.054,s,pane,glass)
  }
  for(let i=0;i<3;i++){
   const p=row(s,.189+i*.179),q=plus(p,[.018,-.48,s*.146])
   L(plus(p,up,.245),q,.013,timber,canvas)
   L(plus(q,up,.201),plus(q,up,-.136),.116,ivory,gel,8,.098)
   L(plus(q,up,.239),plus(q,up,.199),.066,navy,gel,8,.116)
   L(plus(q,up,-.169),plus(q,up,-.135),.068,navy,gel,8,.098)
  }
 }
 Q(row(-1,0,0),row(1,0,0),row(-1,0),row(1,0),ivory)
 L(row(-1,0),row(1,0),.034,iron)
 const roof=l*(sail?.169:.246),level=l*(sail?.112:.119)
 // Rounded deckhouse with raked front glass.
 function shell(uu,vv,w,h){
   let shape=[]
   for(let j=0;j<4;j++)for(let k=0;k<3;k++){
     let t=(j+k*.5)*PI*.5
     shape.push([l*((j===0||j===3?vv-.035:uu+.035)+.035*cos(t)),h,l*((j<2?w-.035:.035-w)+.035*sin(t))])
   }
   return shape
 }
 const A=shell(-.279,.248,.113,level),D=shell(-.263,sail?.183:.134,.091,roof)
 const S=A.map((p,i)=>plus(p,sub(D[i],p),sail?.281:.414))
 const T=shell(-.275,sail?.198:.157,.104,roof+.082)
 for(let i=0;i<A.length;i++){
   let j=(i+1)%A.length
   Q(A[i],A[j],S[i],S[j],chalk)
   Q(S[i],S[j],D[i],D[j],pane,glass)
   Q(D[i],D[j],T[i],T[j],ivory)
   L(S[i],D[i],.032,chalk,gel,4)
   if(i%3===2)for(let t of [.34,.667]){
     L(plus(S[i],sub(S[j],S[i]),t),plus(D[i],sub(D[j],D[i]),t),.023,iron)
   }
 }
 cap(T.reverse(),sail?chalk:c,gel)
 if(sail){
  const step=[l*.043,roof,0],mast=[l*.043,l*1.213,0]
  L(step,mast,.072,iron,metal,9,.051)
  for(let j of [-1,1]){
   L(plus(row(j,.489),up,.023),mast,.009,iron,metal,4)
   L([step[0],l*.713,0],[step[0],l*.713,j*beam*.77],.024,iron)
   L([step[0],l*.713,j*beam*.77],plus(row(j,.561),up,.014),.011,iron)
   L([step[0],l*.713,j*beam*.77],mast,.009,iron)
  }
  L(row(1,1),mast,.031,ivory,canvas,5,.017)
  L(row(-1,0),mast,.011,iron)
  L([step[0],l*.318,0],[-l*.402,l*.288,0],.127,navy,canvas,7,.099)
  L([step[0],l*.191,0],[-l*.241,l*.298,0],.029,iron)
  B(-l*.174,roof+.118,0,.624,.069,.578,pane,glass)
  const point=[step[0],l*.711,-beam*.704]
  for(let i=0;i<3;i++){
   let y=l*.691-i*.103
   Q([point[0],y,point[2]],[point[0]-.486,y-.089,point[2]+.211],[point[0],y-.103,point[2]],[point[0]-.486,y-.192,point[2]+.211],[red,ivory,blue][i],canvas)
  }
 }else{
  B(-l*.507,.477,0,.456,.944,.509,tar,rubber)
  B(-l*.526,.828,0,.431,.166,.477,dark,gel)
  L([0,roof,0],[.052,roof+.608,0],.023,iron)
 }
 moored(start,x,z)
}
boat(29,-65,8,-1.35,red);boat(34,-64,6.9,-1.46,blue);boat(37,-63,5.6,-1.46,ivory);boat(32,-49,4.6,1.69,blue)
boat(-5,-81,9,.51,ivory,true);boat(13,-125,11,-.42,blue,true);boat(-45,-99,6,.34,red)
// Injection-moulded swim markers with a raised white equatorial band.
for(let j=0;j<37;j++){
 const x=j*2.55-43,z=-64-10*sin(j*PI/36),start=vertexEnd
 for(let n=0;n<5;n++)rnd() // preserve previous stand seeds
 const c=j%4===0?[.96,.34,.073]:[.97,.71,.163]
 const rings=phone?5:10,sectors=phone?8:14
 for(let row=0;row<=rings;row++){
  const a=(row/rings-.5)*PI
  for(let i=0;i<=sectors;i++){
   const v=[cos(a)*cos(i*tau/sectors),sin(a),cos(a)*sin(i*tau/sectors)]
   const k=vert(plus([x,.037,z],v,.116),v,c,2.1)
   if(row&&i)tri(k-sectors-2,k-sectors-1,k-1,k)
  }
 }
 limb([x,.064,z],[x,.084,z],.117,.109,chalk,2.1,14)
 moored(start,x,z)
}
// ProcThreeTree annual tiers with coastal wind, two maquis forms and dry duff.
// Isolate the RNG so beach population changes do not move the trees.
{
const rnd=random(2197),rr=(a,b)=>mix(a,b,rnd())
const bark=[.285,.204,.134]
function crown(x,y,z,w,h,kind,light,yaw,ground){
  // Negative whole part encodes root depth in crown heights on plants
  // without separate stems. Positive values retain the branch attachment.
  if(ground!=null)yaw=Math.min(yaw,.99998)-Math.max(1,Math.round(128*(y-ground)/h))
  leaves.push(x,y,z,w,h,kind,light,yaw)
}
function pine(x,z,h,kind){
 const woodStart=vertexEnd
 const y=terrain(x,z)-.124,v=rr(.85,1.14)
 const oak=kind>1
 rootY=y
 const shape=pineProfile(kind===1?'Aleppo Pine':'Italian Stone Pine',{height:h,leafSize:.245,droop:.31})
 const a0=rr(0,tau),tip=rr(.057,.205),u=rr(5.3,9.5)
 // Root flare, an offset elbow and phototropic recovery above the crook.
 const spine=t=>{
  const bend=tip*(t+.52*sin(t*PI)),elbow=.045*sin(t*u)*smooth(0,.28,t)
  return [x+h*(cos(a0)*bend-sin(a0)*elbow),y+t*h,z+h*(sin(a0)*bend+cos(a0)*elbow)]
 }
 const hero=hypot(x,z+15)<38
 const radius=t=>(.004+.017*(1.-t)+.014*(1.-smooth(0,.17,t)))*h
 const n=hero?10:6
 // The growing joints and all branch origins share exactly the same spine.
 // Interpolation commutes with the linear segments used by the SDF.
 const spinePoints=Array.from({length:n+1},(_,j)=>spine(.92*j/n))
 const stem=t=>{
  const z=min(n,t*n/.92),i=min(n-1,floor(z))
  return plus(spinePoints[i],sub(spinePoints[i+1],spinePoints[i]),z-i)
 }
 for(let j=0;j<n;j++){
  let a=.92*j/n,b=.92*(j+1)/n
  limb(spinePoints[j],spinePoints[j+1],radius(a)*1.052,radius(b)*1.052,bark,4,hero?9:6,true)
 }
 if(hero){
   for(let j=0;j<6;j++){
    let a=a0+2.4*j,r=rr(.061,.131)*h,x1=x+r*cos(a),z1=z+r*sin(a)
    const toe=[x1,terrain(x1,z1)-.035,z1],heel=plus(stem(.014),sub(toe,stem(.014)),.46)
    heel[1]=terrain(heel[0],heel[2])+.035
    limb(stem(.038),heel,h*.017,h*.009,bark,4)
    limb(heel,toe,h*.009,h*.002,bark,4)
   }
   for(let j=0;j<4;j++){
    const o=stem(rr(.17,.39)),a=rr(0,tau),v=h*rr(.027,.102)
    limb(o,plus(o,[cos(a)*v,v*rr(.02,.64),sin(a)*v]),.038,.014,bark,4)
   }
 }
 const tiers=branchTiers({seed:floor(rnd()*1e6),branches:13+floor(rnd()*6)})
 for(let {t,angle:a} of tiers){
  // Broadleaf trees fork lower, pines show longer bare stems and flattened tiers.
  const b=(oak?.227:.333)+(oak?.636:.574)*t
  const r=(oak?rr(.186,.385):rr(.231,.487))*h*sqrt(1.10-t*.93)
  let o=stem(b),direction=cos(a-a0)
  const Y=h*((oak?.364:.198)-.12*t+rr(.022,.134))
  const e=plus(o,[cos(a)*r+.033*h*cos(a0),Y+.023*h*direction,sin(a)*r+.033*h*sin(a0)])
  const mid=plus(plus(o,sub(e,o),.49),[sin(a)*.049*h,h*rr(-.071,.026),-cos(a)*.049*h])
  limb(o,mid,.011*h,.007*h,bark,4);limb(mid,e,.007*h,.002*h,bark,4,4)
  let size=h*(oak?rr(.286,.389):rr(.224,.355))+shape.needle
  for(let j=-1;j<=1;j++){
   const q=plus(e,[-sin(a)*j*size*.34,-abs(j)*size*rr(.016,.214),cos(a)*j*size*.34])
   if(j)limb(mid,q,.004*h,.001*h,bark,4,3)
   const w=size*rr(.68,1.17)
   crown(...q,w,size*(oak?rr(.80,1.12):rr(.39,.72)),kind,v*(.81+t*.32),rnd()+1+Math.round(64*sat((q[1]-y)/7.5)))
  }
  if(hero&&rnd()<.83){
   const side=rnd()<.5?-1:1
   const q=plus(e,[cos(a+side*.87)*size*.40,rr(-.11,.23)*size,sin(a+side*.87)*size*.40])
   limb(e,q,.021,.005,bark,4,3)
   crown(...q,size*.443,size*.355,kind,v*1.1,rnd()+1+Math.round(64*sat((q[1]-y)/7.5)))
  }
 }
 // d.y stores the anchor elevation for the shared wind deformation.
 for(let k=woodStart;k<vertexEnd;k+=12)pts[k+10]=y
}
const trunks=[[-12,7.5,9],[-3,8.7,8.9],[3.2,7.7,9],[10.6,6,7.2],[-17,3,7.6],[18,4.8,8.2],[-22,-1,7],[-26,-7,8.7],[-26,-17,8.1],[-28,-24,7.7],[-35,-27,8],[-43,-42,8.3],[-34,-49,6.65],[-39,-51,6.55],[27,-4,6.4],[32,-12,6.1],[41,-25,7.7],[44,-32,6.5]]
for(let [x,z,h] of trunks)pine(x,z,h,rnd()<.29?3:rnd()<.6?1:0)
for(let [x,z] of [[-42,-38],[-27,-38],[-23,3],[14.6,5],[-42,-31],[24,3.5],[30,-9],[-21.2,4.3],[-15,4.2],[39,-18.6]])pine(x,z,rr(4.8,7.2),rnd()<.52?2:1)
function pitched(x,z){
  return vans.some(([u,v])=>abs(u-x)<4&&abs(v-z)<3.7)||abs(x+35)<9&&abs(z+34)<10||abs(x+51)<5&&abs(z+24)<6
}
for(let i=0;i<13500;i++){
 let x=rr(-232,215),z=rr(-160,225),d=shoreDist(x,z)
 if(d<1.8||x>109&&z<48)continue
 let far=hypot(x,z+32),sunlit=noise(x*.05,z*.05)
 if(laneDist(x,z)<2||far<62&&d<6.8||abs(x)<14&&z<12||pitched(x,z))continue
 if(far<72&&d<17&&rnd()<.75)continue
 let h=rr(3.4,8.4)*(1-.62*smooth(0,-125,z)*smooth(33,70,x))
 const grove=noise(.037*x,.037*z+27)
 let kind=grove<.317?2:grove>.71?3:rnd()<.62?1:rnd()<.68?0:3
 if(far<70&&rnd()<.25&&(!phone||far<39)&&trunks.every(([a,b])=>hypot(x-a,z-b)>4.1)){
    pine(x,z,h,kind);trunks.push([x,z,h])
 }else if(far>61||d>19){
   let y=terrain(x,z,d),light=rr(.756,1.16)*(.83+.32*sunlit)
   for(let j=0;j<(far<136?3:1);j++)crown(x+rr(-.27,.27)*h,y+h*rr(.22,.48),z+rr(-.27,.27)*h,h*rr(1.1,1.65),h*rr(.94,1.45),kind,light,rnd(),y)
 }
}
for(let j=0;j<2600;j++){
 let x=rr(-106,94),z=rr(-87,64),d=shoreDist(x,z)
 if(d<2.2||laneDist(x,z)<2||hypot(x,z+31)<64&&d<10||abs(x)<14&&z<10||pitched(x,z))continue
 let h=rr(.55,2.5)
 const ground=terrain(x,z,d)
 crown(x,ground+h*.31,z,h*1.6,h,2+floor(rnd()*2),rr(.66,1.16),rnd(),ground)
}
// Five-sided stems and folded leaf blades for the small agave rosettes.
function rosette(x,z,r){
 const y=terrain(x,z)-.036
 for(let i=0;i<21;i++){
   const a=i*2.4+x,h=i/21,l=r*rr(.72,1.14)
   let radial=[cos(a),0,sin(a)],tan=[-sin(a),0,cos(a)]
   const col=[.315+h*.084,.458+h*.129,.382+h*.186]
   for(let j=0;j<=4;j++){
    const t=j*.25
    const p=plus([x,y+l*t*(.63+h*.53-t*(.43-h*.46)),z],radial,l*t*(1.-.73*h))
    const w=l*(.021+.076*sin(PI*t**.69))*(1.-.99*t**6)
    for(let k=-1;k<=1;k++){
     let n=norm(plus(plus(up,radial,-(.41+.74*h)),tan,k*.45))
     let q=plus(plus(p,tan,w*k),up,w*abs(k)*.331)
     let o=vert(q,n,col.map(v=>v*(.58+.48*t+.12*(k===0))),5)
     if(j&&k>-1)tri(o-4,o-3,o-1,o)
    }
   }
 }
}
for(let [x,z,r] of [[-12.4,4.95,.84],[-11.7,5,.39],[-22,-5.6,.66],[-28.2,-11.1,.74],[-22.9,-19,.9],[9.2,5.41,.58],[13.7,5.79,.83],[14.24,5.64,.4],[21.48,-1,.75],[26.9,-7.6,.47]])rosette(x,z,r)
// The dry pitch floor is mostly bare. Ferns, grasses and yellow broom flare
// at the irregular woodland edge. All clumps share the same paged instance buffer.
const seed=(x,z)=>hash(floor(x*1e3),floor(z*1e3))
function tuft(x,z,r,h,species,c){
 grasses.push(x,terrain(x,z)-.023,z,r,h,seed(x,z),rnd(),species+c*.997)
}
for(let i=0;i<(phone?3800:12900);i++){
 let x=rr(-59,61),z=rr(-49,40),d=shoreDist(x,z),path=laneDist(x,z)
 if(path<1.61||d<3.2||d<5.5&&abs(x)>13||abs(x)<14&&z<4.9||pitched(x,z))continue
 const fringe=path<3.02, field=noise(.164*x,.164*z)
 if(field<.29&&!fringe)continue
 const open=d<14&&abs(x)<28
 if(open&&rnd()<.48)continue
 const dryness=sat(.23+noise(.119*x,.119*z+83)*.95)
 const count=(open?3:5)+(fringe?3:0)
 for(let j=0;j<count;j++){
  const a=tau*rnd(),r=rr(.02,.30),u=x+r*cos(a),v=z+r*sin(a)
  const shape=rnd()<.28?1:0
  const l=rr(.083,.312)*(.65+.76*field)
  tuft(u,v,.06+.37*r,l,shape,sat(dryness+rr(-.21,.14)))
 }
 if(field>.53&&rnd()<.22){
   const height=rr(.19,.47)
   for(let j=0;j<4;j++)tuft(x+rr(-.083,.083),z+rr(-.083,.083),.075,height*rr(.78,1.22),2,rnd())
 }
}
// Small fallen twigs and rust-brown needle mats under the closest trunks.
for(let [u,v] of trunks){
 if(hypot(u,v+14)>39)continue
 for(let j=0;j<146;j++){
  let a=tau*rnd(),r=rr(.45,3.75),x=u+r*cos(a),z=v+r*sin(a)
  if(laneDist(x,z)<1.58||shoreDist(x,z)<3.05||pitched(x,z))continue
  tuft(x,z,rr(.05,.21),rr(.057,.178),3,rnd())
 }
}
// Sun-bleached tufts gather close to the roots. Preserve a bare footpath.
for(const [cx,cz] of [[-3,8.7],[-12,7.5],[3.2,7.7],[10.6,6],[-8,12.4],[-1,13.1]]){
 for(let i=0;i<201;i++){
  let a=rnd()*tau,dist=rr(.26,2.34),x=cx+dist*cos(a),z=cz+dist*sin(a)
  const clump=noise(x*1.58,z*1.58)
  if(clump<.37||pitched(x,z))continue
  let dry=sat(.24+clump*.61+.28*rnd())
  for(let j=0;j<6;j++){
    let dx=rr(-.16,.16),dz=rr(-.16,.16)
    tuft(x+dx,z+dz,rr(.043,.124),rr(.075,.34)*(.67+.34*clump),rnd()>.19?0:1,dry)
  }
 }
}
// Race Day meadow sampling, restricted to dry coastal pockets. One
// quarter-metre cell supplies a shifted low-discrepancy sequence of roots.
// A separate seed keeps the original crowns, rocky banks and spray in place.
const sow=random(83712)
const roots=trunks.filter(([x,z])=>Math.abs(x)<40&&z>-28)
for(let i=0;i<(phone?5900:21400);i++){
 const close=i<(phone?3550:7950)
 const x=close?-15+31*sow():-48+92*sow(), z=close?3.5+14*sow():-46+88*sow()
 const coast=shoreDist(x,z),path=laneDist(x,z)
 if(coast<3.48||path<1.67||pitched(x,z))continue
 const shore=smooth(3.6,6.6,coast),bank=smooth(1.67,2.73,path)
 const group=noise(x*.66+6.31,z*.66),local=noise(x*2.72,z*2.72+19)
 const water=.48*noise(x*.17-13,z*.17)+.34*group+.18*local
 let clear=smooth(.42,1.43,abs(x+6.72-.23*z+.33*sin(z*.86))+.52*(group-.5))
 let reach=4
 for(const [a,b] of roots)reach=min(reach,(a-x)**2+(b-z)**2)
 const living=smooth(.17,1.92,reach)
 const growth=bank*shore*(.06+.94*clear)*(.05+.95*living)*smooth(.335,.695,water)
 if(sow()>growth)continue
 const sx=sow(),sz=sow(),tall=(.054+.108*local+.101*group)*(.66+.51*sow())
 const golden=sat(.23+.61*(1.-water)+.16*sow()+.19*(1.-shore))
 const amount=4+floor(9*growth),bloom=water>.61&&sow()<.082
 for(let j=0;j<amount;j++){
   const u=x+((sx+j*.754877666+sow()*.048)%1-.5)*.25
   const v=z+((sz+j*.569840296+sow()*.048)%1-.5)*.25
   if(laneDist(u,v)<1.66||shoreDist(u,v)<3.5||pitched(u,v))continue
   const type=(bloom&&j<2)?2:(sow()<.19?1:0)
   grasses.push(u,terrain(u,v)-.013,v,.032+.084*sow(),tall*(type===2?1.47:.68+.58*sow()),seed(u,v),sow(),type+.991*sat(golden+.25*(sow()-.5)))
 }
}

// Bake the actual root and fallen-needle distributions into the two free
// terrain attributes. Compact cubic kernels avoid cell-shaped contact marks.
// Keep the global plant set here so culling never changes the soil colour.
const pitch=phone?4:8,size=128*pitch,coverMap=new Float32Array(size*size),duffMap=new Float32Array(size*size)
const cover=phone?grasses.view():grasses
for(let i=0;i<cover.length;i+=8){
 const x=cover[i]*pitch+size/2,z=cover[i+2]*pitch+size/2
 if(x<4||x>size-5||z<4||z>size-5)continue
 const dead=cover[i+7]>=3
 const map=dead?duffMap:coverMap,weight=dead?.19:.08+cover[i+4]*.5
 const reach=dead?2.95:1.53+.88*cover[i+4]
 for(let v=Math.ceil(z-reach);v<=z+reach;v++)for(let u=Math.ceil(x-reach);u<=x+reach;u++){
   const k=max(0,1-((u-x)**2+(v-z)**2)/(reach*reach))
   map[v*size+u]+=weight*k*k*(3-2*k)
 }
}
for(let i=0;i<soilEnd;i+=12){
 const x=pts[i]*pitch+size/2,z=pts[i+2]*pitch+size/2
 if(x<1||x>size-2||z<1||z>size-2)continue
 const a=floor(x),b=floor(z),j=a+b*size
 const tap=t=>1-exp(-mix(mix(t[j],t[j+1],x-a),mix(t[j+size],t[j+size+1],x-a),z-b))
 pts[i+10]=tap(coverMap);pts[i+11]=tap(duffMap)
}

}

// Inferred submerged limestone outcrops, clustered on the outer margins.
// Leave the middle of each swimming cove as fine sand.
let bank=[],rawRocks=0
const reefPools=[[25,-81,7.4,5.7],[19,-82,3.6,5],[31,-91,9,5],[45,-100,11,6],
 [54,-121,8,14],[24,-112,8,6],[7,-102,7,6],[-19,-91,8,4],[-37,-69,7,4],
 [-52,-58,6,3],[-91,-109,8,8],[-65,-78,5,3],[35,-50,3,7],[-14,-28,2.4,3.5]]
const reefRand=random(891),pick=(a,b)=>mix(a,b,reefRand())
function shoalRock(x,z,r){
 let y=terrain(x,z)
 if(y>-.29)return
 r=min(-y*.94,r)
 const h=r*pick(.45,1.17),angle=pick(-.42,.35)
 let k=(r>.48?0:r>.24?8:16)+floor(reefRand()*8)
 rocks[k].push(x,y+h*.105,z,r,pick(.65,1.07),h/r,angle,4+reefRand()*.91)
 rawRocks++
 if(h>.34&&hypot(x-24,z+82)<11)bank.push([x,y+h*.49,z,r])
}
for(let [x,z,r] of [[23.86,-83.6,1.58],[21.38,-81.65,1.64],[25.35,-80.43,1.75],[20.36,-84.33,1.17],[20.4,-82.78,1.42],[19.84,-86,1.36]])shoalRock(x,z,r)
for(let [cx,cz,rx,rz] of reefPools){
 for(let j=0;j<220;j++){
  let a=pick(0,tau),u=sqrt(reefRand()),x=cx+rx*u*sin(a),z=cz+rz*u*cos(a)
  let l=noise(x*.44,z*.71)
  if(l<.21||hypot(x-21.2,z+85.4)<1.94)continue
  let r=.074+pow(reefRand(),3)*2.69*(1.25-u)*(.56+.76*l)
  shoalRock(x,z,r)
 }
}
const reefStart=indices.length
// Fleshy reef crusts and short, irregular branching hydroids on the rock caps.
for(let [x,y,z,r] of bank){
 if(reefRand()<(phone?.68:.33))continue
 let shade=reefRand()<.4?[.68,.242,.104]:reefRand()<.49?[.737,.412,.174]:[.41,.153,.136]
 let size=pick(.06,.19)*min(1.3,r)
 for(let j=0;j<(phone?3:7);j++){
  let u=pick(-.13,.13)*r,v=pick(-.11,.11)*r,p=[x+u,y-size*1.8,z+v]
  let tip=plus(p,[pick(-.056,.056),size*pick(1.67,2.43),pick(-.054,.054)])
  limb(p,tip,size*.135,size*.092,shade,3.1,5)
  for(let k=-1;k<=1;k++){
   let b=plus(tip,[k*size*.25,size*pick(.15,.59),size*pick(-.19,.21)])
   limb(plus(p,sub(tip,p),.88),b,size*.084,size*.026,shade,3.1,4)
  }
 }
}
// Fan-shaped branching colonies are a visual study, not a local species survey.
// Inextensible woody axes split unevenly within one plane with small tip offsets.
{
 let rand=random(4322),r=(a,b)=>mix(a,b,rand())
 function colony(x,z,h,angle,col){
  let root=[x,terrain(x,z)-.057,z],tan=[cos(angle),0,sin(angle)]
  function split(p,theta,length,thickness,order){
   let growth=[tan[0]*sin(theta),cos(theta),tan[2]*sin(theta)]
   let tip=plus(plus(p,growth,length),[-tan[2],0,tan[0]],length*r(-.19,.2))
   let c=col.map(v=>v*(.86+rand()*.35))
   limb(p,tip,thickness,thickness*.692,c,3.1,5)
   if(order>0){
    for(let side of [-1,1]){
     let next=theta*.736+side*r(.24,.8)
     split(tip,next,length*r(.62,.86),thickness*r(.61,.82),order-1)
    }
   }
  }
  for(let j=-1;j<=1;j++)split(root,j*.83,h*r(.282,.354),h*.025,phone?3:5)
 }
 colony(22.86,-84.36,.71,-.71,[.874,.338,.122])
 colony(22.58,-84.52,.33,-.48,[.67,.19,.069])
 colony(21.58,-83.16,.57,-.95,[.836,.477,.164])
 colony(24.64,-83.11,.76,-.27,[.858,.395,.156])
}
// Posidonia-like strap leaves. Each ribbon has a fixed root and three independently bent spans.
for(let j=0;j<(phone?480:2350);j++){
 let x=pick(14,33),z=pick(-92,-73),h=terrain(x,z),mass=noise(.58*x,.64*z)+.31*noise(x*1.28,z*1.31)
 if(mass<.596||hypot(x-21.2,z+85.4)<.85)continue
 for(let k=0;k<(phone?4:8);k++){
  let angle=pick(0,tau),l=pick(.13,.53)*(.53+.62*mass),w=pick(.007,.019),c=cos(angle),s=sin(angle),tx=x+pick(-.14,.14),tz=z+pick(-.15,.15)
  let tone=pick(.73,1.27),dry=reefRand()<.126
  for(let a=0;a<=3;a++){
   let t=a/3,d=.031+.61*t*t*l,width=w*(1.-.91*t**6),col=(dry?[.435,.392,.216]:[.19,.321,.082]).map((v,i)=>v*(.41+.95*t)*tone+(i==0?.11*t*t:0))
   let root=[tx+c*d+.057*t*t,h-.046+l*t*(1.-.21*t),tz+s*d]
   let n=[c*.64,.52,s*.64]
   let i=vert(plus(root,[-s,0,c],width),n,col,3.2,[t,tx+tz])
   vert(plus(root,[-s,0,c],-width),n,col,3.2,[t,tx+tz])
   if(a)tri(i-2,i-1,i,i+1)
  }
 }
}
// Small shoal. Vertex channels store the longitudinal station and an individual clock.
for(let f=0;f<(phone?22:36);f++){
 let x=pick(20,25),y=pick(-1.84,-.87),z=pick(-83.95,-80.37),r=pick(.139,.227),phase=pick(0,tau)
 function pt(a,b,c,n,col){return vert([x+r*a,y+r*b,z+r*c],n,col,3.3,[r*a,phase])}
 for(let j=0;j<=9;j++){
  let u=j/9,a=.86-u*1.52,rho=.08+.93*pow(sin(PI*u),.79)
  for(let k=0;k<=8;k++){
   const t=k*PI*.25,b=sin(t),c=cos(t),col=j==8?[.064,.088,.083]:b>.6?[.22,.326,.34]:b>-.1?[.64,.675,.54]:[.79,.844,.824]
   let i=pt(a,b*.235*rho,c*.12*rho,norm([.71-a*.04-1.49*u,b,c]),col)
   if(j&&k)tri(i-10,i-1,i-9,i)
  }
 }
 for(let k of [-1,1]){
  let a=[0,0,k],b=[.365,.47,.456]
  let i=pt(-.54,0,0,a,b);pt(-1,k*.274,0,a,b);pt(-.89,0,0,a,b);indices.push(i,i+1,i+2)
  for(let j=0;j<6;j++){let t=PI*j/3;pt(.525,.048+.035*sin(t),k*.108+.026*cos(t),a,[.046,.053,.034]);if(j>=2)indices.push(i+3,i+j+2,i+j+3)}
 }
}
// Jittered courses follow the berm with alternating lance-shaped patches of bare sand.
// Ordered by spatial page for direct resident GPU draws without per-frame sorting.
const shingle=stream(480000),pages=[],nx=phone?36:61,nz=phone?39:69
for(let bz=-3;bz<5;bz+=2)for(let bx=-16;bx<16;bx+=2){
 let start=shingle.length/8
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  let x=bx+(i+.14+.72*reefRand())*2/nx,u=bz+(j+.13+.74*reefRand())*2/nz
  let z=u-bend(x),l=noise(x*.49,u*.88),u0=u+.48*sin(x*.33)+.92*(l-.5)
  let density=.083+.87*exp(-sq4(u0-1.14)/3.53)+.26*exp(-sq4(u0+1.22)/.28)+.63*(noise(x*2.1,u*3.1)-.5)
  if(reefRand()>density||abs(x)>14.7+.7*l)continue
  let r=(phone?1.36:1)*(.0068+.0138*pow(reefRand(),1.53)),y=terrain(x,z)
  shingle.push(x,y+r*pick(.025,.29),z,r,pick(.56,1.),pick(.36,.82),pick(0,tau),reefRand())
 }
 pages.push(bx+1,bz+1-bend(bx+1),start,shingle.length/8-start)
}
// Chalk fragments work loose from harder outcrops, exposing packed fines
// on the path. Use world-space pages in the existing analytic shingle pass.
const chips=random(6395)
for(let z0=4;z0<16;z0+=2)for(let x0=-16;x0<16;x0+=2){
 const start=shingle.length/8
 for(let k=0;k<84;k++){
   const x=x0+2*chips(),z=z0+2*chips()
   if(pitched(x,z)||laneDist(x,z)<1.54||shoreDist(x,z)<4.6)continue
   const seam=.66*noise(.94*x,.94*z-38)+.34*noise(4*x,4*z)
   if(chips()>.11+.75*smooth(.45,.81,seam)||printDepth(x,z)<-.0015)continue
   const r=.0067+.034*chips()**3,y=terrain(x,z)-.002
   shingle.push(x,y,z,r,.48+.4*chips(),.26+.29*chips(),tau*chips(),.06+.86*chips())
 }
 pages.push(x0+1,z0+1,start,shingle.length/8-start)
}
// Broken shell hash and lenses of loose rubble between the quay blocks.
// Coarser grains catch on the high side. The sheltered fines settle below.
for(let z0=-45;z0< -3;z0+=2){
 const x0=-20-max(0,-z0-22)*.33+max(0,z0+13)*.48
 for(let c=-2;c<=1;c++){
  const x1=x0+2*c,start=shingle.length/8
  for(let j=0;j<(phone?245:574);j++){
    const x=x1+2*chips(),z=z0+2*chips(),d=shoreDist(x,z)
    if(d< -1.62||d>2.81||laneDist(x,z)<1.02)continue
    const bank=noise(x*1.63,z*1.63),grit=noise(x*4.1,z*4.1)
    if(chips()>.14+.84*smooth(.28,.79,.61*bank+.39*grit))continue
    const r=.008+.041*chips()**2.4
    shingle.push(x,terrain(x,z,d)+r*(.33*chips()-.06),z,r,.48+.48*chips(),.34+.43*chips(),tau*chips(),chips())
  }
  pages.push(x1+1,z0+1,start,shingle.length/8-start)
 }
}
if(phone)for(const {x,z,items} of finePages.values()){
 const start=shingle.length/8
 shingle.push(...items)
 pages.push(x,z,start,items.length/8)
}
function sq4(x){return x*x}
for(const [x,lift,z,r] of [[-8,.043,-1.52,.18],[-4,.036,-.77,.145],[-1,.049,-1.184,.20],[1.6,.033,-.66,.124],[5.7,.044,-1.21,.174]])
 rocks[3].push(x,terrain(x,z)+lift,z,r,1.18,1.19,.207,.62)

let surf=[]
// The same 16 × 8 patch is instanced over the current subdivision knots.
for(let j=0;j<8;j++)for(let i=0;i<16;i++){let a=j*17+i;surf.push(a,a+1,a+17,a+17,a+1,a+18)}
return {shoreIndices,reefStart,rawRocks,wood:new Float32Array(wood),shingle:finish(shingle),pages:new Float32Array(pages),mesh:phone?pts.subarray(0,vertexEnd):new Float32Array(pts),indices:finish(indices,Uint32Array),sea:finish(water),wi:finish(wi,Uint32Array),surf:new Uint32Array(surf),trees:finish(leaves),grass:finish(grasses),rocks:rocks.map(x=>new Float32Array(x))}
}
