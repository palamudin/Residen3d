 // Accumulate only displaced film. Throw more to the outside of a slide.
 // Scratch holds (row, column, signed weight) over one tyre sweep.
 // A 1.6 m step and at most .35 rad yaw fit in a 65 by 45 cell stencil.
 const lobes=new Float64Array(65*45*3);
 function smear(bank,rev,a,b,u,v,ds,rad,drive,ratio){
  const pad=.185+1.83*rad,inv=1/ds;
  const start=Math.max(5,Math.ceil(20*(a+Math.min(0,u)-pad)+128));
  const end=Math.min(251,20*(a+Math.max(0,u)+pad)+128);
  let left=0,right=0,wl=0,wr=0,n=0;
  for(let j=Math.ceil(12*(b+Math.min(0,v)-pad));j<=12*(b+Math.max(0,v)+pad);j++){
   const dz=j/12-b;
   let page=bank.get(j>>5);
   for(let i=start;i<=end;i++){
    const dx=(i-128)*.05-a,side=(dx*v-dz*u)*inv,along=(dx*u+dz*v)*inv;
    const r=Math.abs(side)/rad;
    if(r>=1.83||along<=-.185||along>=ds+.185)continue;
    const dose=wheelCDF(along/.185)-wheelCDF((along-ds)/.185);
    if(r>=1.04){
     const weight=dose*(1-smooth(.05,.435,Math.abs(1.39-r)))*(.85+.30*hash01(i,j));
     if(weight<1e-6)continue;
     if(side<0)wl+=weight;else wr+=weight;
     lobes[n++]=j;lobes[n++]=i;lobes[n++]=side<0?-weight:weight;continue
    }
    const force=(1-smooth(.41,1.04,r))*drive*dose*(.83+.34*hash01(i,j));
    if(force<.0001)continue;
    const k=((j&31)<<8)+i,old=page?page.bytes[k]-128:0;
    if(old===127)continue;
    const x=(i-128)*.05,depth=sealedDepth(j/12,x),film=depth-.00045;
    const was=sealedLift(x,old/127,depth);
    if(was<=.00045)continue;
    const amount=old<0?film-old*.031/127:film*(1-old/127);
    const h=amount*Math.exp(-force);
    const val=Math.round(lim(127*(film-h)/(h>film?.031:film),old,127));
    if(val===old)continue;
    if(!page){page={bytes:neutral.slice(),rev,bank,key:j>>5,rainAge:0};bank.set(page.key,page)}
    page.bytes[k]=128+val;page.rev=rev;
    const swept=was-sealedLift(x,val/127,depth);
    const out=lim(.5+.34*side/rad-.37*ratio,.05,.95);
    left+=swept*(1-out);right+=swept*out
   }
  }
  // Quantize only at the ledger boundary. Carry rounding error to the
  // next recipient on that side. Unbanked material leaves in the spray.
  const retained=.86-.16*Math.abs(ratio);
  let lc=0,rc=0;
  for(let j=0;j<n;j+=3){
   const row=lobes[j],i=lobes[j+1],weight=lobes[j+2],l=weight<0;
   const k=((row&31)<<8)+i,x=(i-128)*.05;
   let page=bank.get(row>>5);
   const old=page?page.bytes[k]-128:0;
   if(old>0||old<=-89||Math.abs(x)>=5.95)continue;
   const target=retained*(l?-weight*left/wl:weight*right/wr)*127/.031+(l?lc:rc);
   const units=Math.max(0,Math.round(target));
   if(l)lc=target-units;else rc=target-units;
   if(!units)continue;
   if(!page){page={bytes:neutral.slice(),rev,bank,key:row>>5,rainAge:0};bank.set(page.key,page)}
   page.bytes[k]=128+Math.max(-89,old-units);page.rev=rev
  }
 }
