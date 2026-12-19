// All numerical values below are illustrative, dimensionless model coefficients.
// Coordinates wrap in x and y. Depth has free boundaries.
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t, sat=v=>clamp(v);
function rand32(seed){let h=seed|0;return ()=>{h=h+0x6D2B79F5|0;let t=h;t=Math.imul(t^t>>>15,1|t);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296}}
function hash(i){i=Math.imul(i^i>>>16,0x7feb352d);i=Math.imul(i^i>>>15,0x846ca68b);return ((i^i>>>16)>>>0)/4294967296}
const W=160,A=W*W,Z=84,TH=40,COUNT=A*Z;
const F=n=>new Float32Array(n),I=n=>new Int32Array(n),B=n=>new Uint8Array(n);
// phase, RGB for diffuse reflectance, cohesion, roughness, contraction, softening offset
const phases=[
 ['Glass',36,40,48,.80,.19,.56,0],
 ['Quartz',160,160,155,.93,.34,.53,.036],
 ['Feldspar',229,204,174,.78,.54,.72,.005],
 ['Mica',43,42,43,.50,.35,.92,-.05],
 ['Pyroxene',72,78,74,.88,.62,.68,.048],
 ['Oxide',148,73,44,.65,.72,.82,-.022]
];
// Contact work multipliers for pairs of phases, including unlike grain boundaries
const pairs=[[.84,.66,.65,.44,.62,.47],[.66,1,.73,.46,.71,.56],[.65,.73,1,.54,.66,.62],[.44,.46,.54,1,.52,.58],[.62,.71,.66,.52,1,.76],[.47,.56,.62,.58,.76,1]];
// heat, nucleation propensity, growth, melt fraction, mobility, relative bond strength
const lut=[[0,0,0,0,0,1],[.30,0,0,0,0,.98],[.43,.13,.05,0,0,.94],[.55,1,.26,0,0,.82],[.64,.57,.55,.025,.001,.68],[.72,.18,.84,.13,.012,.47],[.80,.04,1,.39,.105,.26],[.88,.006,.7,.79,.44,.09],[.94,0,.18,.97,.8,.02],[1,0,0,1,1,0]];
function tab(t,c){let k=1;while(k<lut.length-1&&t>lut[k][0])k++;const a=lut[k-1],b=lut[k];return mix(a[c],b[c],sat((t-a[0])/(b[0]-a[0])))}
const lookup=Array.from({length:6},(_,c)=>Float32Array.from({length:1025},(_,t)=>tab(t/1024,c)));
const key=t=>clamp((t*1024+.5)|0,0,1024);
const recipes=[
 {name:'Granite',mix:[.33,.45,.201,.016,.003],grain:18,gas:2,path:0,heat:0,slope:18},
 {name:'Basalt',mix:[.018,.217,.14,.6,.025],grain:26,gas:25,path:1,heat:0,slope:18},
 {name:'Porphyry',mix:[.16,.43,.085,.055,.27],grain:47,gas:8,path:2,heat:0,slope:18},
 {name:'Lava',mix:[.018,.217,.14,.6,.025],grain:26,gas:25,path:1,heat:96,slope:55}
];
const paths=['Slow','Fast','Staged','Quench'];
const DX=I(A),MX=I(A),DY=I(A),MY=I(A);
for(let i=0;i<A;i++){DX[i]=(i%W===W-1?1-W:1);MX[i]=(i%W===0?W-1:-1);DY[i]=i>=A-W?W-A:W;MY[i]=i<W?A-W:-W}
function cycle(path){
 let t=[];
 function ramp(n,a,b){for(let i=0;i<n;i++)t.push(mix(a,b,(i+.5)/n))}
 if(path===0)ramp(58,.942,.45);
 if(path===1)ramp(13,.942,.45);
 if(path===2){ramp(19,.942,.782);ramp(9,.782,.43)}
 if(path===3)ramp(2,.942,.36);
 return t;
}
// Deterministic 3D nucleation, anisotropic front propagation, contact relaxation,
// gas exsolution and constrained shrinkage. All slices come from this one volume.
function grow(cfg,progress=()=>{}){
 progress('Sampling particle bonds',.01);
 const {seed,mat,grain,gas,path}=cfg,weights=recipes[mat].mix;
 let R=rand32(seed+211);
 const pull=bakePullTest(),strength=(cfg.binding??100)/100;
 let id=I(COUNT),type=B(COUNT),orientation=B(COUNT),tone=B(COUNT),phase=B(COUNT);
 const pore=B(COUNT),stress=B(COUNT),front=I(COUNT),times=cycle(path),stats=[];
 let tail=0,head=0,ng=0;
 const dirs=I(6),adh=F(36);
 for(let i=0;i<6;i++)for(let j=0;j<6;j++)adh[i*6+j]=clamp(pairs[i][j]*strength*Math.sqrt(phases[i][4]*phases[j][4]),.1,1);
 function closest(i){const a=i%A;dirs[0]=DX[a];dirs[1]=MX[a];dirs[2]=DY[a];dirs[3]=MY[a];dirs[4]=i<COUNT-A?A:0;dirs[5]=i>=A?-A:0}
 const seedRate=1/Math.pow(1.08+grain*.104,3);
 progress('Nucleating crystals',.03);
 for(let step=0;step<times.length;step++){
   let t=times[step],growRate=tab(t,2),undercool=tab(t,1);
   // Earlier nuclei have more time to grow. Large undercooling permits a burst of late nucleation.
   const density=path===0?((.21+undercool*.9)*(1+4.3*(1-grain/100)**4)):path===3?.06:path===2&&step<19?.68:path===2?29:4.3;
   let births=COUNT*seedRate*density*(.047*growRate+undercool*.41);
   for(let k=0;k<births;k++){
     const i=(R()*COUNT)|0;if(id[i])continue;
     let u=R(),p=1;while(p<5&&u>weights[p-1]){u-=weights[p-1];p++}
     ng++;type[ng]=p;orientation[ng]=R()*3|0;tone[ng]=R()*256|0;
     phase[i]=p;id[i]=ng;front[tail++]=i;
   }
   // Only process exposed sites. Each existing site has a chance to recruit its neighbours this tick.
   const end=tail;let pending=0;
   for(let p=0;p<end;p++){
     const i=front[p],g=id[i],s=type[g],axis=orientation[g];
     closest(i);let bare=false;
     for(let d=0;d<6;d++){
       const j=i+dirs[d];if(id[j])continue;
       const bias=(d>>1)===axis?(s===3?.18:s===2?.99:.84):(s===3?.91:s===2?.49:.69);
       if(R()<growRate*bias*(.82+.22*phases[s][4])){id[j]=g;phase[j]=s;front[tail++]=j}
       else bare=true;
     }
     if(bare)front[pending++]=i;
   }
   head+=end-pending;front.copyWithin(pending,end,tail);tail+=pending-end;
   stats.push([t,ng,(head+tail)/COUNT]);
   if(!(step%4))progress('Growing grains',.06+.43*(step+1)/times.length);
 }
 // Zero-temperature random-site Potts relaxation at the interfaces.
 stats.push([0,ng,(head+tail)/COUNT]);
 progress('Relaxing interfaces',.51);
 const sweeps=[3,1,2,0][path];
 for(let k=0;k<sweeps*COUNT;k++){
    let i=R()*COUNT|0,g=id[i];if(!g)continue;closest(i);
    let j=i+dirs[R()*6|0],h=id[j];if(!h||h===g)continue;
    const a=type[g]*6,b=type[h]*6;let delta=0;
    for(let d=0;d<6;d++){
      let m=i+dirs[d],u=id[m],v=phase[m];
      delta+=((u===h)?1.25:adh[b+v])-((u===g)?1.25:adh[a+v]);
    }
    if(delta>.001||(delta>-.05&&R()<.18)){id[i]=h;phase[i]=type[h]}
 }
 // Distributed gas pockets. Spherical embryos expand until the gas budget runs out.
 progress('Trapping gas',.61);
 R=rand32(seed+1719);
 let budget=COUNT*gas*.0026,voids=0;
 while(budget>0){
   const x=R()*W,y=R()*W,z=R()*Z,r=.48+Math.pow(R(),3)*(1.2+gas*.095);
   budget-=4.18879*r*r*r;const rr=Math.ceil(r);
   for(let k=Math.max(0,(z|0)-rr);k<=Math.min(Z-1,(z|0)+rr);k++){
    for(let v=(y|0)-rr;v<=(y|0)+rr;v++)for(let u=(x|0)-rr;u<=(x|0)+rr;u++){
      const d=Math.sqrt((u-x)**2+(v-y)**2+(k-z)**2),i=k*A+((v+W)%W)*W+(u+W)%W;
      const f=sat(.5+(r-d)*.91+(1-phases[phase[i]][4])*.27);
      if(f>pore[i]/255)pore[i]=f*255;
    }
   }
 }
 // A scalar eigenstrain field, constrained by six contacts per voxel. Weak bonds
 // and thermal mismatch concentrate damage. This is not a tensor FEM solve.
 progress('Resolving contraction',.69);
 let strain=F(COUNT),next=F(COUNT);
 for(let i=0;i<COUNT;i++)strain[i]=phases[phase[i]][6]+.12*tone[id[i]]/255;
 const natural=Float32Array.from(strain);
 for(let n=0;n<6;n++){
   for(let i=0;i<COUNT;i++){
    closest(i);const p=phase[i],g=id[i];let sum=0,w=0;
    for(let d=0;d<6;d++){
      let j=i+dirs[d],b=1;
      if(id[j]!==g){
       b=adh[6*p+phase[j]];
       if(n>1)b*=1-.74*Math.max(stress[i],stress[j])/255;
      }
      b*=1-pore[j]/255;
      sum+=b*strain[j];w+=b;
    }
    next[i]=(sum+1.8*(phases[p][6]+.12*tone[g]/255))/(w+1.8);
   }
   const tmp=strain;strain=next;next=tmp;
   progress('Resolving contraction',.69+.042*(n+1));
   if(n!==1&&n!==3&&n!==5)continue;
   // Parser: local mismatch and phase pair -> opening and affinity -> damage.
   // Return lost contact strength to the next strain-relaxation pass.
 for(let i=0;i<COUNT;i++){
    closest(i);let p=phase[i],g=id[i],peak=0;
    const mismatch=Math.abs(strain[i]-phases[p][6]-.12*tone[g]/255);
    for(let d=0;d<6;d++){
      let j=i+dirs[d];if(id[j]===g)continue;
      const b=adh[6*p+phase[j]];
      const local=.5*(mismatch+Math.abs(strain[j]-natural[j]))+Math.abs(strain[i]-strain[j])*.62;
      const separation=(.042+local*1.86+.22*Math.abs(natural[i]-natural[j])+(pore[i]+pore[j])*.00031)/(.52+.81*b);
      peak=Math.max(peak,bondLoss(pull.loss,b,separation));
    }
    stress[i]=Math.max(stress[i],Math.round(255*peak));
    if(n===5&&pore[i]>127)voids++;
   }
 }
 progress('Exposing the section',.98);
 return {pull,id,phase,tone:tone.slice(0,ng+1),orientation:orientation.slice(0,ng+1),stress,pore,ng,stats,voids};
}
