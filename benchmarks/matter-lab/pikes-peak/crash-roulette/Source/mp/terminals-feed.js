 road.strokes=new Map();road.railRev=0;
 function binHead(o){
  for(const list of o.bins)list.splice(list.indexOf(o),1);
  o.bins.length=0;insertBarrier(roadside[o.side<0?0:1],o)
 }
 function advance(o,target){
  const {drive:d,side,startS:start,run}=o,mate=roadsideAnchors[o.mate];
  const reach=run-mate.stroke-.45;
  if(o.broken||!Number.isFinite(target)||target<=o.stroke||target>run+.25)return 0;
  const s=Math.min(reach,target),base=remember(o);
  if(s<=o.stroke)return 0;
  const prev=o.stroke;
  o.stroke=s;o.s0=o.s1=start+d*s;o.x=base.x;
  road.strokes.set(o.id,s);road.railRev++;
  falling.delete(o);o.top=base.top;
  if(Math.floor((start+d*prev-5.19)/8)!==Math.floor((o.s0-5.19)/8)||
     Math.floor((start+d*prev+5.19)/8)!==Math.floor((o.s0+5.19)/8))binHead(o);
  for(let j=0;j<s+.001;j+=2){
   const k=start+d*j,node=roadsideAt(k,side);
   const span=roadsideAt(d===1?k:k-2,side)?.rail;
   if(!span)break;
   const joint=d===1?span.a:span.b,q=Math.max(0,s-j);
   // Collapse the consumed span onto the moving shoe. The remaining
   // partial span is still a collision surface up to that exact inlet.
   remember(joint);remember(span);
   joint.s0=o.s0;joint.drop=0;joint.x=side*5.15;pose(joint);
   if(q>=2)span.broken=true;
   span.eaten=d*Math.min(2,q);
   const post=node?.post;
   if(post&&q>.01){
    const orig=remember(post);post.broken=true;post.strength=0;falling.delete(post);
    const angle=1.56*smooth(.01,.58,q);
    post.top=orig.top*Math.cos(angle);
    pose(post,.5*side,d,angle)
   }
  }
  // The die pushes flattened metal away from traffic. Fold phases are
  // locked to material coordinates so the outlet moves past older bends.
  const count=o.ribbon.length-1;
  for(let i=0;i<=count;i++){
   const m=o.ribbon[i],q=Math.min(s,i*Math.max(.58,s/count)),w=smooth(.28,2.35,q);
   remember(m);
   const phase=(s-q)*2.24;
   m.x=base.x+side*(.13+1.64*(1-Math.exp(-.68*q))+.36*w*Math.sin(phase));
   m.s0=o.s0-d*(q*.56*w+.096*w*Math.sin(2*phase));
   m.drop=w*(.455+.068*Math.cos(phase));
   pose(m,side,d*(1-w)*1.5,.65*w+.47*w*Math.sin(phase))
  }
  if(s>=reach-.00005){
   // No steel left between two heads on a short run.
   for(const end of [o,mate]){
    remember(end);end.broken=true;end.strength=0;end.top=0;
    falling.delete(end);pose(end,side,d,1.53)
   }
  }else pose(o);
  return s-prev
 }
