// Half a kitchen. Indexed, local-space solids at 55 mm per scene unit.
// Rolled lips, hollow grinds, ferrules, and the coffee meniscus use geometry.
function halbWorkshop(){
 const batches=new Map(),TAU=2*Math.PI;
 const unit=t=>Math.min(1,Math.max(0,t)),smooth=t=>{t=unit(t);return t*t*(3-2*t)};
 const blend=(a,b,t)=>a+(b-a)*t;
 const spow=(x,e)=>Math.sign(x)*Math.pow(Math.abs(x),e);
 function grid(mat,nu,nv,fn,flip=false,loopU=false,loopV=false){
   let o=batches.get(mat);
   if(!o){o={mat,v:[],i:[]};batches.set(mat,o)}
   const {v,i}=o,base=v.length/8,stride=nu+1,pts=[];
   for(let y=0;y<=nv;y++)for(let x=0;x<=nu;x++)pts.push(fn(x/nu,y/nv,x,y));
   const s=flip?-1:1;
   for(let y=0,k=0;y<=nv;y++)for(let x=0;x<=nu;x++,k++){
     const p=pts[k],a=pts[x===0?k+(loopU?nu-1:0):k-1],b=pts[x===nu?k-(loopU?nu-1:0):k+1];
     const c=pts[y===0?k+(loopV?(nv-1)*stride:0):k-stride],d=pts[y===nv?k-(loopV?(nv-1)*stride:0):k+stride];
     const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],bx=d[0]-c[0],by=d[1]-c[1],bz=d[2]-c[2];
     const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
     const inv=s/(Math.hypot(nx,ny,nz)||1);
     v.push(p[0],p[1],p[2],nx*inv,ny*inv,nz*inv,p[3]??x/nu,p[4]??y/nv);
     if(x<nu&&y<nv){
       const l=k+base,r=l+1,m=l+stride,n=m+1;
       if(flip)i.push(l,m,r,r,m,n);
       else i.push(l,r,m,r,n,m);
     }
   }
 }
 // A profile interpolator with zero slope at local extrema. Unequal sample
 // intervals keep very small details on the handle without uniform subdivision.
 function curve(keys){
   const slopes=keys.map((k,j)=>k.map((v,c)=>{
     let l=keys[j-1]||k,r=keys[j+1]||k;
     if(j===0||j===keys.length-1)return (r[c]-l[c])/(r[0]-l[0]);
     const a=(v-l[c])/(k[0]-l[0]),b=(r[c]-v)/(r[0]-k[0]);
     return a*b>0?2*a*b/(a+b):0
   }));
   return z=>{
     let j=0;while(j<keys.length-2&&keys[j+1][0]<z)j++;
     let l=keys[j],r=keys[j+1],h=r[0]-l[0],t=unit((z-l[0])/h);
     return l.slice(1).map((v,q)=>blend(v,r[q+1],smooth(t))+h*t*(1-t)*((1-t)*slopes[j][q+1]-t*slopes[j+1][q+1]));
   };
 }
 const finish=()=>Array.from(batches.values(),o=>({mat:o.mat,v:new Float32Array(o.v),i:new Uint32Array(o.i)}));
 return {grid,curve,blend,spow,unit,smooth,TAU,finish};
}

