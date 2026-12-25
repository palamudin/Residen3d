    nose(c,o,curve,pts){
      const d=o.drive,scale=max(.38,1-curve*o.x),z=d*(c.s-o.s0)*scale;
      if(z>-.36||d*this.v[2]<=0||abs(this.v[0])>abs(this.v[2])*.59||abs(c.x-o.x)>1.68)return;
      let best;
      // Clip the deformed bumper against the narrow head face. Its actual
      // lateral arm lets a quarter overlap spin the vehicle off the end.
      for(let i=0;i<outline.length;i++){
        const a=outline[i],b=outline[(i+1)%outline.length],r=pts[a],t=pts[b];
        const x=c.x-o.x+r[0]-.5*curve*r[2]*r[2]/scale;
        const dx=t[0]-r[0]-.5*curve*(t[2]**2-r[2]**2)/scale;
        const f=abs(dx)<1e-6?.5:cap(-x/dx);
        if(abs(x+dx*f)>.197)continue;
        const arm=r.map((v,j)=>lerp(v,t[j],f)),gap=z+d*arm[2]+.207;
        const y=this.y+arm[1];
        if(y<-.006||y>1.07||gap<=0||gap>.36||best&&best.gap>gap)continue;
        const p=this.hull[a].map((v,j)=>lerp(v,this.hull[b][j],f));
        arm[1]=cap(y,.442,.75)-this.y;
        p[1]+=cap(y,.442,.75)-y;
        best={gap,p,r:arm,n:[0,0,-d],e:0,mu:.095,kind:'end',ob:o,head:true,scale}
      }
      return best
    }
