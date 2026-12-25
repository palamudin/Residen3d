  // Plastic hinges in the floor, rails and box sections. Work above yield
  // changes the *rest* angles. Contact velocity and orientation are never
  // changed by the visual set. A subsequent strike may fold the other end.
  bend(h){
   const {energy,x,y,z,nx,ny,nz}=h;
   if(energy<=8500)return;
   const end=sign(z)||1,arm=abs(z),top=smooth((y-.70)/.54);
   const load=(1-exp(-(energy-8500)/155000))*smooth((energy-8500)/15000);
   const own=smooth((arm-.14)/.91),axial=max(0,-nz*end),edge=cap(x/.85,-1,1);
   const take=(v,q,span)=>v+span*Math.tanh(q/span)*(1-cap(v*sign(q)/span));
   const beams=this.beams??=new Float32Array(24);
   // A persistent left and right hinge at each end. Never reassign
   // damage from an earlier hit when the other side is loaded later.
   const bias=railBias(x,nx,ny,nz,h.kind);
   for(let i=0;i<4;i++){
    const b=6*i,e=i>=2?1:-1,side=i%2?1:-1;
    const far=1-.963*max(0,-side*bias);
    const bay=1-.79*abs(nx*bias)*(1-smooth((arm-.2)/1.37));
    const local=(e===end?1:1-own)*far*bay;
    if(local===0)continue;
    const u=local*load,lat=nx*(1.57*own-.65)-.38*edge*axial;
    const up=ny*(1.47*own-.52)+axial*(.36+.43*cap((.55-y)/.54,-1,1));
    beams[b]=take(beams[b],u*.48*lat*(1-.36*abs(bias)),.58);
    beams[b+1]=take(beams[b+1],u*.57*up*(1-.44*abs(bias)),.65);
    beams[b+2]=take(beams[b+2],u*.47*(edge*ny-(y-.37)*nx),.47);
    beams[b+3]=take(beams[b+3],u*axial,.98);
    beams[b+4]=take(beams[b+4],u*axial*abs(bias),.89);
    beams[b+5]=take(beams[b+5],u*ny*(1-top)*smooth((1.24-arm)/.88),.85)
   }
   this.frameSet=max(this.frameSet||0,load);
   if(top&&ny<0)this.roofSet=max(this.roofSet,.64*load*top*-ny)
  }
  // Blend left and right set across the crossmember, including
  // floor fixtures, sills, pillar bases, suspension pickups and glazing.
  warp(d,end=d.length){
   const b=this.beams;
   if(!b)return;
   for(let j=0;j<end;j+=3){
    const x=r[j],y=r[j+1],z=r[j+2],e=z>=0?1:-1,a=abs(z),k=z>=0?12:0;
    const right=smooth((x+.46)/.92),left=1-right;
    const joint=i=>b[k+i]*left+b[k+i+6]*right;
    const u=cap((a-.25)/1.05),turn=u*u*(3-2*u);
    // Integral of the hinge ramp along the member.
    const lever=1.05*u*u*u*(1-.5*u)+max(0,a-1.30);
    const twist=joint(2)*turn,co=Math.cos(twist),si=Math.sin(twist);
    const X=x+d[j],Y=y+d[j+1]-.40;
    const xa=X*co-Y*si,ya=X*si+Y*co;
    const yaw=joint(0),pitch=joint(1),scale=Math.hypot(yaw,pitch);
    const reach=lever*(scale>1e-6?Math.sin(scale)/scale:1);
    const fold=cap((a-.76)/1.49);
    const axial=cap(joint(3));
    const knee=1-abs(2*fold-1),crease=1-abs(knee*2-1);
    const low=smooth((.94-y)/.53);
    // Accordion folds in the loaded rail, radiused along each side.
    const ridge=axial*(.19*knee-.097*crease)*low;
    const lateral=xa-X+reach*yaw+sign(x)*ridge*.60;
    const vertical=ya-Y+reach*pitch+ridge+.21*joint(5)*low*smooth((1.24-a)/.99);
    const retreat=(1-Math.cos(scale))*lever+turn*((xa-.46*(right-left)*joint(4))*yaw+ya*pitch);
    const shorten=axial*fold*(.36+.15*low)*(1-cap(-e*d[j+2]/1.42));
    // Tight radius folds must not invert a cross section through the core.
    d[j]=cap(d[j]+lateral,-.88-.33*max(0,x),.88+.33*max(0,-x));
    d[j+1]=cap(d[j+1]+vertical,-.33-.58*y,1.06);
    d[j+2]+=e*cap(-retreat-shorten,-max(0,a*.79+d[j+2]*e),.33);
   }
  }
