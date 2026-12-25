    spin(h,frame,useMid){
      const L=this.L;
      if(!useMid){
        const omega=this.inertia(L),rate=magnitude(omega);
        const axis=rate>1e-10?Vmul(omega,1/rate):[0,1,0];
        this.basis=this.basis.map(v=>frame(axisSpin(v,axis,h*rate)));
        return
      }
      // A contact impulse can raise the rate after the tick was subdivided.
      const n=Math.max(1,Math.ceil(h*magnitude(L)/(.24*moment[2])));
      const a=h/(2*n*moment[0]),b=h/(2*n*moment[1]),c=h/(2*n*moment[2]);
      const eps=1e-23*(1+dot3(L,L));
      for(let i=0;i<n;i++){
        // Implicit midpoint for angular momentum in the principal frame.
        const l=dot3(this.basis[0],L),m=dot3(this.basis[1],L),r=dot3(this.basis[2],L);
        let x=l,y=m,z=r;
        for(let j=0;j<12;j++){
          const X=l+(c-b)*y*z,Y=m+(a-c)*z*x,Z=r+(b-a)*x*y;
          const e=(X-x)**2+(Y-y)**2+(Z-z)**2;
          x=X;y=Y;z=Z;
          if(e<eps)break
        }
        // Cayley rotation by the same midpoint. No angular speed clamp.
        const w=this.offset([a*x,b*y,c*z]),k=2/(1+dot3(w,w));
        this.basis=this.basis.map(p=>{
          const t=cross3(w,p),q=add(p,add(t,cross3(w,t)),k);
          return i+1===n?frame(q):q
        })
      }
    }
