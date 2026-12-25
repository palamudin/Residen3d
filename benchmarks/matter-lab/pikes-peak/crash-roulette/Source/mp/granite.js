  // Inverse sheared ellipsoid matrix in the solver's local frame. Unit
  // sphere tests then work on crowned bends and the free-flight plane.
  function projectRocks(b,c,lane){
    const {center,axes}=treeFrame(lane,c.x,b.y);
    let count=0;
    for(const o of b.nearRocks){
      const dx=center[0]-o.x,dy=center[1]-o.y,dz=center[2]-o.z;
      if(dx*dx+dz*dz>(o.R+2.65)**2||abs(dy)>o.h+o.R*(abs(o.tx)+abs(o.tz))+2.65)continue;
      const t=b.rockFrames[count]||(b.rockFrames[count]=new Float64Array(12));count++;
      for(let i=0;i<4;i++){
        const x=i<3?axes[i][0]:dx,y=i<3?axes[i][1]:dy,z=i<3?axes[i][2]:dz;
        t[i]=(o.c*x+o.s*z)/o.a;
        t[4+i]=(y-x*o.tx-z*o.tz)/o.h;
        t[8+i]=(o.c*z-o.s*x)/o.b
      }
    }
    b.rockCount=count
  }
  // Ray/ellipsoid upper root. A tyre may roll onto a small stone or land
  // on top of an outcrop. Vertical walls belong to the shell solver.
  function rockBed(b,x,z,bed){
    const limit=max(bed+.26,b.y-.15);
    for(let i=0;i<b.rockCount;i++){
      const t=b.rockFrames[i];
      const X=t[0]*x+t[2]*z+t[3],Y=t[4]*x+t[6]*z+t[7],Z=t[8]*x+t[10]*z+t[11];
      const d=t[1]*t[1]+t[5]*t[5]+t[9]*t[9],v=t[1]*X+t[5]*Y+t[9]*Z;
      const det=v*v-d*(X*X+Y*Y+Z*Z-1);
      if(det<=0)continue;
      const h=b.y+(Math.sqrt(det)-v)/d;
      if(h>bed&&h<=limit)bed=h
    }
    return bed
  }
  function graniteHits(b,pts,push){
    const w=b.rockVerts;
    for(let m=0;m<b.rockCount;m++){
      const t=b.rockFrames[m];
      for(let i=0;i<pts.length;i++){
        const p=pts[i],j=i*3;
        w[j]=t[0]*p[0]+t[1]*p[1]+t[2]*p[2]+t[3];
        w[j+1]=t[4]*p[0]+t[5]*p[1]+t[6]*p[2]+t[7];
        w[j+2]=t[8]*p[0]+t[9]*p[1]+t[10]*p[2]+t[11]
      }
      let best=1,hit;
      for(let j=0;j<trunkEdges.length;j+=2){
        const i=trunkEdges[j],k=trunkEdges[j+1],a=3*i,d=3*k;
        const x=w[a],y=w[a+1],z=w[a+2];
        if(min(x,w[d])>1||max(x,w[d])< -1||min(y,w[d+1])>1||max(y,w[d+1])< -1||
           min(z,w[d+2])>1||max(z,w[d+2])< -1)continue;
        const u=w[d]-x,v=w[d+1]-y,f=w[d+2]-z;
        const l=cap(-(x*u+y*v+z*f)/max(1e-14,u*u+v*v+f*f));
        const X=x+l*u,Y=y+l*v,Z=z+l*f,q=X*X+Y*Y+Z*Z;
        if(q>=best||q<1e-14)continue;
        best=q;
        // Transform the gradient by the inverse transpose. Use the
        // compressed shell position for both the impulse arm and dent.
        const n=[t[0]*X+t[4]*Y+t[8]*Z,t[1]*X+t[5]*Y+t[9]*Z,t[2]*X+t[6]*Y+t[10]*Z];
        const p=b.hull[i].map((e,g)=>lerp(e,b.hull[k][g],l));
        const r=Math.sqrt(q);
        hit=[min(.12,(1-r)*r/magnitude(n)),p,b.offset(p),Vnorm(n)]
      }
      if(hit)push(...hit,.085,.53,'rock')
    }
  }
