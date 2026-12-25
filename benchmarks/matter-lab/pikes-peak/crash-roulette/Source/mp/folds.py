patch('  buckle(h,share){',use('folds.js')+'  buckle(h,share){')
patch('   if(share>0)this.buckle(h,share)','   if(share>0)this.buckle(h,share);\n   this.bend(h)')
patch('   relax(d,buf,E,length.length,F,N,3);','''   relax(d,buf,E,length.length,F,N,3);
   if(this.beams){
    this.warp(d);
    const gain=smooth((this.frameSet-.012)/.22);
    for(let i=0;i<4;i++){
     const a=3*hubs[i],b=3*i;
     this.hubs[b]+=gain*(cap(d[a],-.36,.36)-this.hubs[b]);
     this.hubs[b+1]+=gain*(cap(d[a+1],-.10,.26)-this.hubs[b+1]);
     this.hubs[b+2]+=gain*(cap(d[a+2],-.54,.54)-this.hubs[b+2])
    }
   }''')
# Longitudinal plates need more than two end rings to follow a bent floor.
# Cut matching edges in the same object-space grid. Carry a common normal.
patch('  const v=poly.map(p=>pt(p,n));\n  for(let i=2;i<v.length;i++)face(v[0],v[i-1],v[i],col)', '''  function slice(row,k){
   if(!wheel&&k>=0){
    let lo=Infinity,hi=-Infinity;
    for(const p of row){lo=min(lo,p[k]);hi=max(hi,p[k])}
    if(hi-lo>225){
     const cut=200*Math.round((lo+hi)/400),l=[],r=[];
     for(let i=0,j=row.length-1;i<row.length;j=i++){
      const a=row[j],b=row[i],s=a[k]-cut,t=b[k]-cut;
      if(s*t<0){
       const p=between(a,b,s/(s-t));p[k]=cut;l.push(p);r.push(p)
      }
      if(t<=0)l.push(b);
      if(t>=0)r.push(b)
     }
     slice(l,k);slice(r,k);return
    }
    if(k===2){slice(row,0);return}
   }
   const v=row.map(p=>pt(p,n));
   for(let i=2;i<v.length;i++)face(v[0],v[i-1],v[i],col)
  }
  slice(poly,2)''')
patch(' pin([0,218,1390],[0,218,-1640],41,iron,14);', ' tube(Array.from({length:17},(_,i)=>[0,218,1390-i*3030/16]),41,iron,14);')
# Keep a failed spot weld open across future impacts. Count only joints
# between two distinct frame members, never compression or lattice bracing.
patch('function relax(d,buf,begin,end,from,to,passes){','function relax(d,buf,begin,end,from,to,passes,open){')
patch('   for(let e=begin;e<end;e++){\n    const i=link[2*e]*3,j=link[2*e+1]*3;', '''   for(let e=begin;e<end;e++){
    if(open?.[e])continue;
    const i=link[2*e]*3,j=link[2*e+1]*3;''')
patch('   relax(d,buf,0,E,0,F,5);','''   if(this.beams){
    const open=this.openWelds??=new Uint8Array(E);
    this.seams??=0;
    buf.set(d.subarray(0,3*F));this.warp(buf,3*F);
    // Test the unconstrained set before Jacobi relaxation. Only short
    // inter-member ties can peel in tension or fail in shear. Shortening remains
    // ductile, and intact links around the rupture carry later loads.
    for(let e=0;e<E;e++){
     const i=link[2*e],j=link[2*e+1],len=length[e];
     if(open[e]||id[i]===id[j]||len>.57||len<.022||i>=220||j>=220)continue;
     const a=3*i,b=3*j;
     const x=r[a]-r[b]+buf[a]-buf[b],y=r[a+1]-r[b+1]+buf[a+1]-buf[b+1],z=r[a+2]-r[b+2]+buf[a+2]-buf[b+2];
     // A compressed joint can still unzip sideways. Subtract its
     // axial projection so pure compression cannot trigger shear.
     const m2=x*x+y*y+z*z;
     const axis=(x*(r[a]-r[b])+y*(r[a+1]-r[b+1])+z*(r[a+2]-r[b+2]))/len;
     if(m2>(len*1.19+.029)**2||m2-axis*axis>(len*.42+.062)**2){open[e]=1;this.seams++}
    }
   }
   relax(d,buf,0,E,0,F,5,this.openWelds);''')
