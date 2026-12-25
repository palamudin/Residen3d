    // Rotate the full phase state between two orthonormal frames. The COM
    // stays at its world position when we depart or regain a road.
    rebase(c,from,to,s,x,off){
      const src=treeFrame(from,c.x,this.y),dst=treeFrame(to,x,0);
      const rotate=v=>{
        const w=Vadd(Vadd(Vmul(src.axes[0],v[0]),Vmul(src.axes[1],v[1])),Vmul(src.axes[2],v[2]));
        return dst.axes.map(u=>dot3(u,w))
      };
      this.basis=this.basis.map(rotate);this.v=rotate(this.v);this.L=rotate(this.L);
      this.y=src.center[1]-dst.center[1];
      c.s=s;c.x=x;c.off=off;c.runout=0;
      const f=this.basis[2];c.yaw=Math.atan2(f[0],f[2]);
      if(!off)c.prevS=s,c.prevX=x,c.prevYaw=c.yaw;
      return to
    }
    freeFrame(c,lane){
      if(!c.off){
        if(abs(c.x)<9.4)return lane;
        return this.rebase(c,lane,fallLane(c,0),c.s,c.x,true)
      }
      const free=fallLane(c),p=at(free,c.x,this.y),near=nearest(p[0],p[2],true);
      // Rejoin only within the actual ribbon, near its elevation. A car
      // flying above a lower road must not be steered by that road.
      if(near[0]>7.75||abs(p[1]-near[1])>3.8)return free;
      let s=near[2];
      for(let j=0;j<4;j++){
        const t=road(s),rel=Vsub(p,t.p),x=rel[0]*t.right[0]+rel[2]*t.right[2];
        const z=rel[0]*t.right[2]-rel[2]*t.right[0];
        if(abs(z)<.002&&abs(x)<7.8)return this.rebase(c,free,t,s,x,false);
        s=cap(s+z/max(.45,1-t.curvature*x),0,END)
      }
      return free
    }
    // Global terrain under a patch in the departure frame (metres).
    terrain(x,z){
      const {p,right:r,d}=this.anchor;
      const X=p[0]+r[0]*x+d[0]*z,Z=p[2]+r[2]*x+d[2]*z;
      const n=nearest(X,Z,true);
      if(n[0]<7.75&&n[2]>0&&n[2]<END)return n[1]-apronDrop(n[0])-p[1];
      return ground(X,Z,n)-p[1]
    }
    gradient(x,z){
      const dx=(this.terrain(x+.08,z)-this.terrain(x-.08,z))/.16;
      const dz=(this.terrain(x,z+.08)-this.terrain(x,z-.08))/.16;
      return [dx,dz]
    }
