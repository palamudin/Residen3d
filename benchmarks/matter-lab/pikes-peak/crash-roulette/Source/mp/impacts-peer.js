 // Predict only a nearby driver's collision body. Do not run their controller,
 // tyre solver or road stamps. Each peer commits impulses only to its own car.
 let localTick=0;
 const staging=now()+4500;
 function solveNearby(){
  localTick++;
  if(!car.rigid||car.off||!peers.size)return;
  const t=now(),cars=[car],map=new Map();
  for(const p of peers.values()){
   const b=p.state;
   if(p.facing!==car.rigid){
    p.facing=car.rigid;p.ghost=null;p.ready=false;p.contactView=p.defer=0
   }
   if(!b||b.off||b.park||t-p.when>240||Math.abs(car.s-b.s)>54){
    p.ghost=null;p.ready=false;continue
   }
   const dist=Math.hypot(car.s-b.s,car.x-b.x);
   // Reserve separate slots for overlapping stationary cars at room
   // entry. Once the car has started driving its owner keeps its pose.
   if(options.grid&&t<staging&&!p.ready&&dist<1.95&&key>p.id&&
      Math.abs(car.speed)<.35&&Math.abs(b.speed)<.35&&Math.abs(car.s-688)<25){
    const slot=car.netId-1;
    car.x=slot%2?-2.46:2.46;car.s=688-6.1*Math.floor(slot/2);
    car.prevX=car.x;car.prevS=car.s;p.lastTx=-Infinity;
    continue
   }
   // A room can put joining drivers on the same start line. Arm collision
   // once their bounds separate. Do not teleport either on a late join.
   if(dist>5.35||Math.abs(b.x-car.x)>2.3)p.ready=true;
   if(!p.ready)continue;
   const h=lim((t-p.when)*.001+p.lead+dt,0,.16);
   if(Math.abs(car.s-b.s-b.b[2]*h)>9){p.ghost=null;continue}
   const c=p.ghost??=new Car();
   // At unequal latencies the other car can report its rebound before
   // our car has reached the contact point. Retain its incoming trajectory
   // briefly. Only geometry and relative velocity can cause the local hit.
   if(c.rigid&&p.fitted!==b&&p.considered!==b&&b.impact>p.lastHit+.035&&
      t>=p.contactView&&Math.abs(c.s-car.s)<7){
    if(t>=p.defer)p.defer=t+Math.min(86,18+.6*p.ping);p.considered=b;p.lastHit=b.impact
   }
   if(!c.rigid||p.fitted!==b&&t>=p.contactView&&t>=p.defer){
    p.contactView=0;
    for(const k of peakWire.fields)c[k]=b[k];
    c.netId=p.c.netId;c.x+=b.b[0]*h;c.s=lim(c.s+b.b[2]*h,0,road.lengthMeters);
    c.yaw=axangle(b.yaw+lim(b.yawRate,-20,20)*h);
    c.roll+=b.tumbleRoll;c.pitch+=b.tumblePitch;c.heave+=b.lift;
    c.rigid=new Car.Body(c);
    const q=c.rigid;
    q.hull=Car.fittedShell(p.c);
    if(b.b[18]){
     q.y=lim(b.b[15]+h*b.b[1],-40,80);
     q.v=Array.from(b.b.subarray(0,3));
     q.L=Array.from(b.b.subarray(3,6),x=>lim(x,-24000,24000))
    }
    p.fitted=b;p.lastHit=b.impact
   }else{
    const q=c.rigid;
    c.x+=q.v[0]*dt;c.s=lim(c.s+q.v[2]*dt,0,road.lengthMeters);
    c.rigid.y+=q.v[1]*dt
   }
   cars.push(c);map.set(c,p)
  }
  if(cars.length<2)return;
  Car.pair(cars,localTick,(a,b)=>{
   const p=map.get(a===car?b:a);
   p.contactView=t+lim(p.ping+78,96,185);p.defer=0;p.lastTx=-Infinity
  },road,false,car)
 }
