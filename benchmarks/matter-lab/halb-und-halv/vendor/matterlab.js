// All numerical values below are illustrative, dimensionless model coefficients.
// Coordinates wrap in x and y. Depth has free boundaries.
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t, sat=v=>clamp(v);
function rand32(seed){let h=seed|0;return ()=>{h=h+0x6D2B79F5|0;let t=h;t=Math.imul(t^t>>>15,1|t);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296}}
function hash(i){i=Math.imul(i^i>>>16,0x7feb352d);i=Math.imul(i^i>>>15,0x846ca68b);return ((i^i>>>16)>>>0)/4294967296}

// Bounded 3-D Voronoi cells. Clip a shared half-space in logical coordinates.
// Rings tile the first axis. Timber stretches this axis before computing forces.
function makeCells(form, material, seed, air) {
 const rand=rand32(seed+54937), ring=form===3, wood=material===0;
 const [nx,ny,nz]=[[26,7,7],[13,12,12],[4,29,4],[42,12,3]][form];
 const ax=wood&&form===0?1.55:1, ay=wood&&form===0?.79:1, az=ay;
 const radius=nx/(Math.PI*2),sides=ring?radius+nz/2:0;
 const dims=[ring?sides*2:nx*ax,ny*ay,ring?sides*2:nz*az];
 const map=(x,y,z)=>ring?[(radius+z)*Math.sin(x/radius),y,(radius+z)*Math.cos(x/radius)]:[x*ax+(form===2?.175*Math.cos(Math.PI*y/ny):0),y*ay,z*az];
 const sites=[],ids=new Int32Array(nx*ny*nz), particles=[],faces=[],bonds=[];
 const idx=(x,y,z)=>x+nx*(y+ny*z);
 let missing=0;
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   const i=idx(x,y,z), jitter=()=>.57*(rand()-.5);
   const point=[x+.5-nx*.5+jitter(),y+.5-ny*.5+jitter(),z+.5-nz*.5+jitter()];
   sites.push(point);
   const inside=y>0&&y<ny-1&&z>0&&z<nz-1&&(ring||x>0&&x<nx-1);
   const flaw=rand(), grain=rand(), voidRoll=rand();
   if(inside&&voidRoll<.0045*air){ids[i]=-1;missing++;continue}
   ids[i]=particles.length;
   const density=.55*grain+.45*(.5+.5*Math.sin(y*.91+z*1.71+.25*x));
   particles.push({pos:map(...point),flaw,grain,density,edge:0,top:0,base:0,inner:0,outer:0,local:point});
 }
 const offsets=[];
 for(let z=-2;z<=2;z++)for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)if(x||y||z)offsets.push([x,y,z]);
 offsets.sort((a,b)=>a[0]**2+a[1]**2+a[2]**2-b[0]**2-b[1]**2-b[2]**2);
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const len=a=>Math.sqrt(dot(a,a));
 const unit=a=>{const n=len(a)||1;return [a[0]/n,a[1]/n,a[2]/n]};
 const joint=new Map();
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   const h=idx(x,y,z),id=ids[h];if(id<0)continue;
   const site=sites[h],obj=particles[id],poly=[];
   for(let k=0;k<3;k++)for(let sign of [-1,1]){
     let l=(k+1)%3,m=(k+2)%3;
     let coord=sign*[nx,ny,nz][k]*.5-site[k];
     let b=(ring&&k===0)||Math.abs(coord)>1.94;
     if(b)coord=sign*1.94;
     let p=[];
     for(let [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
       let a=[0,0,0];a[k]=coord;a[l]=(ring&&l===0)?u*1.94:u*Math.min(1.94,[nx,ny,nz][l]*.5-u*site[l]);a[m]=(ring&&m===0)?v*sign*1.94:v*sign*Math.min(1.94,[nx,ny,nz][m]*.5-v*sign*site[m]);p.push(a)
     }
     poly.push({p,j:b?-8:-1-2*k-(sign>0?1:0)})
   }
   for(const [du,dv,dw] of offsets){
     let xx=x+du,yy=y+dv,zz=z+dw,shift=0;
     if(yy<0||zz<0||yy>=ny||zz>=nz)continue;
     if(xx<0||xx>=nx){if(!ring)continue;shift=xx<0?-nx:nx;xx-=shift}
     const t=idx(xx,yy,zz),normal=sub(sites[t],site);normal[0]+=shift;
     const dist=dot(normal,normal)*.5;if(dist>3.95)continue;
     let cut=[],out=false;
     for(let k=poly.length-1;k>=0;k--){
       const p=poly[k].p;
       let a=p[p.length-1],da=dot(a,normal)-dist,q=null;
       for(let n=0;n<p.length;n++){
         const b=p[n],db=dot(b,normal)-dist;
         if(!q&&(da>0||db>0))q=p.slice(0,n);
         if((da>0)!==(db>0)){
           let f=da/(da-db);
           const s=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f];
           q.push(s);if(!cut.some(c=>Math.abs(c[0]-s[0])+Math.abs(c[1]-s[1])+Math.abs(c[2]-s[2])<1e-6))cut.push(s)
         }
         if(q&&db<=0)q.push(b);
         a=b;da=db
       }
       if(q){out=true;if(q.length<3)poly.splice(k,1);else poly[k].p=q}
     }
     if(!out||cut.length<3)continue;
     const u=unit(cross(normal,Math.abs(normal[0])>.7?[0,1,0]:[1,0,0])),v=unit(cross(normal,u));
     const cen=[0,0,0];for(const pt of cut)for(let k=0;k<3;k++)cen[k]+=pt[k]/cut.length;
     for(const a of cut){let d=sub(a,cen);a.rad=Math.atan2(dot(d,v),dot(d,u))}
     cut.sort((a,b)=>a.rad-b.rad);
     poly.push({p:cut,j:ids[t]<0?-7:ids[t]})
   }
   for(const {p,j} of poly){
     const verts=p.map(a=>map(a[0]+site[0],a[1]+site[1],a[2]+site[2]));
     let normal=[0,0,0];
     for(let k=1;k<verts.length-1;k++){
       let n=cross(sub(verts[k],verts[0]),sub(verts[k+1],verts[0]));
       for(let l=0;l<3;l++)normal[l]+=.5*n[l]
     }
     let area=len(normal);
     if(area<.00002)continue;
     normal=unit(normal);
     if(dot(sub(verts[0],obj.pos),normal)<0){normal=normal.map(a=>-a);verts.reverse()}
     let link=-1;
     if(j>=0){
       const a=Math.min(j,id),b=Math.max(j,id),key=a*4096+b;
       if(!joint.has(key)){
         joint.set(key,bonds.length);
         bonds.push({a,b,area,noise:rand()});
       }
       link=joint.get(key);
     }else{
       obj.edge+=area;
       if(j===-3)obj.base=area;
       if(j===-4)obj.top=area;
       if(j===-5)obj.inner=area;
       if(j===-6)obj.outer=area;
     }
     faces.push({id,j,verts,normal,link});
   }
 }
 return {particles,faces,bonds,dims,form,material,seed,air,missing}
}

