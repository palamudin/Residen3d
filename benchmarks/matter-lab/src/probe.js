// Microscopic tensile test. Eight laterally periodic (001) planes of an ideal
// face-centred cubic crystal. By translational symmetry every atom in one plane
// has the same z force. The shell sum below represents all such equivalent sites.
// Length = pair equilibrium spacing, energy = well depth. Only normal relaxation.
// The reduced 12-6 potential is a generic surrogate, NOT a silicate force field.
function bakePullTest(){
 const rc=2.4,cut=rc**-6,dc=12*(cut-cut*cut)/rc;
 const shells=[[],[]],P=8,N=64,steps=16;
 for(let p=0;p<2;p++){
  const counts=new Map();
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)if(((i+j)&1)===p){
    const xy=(i*i+j*j)/2;
    if(xy<rc*rc)counts.set(xy,1+(counts.get(xy)||0));
  }
  for(let [r2,num] of counts)shells[p].push(r2,num);
 }
 const data=[],maxPull=[];
 for(let h=0;h<=steps;h++){
  const affinity=.1+.9*h/steps,z=Float64Array.from({length:P},(_,i)=>(i-3.5)*.69),f=new Float64Array(8);
  let traction=[],opening=[],energy=[],lo,hi,initial,baseline;
  function forces(){
   let e=0;f.fill(0);
   for(let a=0;a<7;a++)for(let b=a+1;b<P;b++){
     const dz=z[b]-z[a];if(dz>=rc)break;
     const list=shells[(b-a)&1],eps=a<4&&b>=4?affinity:1;
     let force=0;
     for(let k=0;k<list.length;k+=2){
       const r2=list[k]+dz*dz;if(r2>=rc*rc)continue;
       const r=Math.sqrt(r2),inv=1/r2,x=inv*inv*inv,mult=list[k+1]*eps;
       e+=mult*(x*x-2*x-cut*cut+2*cut-(r-rc)*dc);
       force+=mult*(12*x*(1-x)*inv-dc/r)*dz;
     }
     f[a]+=force;f[b]-=force;
   }
   return e;
  }
  // Free relaxation, then monotone displacement with the outer planes clamped.
  for(let i=0;i<450;i++){
    forces();for(let j=0;j<8;j++)z[j]+=.00112*f[j];
  }
  lo=z[0];hi=z[7];initial=z[4]-z[3];baseline=forces();
  for(let i=0;i<=N;i++){
   z[0]=lo-i/(2*N);z[7]=hi+i/(2*N);
   for(let it=0;it<190;it++){
    forces();for(let j=1;j<7;j++)z[j]+=.00112*f[j];
   }
   energy.push(Math.max(0,forces()-baseline));
   opening.push(Math.max(0,z[4]-z[3]-initial));
   traction.push(Math.max(0,(f[0]-f[7])*.5));
  }
  let pk=Math.max(...traction);maxPull.push(pk);
  data.push({affinity,traction,opening,energy,pk});
 }
 const full=maxPull[steps];
 // Each interpolated entry returns the remaining load path of a contact.
 // The bridge from a voxel's mismatch to imposed grip displacement is heuristic.
 const loss=new Float32Array((steps+1)*(N+1));
 for(let i=0;i<=steps;i++){
   const row=data[i],peak=row.traction.indexOf(row.pk);
   for(let j=0;j<=N;j++){
     let fraction=row.energy[j]/row.energy[N];
     let failed=j<=peak?0:1-row.traction[j]/row.pk;
     loss[i*(N+1)+j]=Math.min(1,.56*fraction+.44*failed);
   }
 }
 return {data,loss};
}
function bondLoss(loss,strength,demand){
 const p=Math.min(15.999999,Math.max(0,(strength-.10)*16/.9)),k=p|0;
 const q=Math.min(63.99999,Math.max(0,demand*64)),t=q|0;
 const i=k*65+t,b=q-t;
 const a=loss[i]+(loss[i+1]-loss[i])*b, c=loss[i+65]+(loss[i+66]-loss[i+65])*b;
 return a+(p-k)*(c-a)
}