function pastryKnife(){
 const {grid,curve,blend,spow,unit,smooth,TAU,finish}=halbWorkshop();
 // 31 scalloped grinds, deepening at each hollow. Tip and heel each have
 // their own radius. The cutting edge has a finite land at the tooth points.
 const zs=[];
 for(let j=0;j<18;j++)zs.push(-1.943-.237*Math.cos(j/18*Math.PI*.5));
 for(let j=0;j<31*10;j++)zs.push(-1.943+3.348*j/(31*10));
 for(let j=0;j<=9;j++)zs.push(1.405+.095*Math.sin(j*Math.PI/18));
 const sections=zs.map((z,j)=>{
   const nose=1-Math.sqrt(Math.max(0,1-unit((-1.943-z)/.237)**2));
   const heel=1-Math.sqrt(Math.max(0,1-unit((z-1.405)/.095)**2));
   const phase=unit((j-18)/310)*31;
   const a=2*(phase-Math.floor(phase)) - 1;
   const notch=(Math.sqrt(Math.max(0,1-.79*a*a))-Math.sqrt(.21))/(1-Math.sqrt(.21));
   const X=(z+2.18)/3.68,h=(1-.963*nose);
   const top=.534+.018*Math.sin(X*2.7)-.308*nose-.027*heel;
   const toe=.205*nose+.049*heel+.022*notch+.006*(1-smooth(X*9));
   const width=(.015+.010*X)*(.28+.72*h),roll=width*.39;
   const ridge=toe+h*(.034+.020*notch);
   return {z,width,h,top,toe,roll,ridge};
 });
 function line(s,side,k){
   const {z,width:w,h,top,toe,roll,ridge}=s;
   const pt=(x,y)=>[x*side,y,z,z,y];
   if(k<3){
      const t=k*.5;
      return pt(blend(.00038,w*.66,t*(.91+.09*t)),blend(toe,ridge,t));
   }
   if(k===3)return pt(w*.69,ridge+.003*h);
   if(k===4)return pt(w*.945,top-.105*h);
   if(k===5)return pt(w,top-roll);
   const r=(k-5)*Math.PI/8;
   return pt(w-roll*(1-Math.cos(r)),top-roll+Math.sin(r)*roll)
 }
 const m=zs.length-1;
 for(let sign of [-1,1]){
   for(const [mat,start,num] of [['edge',0,2],['steel',2,3],['edge',5,4]]){
     grid(mat,m,num,(_,v,j,k)=>line(sections[j],sign,k+start),sign>0);
   }
 }
 // Spine, underside and end returns. The front of the heel disappears
 // inside a forged bolster rather than ending under a floating grip.
 for(const k of [0,9])grid('edge',m,1,(u,v,j)=>line(sections[j],2*v-1,k),k===0);
 for(const j of [0,m])grid('steel',1,9,(u,v,x,k)=>line(sections[j],2*u-1,k),j===0);

 // z, outside half-width, centre height, vertical radius, seam half-width.
 const hand=curve([
   [1.342,.024,.361,.168,.004], [1.376,.043,.352,.187,.011],
   [1.432,.090,.336,.211,.016],[1.506,.143,.327,.241,.017],
   [1.542,.151,.337,.233,.017],[1.589,.148,.370,.208,.017],
   [1.643,.144,.388,.198,.017],[1.698,.143,.395,.195,.017],
   [1.88,.148,.415,.183,.017],[2.06,.157,.417,.192,.017],
   [2.36,.177,.399,.216,.017],[2.685,.183,.379,.225,.017],
   [2.99,.174,.377,.211,.017],[3.31,.16,.376,.195,.017],
   [3.49,.163,.356,.207,.017],[3.61,.176,.330,.231,.017],
   [3.690,.181,.317,.244,.017],[3.724,.180,.318,.240,.017],
   [3.752,.168,.323,.225,.016],[3.775,.145,.326,.199,.014],
   [3.792,.103,.330,.148,.01],[3.800,.048,.333,.058,.005]
 ]);
 const expo=.84;
 function sheath(z,a,sgn){
   const [rx,cy,ry,flat]=hand(z);
   const t=Math.PI*a;
   const w=flat+(rx-flat)*spow(Math.sin(t),expo);
   return [sgn*w,cy-ry*spow(Math.cos(t),expo),z,z,sgn>0?a:2-a]
 }
 for(const [mat,A,B,num] of [
   ['steel',1.342,1.508,9],['edge',1.508,1.527,2],['steel',1.527,1.641,9],
   ['brass',1.641,1.657,2],['steel',1.657,1.674,2],['brass',1.674,1.682,1],
   ['walnut',1.682,3.69,83],
   ['brass',3.69,3.706,2],['edge',3.706,3.751,7],['steel',3.751,3.8,9]
 ]){
   for(const sign of [-1,1]){
     grid(mat,num,48,(t,a)=>sheath(blend(A,B,t),a,sign),sign>0);
   }
   // Exposed centre tang and two hairline brass liners on both edges.
   const bands=mat==='walnut'?[[-1,-.82,'brass'],[-.82,.82,'edge'],[.82,1,'brass']]:[[-1,1,mat]];
   for(let p=0;p<=1;p++)for(const [w0,w1,id] of bands)grid(id,num,1,(t,u)=>sheath(blend(A,B,t),p,blend(w0,w1,u)),p===0)
 }
 for(const z of [1.342,3.8])grid('steel',1,32,(u,a)=>sheath(z,a,2*u-1),z<2);
 // The pins are let into the curved wooden scales. The lip follows the
 // surface exactly, then rolls out to a barely crowned central pin.
 for(const [z0,radius] of [[1.965,.049],[2.667,.055],[3.398,.049]]){
   const y0=hand(z0)[1];
   for(let sign of [-1,1]){
     for(const [mat,R0,R1,d1,d2] of [
       ['steel',.0001,.29,.0046,.0041],['brass',.29,.87,.0041,.0034],
       ['edge',.87,.935,.0034,.0025],['brass',.935,1,.0025,-.0008]
     ]){
       grid(mat,28,1,(u,v)=>{
         const r=radius*blend(R0,R1,v),z=z0+r*Math.cos(TAU*u),y=y0+r*Math.sin(TAU*u);
         const [rx,cy,ry,base]=hand(z),fy=spow((y-cy)/ry,1/expo);
         const w=base+(rx-base)*Math.pow(Math.max(0,1-fy*fy),expo*.5)+blend(d1,d2,v);
         return [sign*w,y,z,z,y]
       },sign<0,true)
     }
   }
 }
 return finish();
}

