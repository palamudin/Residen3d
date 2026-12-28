() => {
 const template={...road(400),bank:0,grade:0,heading:0,curvature:0,berm:6,d:[0,0,1],right:[1,0,0]};
 const flat=s=>({...template,p:[0,0,s]});
 flat.lengthMeters=20000;flat.obstacles=()=>[];
 const results=[];
 for (const [m,b,k,mode,gravel] of [[0,0,-1,0,false],[1,3,2,0,true],[2,3,7,5,false],
  [3,1,1,1,false],[4,2,0,0,false],[5,1,0,0,false],[6,3,8,4,false],[1,1,6,6,false]]) {
  coating.mode=mode;
  const c=new Car();c.engine=m;c.box=b;c.tyreChoice=c.suspensionChoice=k;c.reset(405,1);c.settle(gravel);
  c.speed=35;
  const shifts=[],pass={},split={},tmax=56;let prev=0,peak=0;
  for(let i=0;i<120*tmax;i++){
   c.s=405;c.x=0;c.step(1/120,{throttle:1,auto:true},flat,gravel);
   const t=i/120,v=c.speed*3.6;peak=Math.max(v,peak);
   if(c.gear!==prev){prev=c.gear;shifts.push([+t.toFixed(2),+v.toFixed(1),c.gear]);}
   for(const s of [160,180,200,220,240,250])if(v>=s&&pass[s]==null)pass[s]=+t.toFixed(2);
   if(i%1200===0)split[t]=+v.toFixed(1);
  }
  results.push({m,b,k,mode,gravel,peak:+peak.toFixed(1),end:+(c.speed*3.6).toFixed(1),pass,shifts,split,damage:c.damage,radius:c.kit.radius});
 }
 return results;
}