function coffeeMug(){
 const {grid,curve,blend,spow,unit,smooth,TAU,finish}=halbWorkshop();
 // Slight eccentricity from hand turning. Use one deformation through the
 // glaze, rim and inside surface so the joins stay watertight.
 function lathe(a,r,y){
   const amp=.28+.72*smooth(y/.8);
   const r1=r*(1+amp*(.0037*Math.cos(3*a-.8)+.0025*Math.sin(5*a+.3)))+.00125*r*Math.sin(55*y+.26*Math.cos(a));
   return [r1*Math.cos(a),y+.0028*amp*Math.sin(3*a+.13)*r*smooth(y/.12),r1*Math.sin(a),a/TAU,y]
 }
 // The wall runs out across the foot, up and over the lip, then inwards.
 const profile=[
   [.0001,.027], [.428,.027], [.458,.023], [.472,.014], [.477,.004], [.483,0],
   [.547,0], [.553,.002], [.559,.009], [.562,.02], [.563,.042], [.571,.054], [.587,.063],
   [.599,.071], [.612,.086], [.621,.111], [.628,.151], [.632,.201],
   [.636,.282], [.648,.441], [.662,.614], [.679,.802], [.695,.956], [.708,1.080],
   [.714,1.149], [.716,1.191], [.718,1.219], [.72,1.237], [.7195,1.248],
   [.717,1.258], [.711,1.268], [.704,1.2745], [.694,1.279], [.685,1.28],
   [.675,1.278], [.666,1.272], [.660,1.264], [.656,1.254], [.654,1.239], [.654,1.220],
   [.652,1.183],[.648,1.114],[.643,1.033],[.633,.94],[.604,.636],[.568,.24],[.561,.201],
   [.553,.178],[.534,.157],[.503,.14],[.465,.132],[.386,.128],[.0001,.127]
 ];
 for(const [mat,first,last] of [['ivory',0,11],['ceramic',11,29],['ivory',29,profile.length-1]]){
   grid(mat,112,last-first,(u,v,j,k)=>lathe(u*TAU,...profile[k+first]),true,true)
 }
 // Two continuous cubic sections support the slightly flattened pulled handle.
 function path(t){
   let pts=t<=.5?[[.62,.979],[.933,1.157],[1.199,1.069],[1.172,.746]]:
     [[1.172,.746],[1.145,.423],[.846,.176],[.595,.265]];
   let x=t<=.5?2*t:2*t-1,w=1-x;
   return [0,1].map(j=>pts[0][j]*w*w*w+3*pts[1][j]*x*w*w+3*pts[2][j]*x*x*w+pts[3][j]*x*x*x)
 }
 grid('ceramic',60,28,(u,v)=>{
   const [x,y]=path(u),p=path(u-.0005),q=path(u+.0005),dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);
   const root=Math.exp(-155*u*u)+Math.exp(-230*(1-u)**2);
   const r=(.085+.058*root+.012*Math.sin(TAU*u))*spow(Math.cos(TAU*v),.83);
   const py=y+dx/l*r,pz=(.115+.043*root)*spow(Math.sin(TAU*v),.88);
   // Flare the ends against the conical outside wall, so neither end
   // pierces the ceramic lining on its way into the body.
   const d=Math.min(u,1-u),seat=.612+.086*(py-.2)+.80*d;
   const px=blend(Math.sqrt(seat*seat-pz*pz),x-dy/l*r,smooth((d-.018)/.127));
   return [px,py,pz,u,v]
 },true,false,true);
 const level=1.119;
 function surface(r){
   return level+.017*Math.exp(-Math.max(0,.650-r)*130)
 }
 const liquidRing=[.00001,.30,.53,.572,.603,.617,.625,.636,.642,.647,.651,.654];
 grid('coffee',120,liquidRing.length-1,(u,v,j,k)=>{
   const a=TAU*u,r=liquidRing[k];return [r*Math.cos(a),surface(r),r*Math.sin(a),r*Math.cos(a),r*Math.sin(a)]
 },false,true);
 // Incomplete ribbons of foam follow the meniscus. A few individual
 // bubbles escape from each group toward the middle of the cup.
 let seed=7718;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const arcs=[[-.91,.87,.008],[1.08,.64,.02],[1.87,.347,.006],[2.44,1.25,.015],[4.01,.35,.006],[4.7,.412,.01]];
 for(const [start,span,thickness] of arcs){
   grid('crema',Math.ceil(span*82),3,(u,v)=>{
     const a=start+u*span;
     const w=thickness*Math.pow(.001+Math.sin(u*Math.PI),.67)*(1+.21*Math.cos(155*a)+.25*Math.sin(77*a)+.24*Math.sin(32*a));
     const r=.644-(1-v)*w;
     return [r*Math.cos(a),surface(r)+.0008+.0012*Math.sin(v*Math.PI),r*Math.sin(a),r,a]
   });
 }
 const placed=[];
 for(let j=0;j<480&&placed.length<155;j++){
   const [start,span,w]=arcs[(random()*arcs.length)|0],a=start+random()*span;
   const size=(.0021+.015*random()**3)*(j<120?1.65:.87);
   const rho=.644-size-w*3.7*random()**2*(.7+random());
   const x=rho*Math.cos(a),z=rho*Math.sin(a);
   if(placed.some(b=>(b.x-x)**2+(b.z-z)**2<(b.size+size)**2*.93))continue;
   placed.push({x,z,size});
   const rings=[[.0001,.63],[.4,.58],[.694,.449],[.84,.32],[.96,.18],[1,.07],[1.035,-.018]];
   const count=size>.011?12:7;
   // Amber edging around a darker reflective surface.
   const fill=random()<.21||size<.0048?'crema':'coffee';
   for(const [mat,k0,k1] of [[fill,0,3],['crema',3,6]]){
     grid(mat,count,k1-k0,(u,v,j,k)=>{
       const [r,h]=rings[k+k0],px=x+size*r*Math.cos(u*TAU),pz=z+size*r*Math.sin(u*TAU);
       return [px,surface(Math.hypot(px,pz))+.0009+size*h,pz,px,pz]
     },false,true);
   }
 }
 return finish();
}
