// Aptitude is in the order of the six pickups. It changes how much of the
// tyre budget a driver will use. Every input still goes through Car.step.
const rrCast=[
 ['Vesna Radic','Loose lines','#ff613e',1,'A quarry foreman who taught herself on the haul road. Loves a gravel switch just before turn-in.',[84,100,82,96,88,77],.82,.45],
 ['Theo Costa','Qualifying lap','#48a2ff',0,'Missed a works seat by four hundredths. Still treats every clean strip of tarmac like his last qualifying lap.',[100,79,93,71,70,77],.68,.16],
 ['Aya Bell','Rain reader','#ffba3a',2,'Spent six seasons calling storms for the ski lift. Waits for a pack of slicks before bringing the rain.',[87,80,100,81,94,89],.45,.27],
 ['Rafe Kovac','Long memory','#66e999',3,'His last sponsor pulled out after a pile-up. Rub his door and he will give up a place to return the favour.',[91,90,75,99,75,74],.98,.05],
 ['Liv Strand','First tracks','#e6edf2',4,'Drives the first snowplough up before dawn. Gives a sliding car room, then takes the inside on the exit.',[80,89,84,81,100,97],.44,.58],
 ['Bo Finch','Home by six','#c497ff',1,'The kids have a half-built kart waiting in the garage. Leaves room, takes repairs early and brings the car home.',[85,91,85,86,84,84],.12,.95],
 ['Nina Volk','Thin ice','#36e0df',5,'Won her first race on a frozen airstrip. Gambles on a fresh set of keys and saves the ice for the leader.',[94,74,87,77,93,100],.88,.12]
].map(([name,tag,color,kit,story,skill,attack,care])=>({name,tag,color,kit,story,skill,attack,care}));

// Tactical decisions at 12 Hz, steering feedback at the simulation rate.
// Only the driver remembers the desired line and grudges, never the car.
function rrBot(d,race,dt){
 const {min,max,abs,sqrt,sin,cos,atan,atan2,tanh}=Math;
 const {c}=d,p=rrCast[d.bot],t=race.time,v=max(0,c.speed);
 const idle={throttle:0,brake:.22,steer:0,wheelAngle:0,pilot:true,auto:true};
 if(d.done||!p)return idle;
 let a=d.ai;
 if(!a||a.at>t||a.wheels!==c.wheels){
   a=d.ai={wheels:c.wheels,at:t,plan:-1,lane:c.x,target:c.x,start:c.s,progress:c.s,stall:t,crash:0,limp:0,hold:-1};
 }
 a.at=t;
 if(c.s>a.progress+1){a.progress=c.s;a.stall=t}
 const down=c.wrecked||c.off||abs(c.tumbleRoll)>1.3||abs(c.tumblePitch)>1.3||abs(c.yaw)>1.8;
 a.crash=down?a.crash+dt:0;
 // A crippled car can still crawl at walking speed. Give the repair
 // strip a chance before asking for track recovery.
 a.limp=v<4.8&&a.pace>9&&c.s>a.start+14&&!a.pit?a.limp+dt:0;
 if(a.crash>2.2||t-a.stall>4.4||a.limp>7){
   d.ai=null;race.reset(d);return idle
 }
 if(c.crashing||down)return idle;
 const mode=race.cover??coating.mode,base=!!race.base;
 const kind=mode===0?+base:mode===1?2:mode===4?3:mode===6?5:4;
 const kit=c.kit||Car.fitment(base,mode,c);
 const risk=p.attack,skill=p.skill[kind]/100;
 const lat=max(.37,kit.lat*(4.5+2.45*skill+.58*risk)*(.72+.28*skill));
 if(a.hold!==d.held){a.hold=d.held;a.since=t}
 const warning=race.warning??-1;
 if(t>=a.plan||a.kind!==kind||a.kit!==d.kit||warning!==a.warning){
   a.warning=warning;
   // Lift on an announced change. The next set of tyres may only have
   // a fraction of today's cornering force. Brake on the old surface.
   const forecast=warning>=0?Car.fitment(warning===1||warning===3,[0,0,1,4,5,6][warning],c):kit;
   const available=min(lat,forecast.lat*(warning>=0?5.8+.82*risk:7.2+risk));
   a.kind=kind;a.kit=d.kit;a.plan=t+.082;
   // Integrate the braking envelope backwards over the next few corners.
   const decel=kit.brake*(4.5+1.15*skill),start=c.s+max(1,v*.34);
   let limit=min(50,53*sqrt(min(kit.lat,forecast.lat)))**2,turn=0,bend=0;
   for(let i=34;i>=0;i--){
     const r=road(start+i*5),k=abs(r.curvature);
     if(i<7)turn=max(turn,k);
     if(i<20)bend=max(bend,k);
     const load=min(1,limit*k/available);
     limit=min(limit+10*max(.25,min(decel,forecast.brake*5.7)*sqrt(1-.75*load*load)+9.81*r.grade),available/max(.0001,k))
   }
   const look=road(c.s+6+.4*v);
   let goal=1.16*tanh(85*look.curvature);
   let pace=sqrt(limit)*(.96+.05*risk)*sqrt(lim(c.grip+.09,.59,1));
   const nearby=[];
   let threat=0,leader=-Infinity,revenge;
   for(const b of race.drivers){
     if(b===d||b.done||b.c.off)continue;
     const gap=b.c.s-c.s;
     if(gap>leader)leader=gap;
     if(gap< -20||gap>55)continue;
     nearby.push(b);
     if(abs(gap)<23&&b.kit===kind)threat++;
     if(b.id===d.grudge&&t-d.hitTime<7.5&&d.bot===3)revenge=b
   }
   // Hold a useful switch until the rival is committed. Don't leave an
   // unused pickup in the slot at the finish.
   if(d.held>=0&&d.held!==kind&&warning<0&&t>=(race.lockUntil||0)){
     const mine=d.held===d.kit,good=p.skill[d.held]>=p.skill[kind]+6;
     const age=t-a.since,last=race.finish-c.s<max(28,2.1*v);
     const ambush=d.bot===0?turn>.007:d.bot===2?threat>0:d.bot===6?leader>=-7&&leader<43:threat||turn>.01;
     if(last||age>.24&&(mine&&(ambush||age>2.6)||good&&age>1.25||revenge&&revenge.kit!==d.held||
        !mine&&d.kit!==kind&&(age>4.4||threat&&age>1.8)))d.use=true;
   }
   // Read the field. On a dry straight with rivals holding ice cards,
   // keep enough headroom to scrub speed before the next hairpin.
   if(warning<0&&kit.lat>.32&&race.items.length){
     let danger=0;
     for(const b of race.drivers)if(!b.done&&b.held>=0)danger=max(danger,b.held);
     if(danger>=3){
       const grace=1.4+max(0,(race.lockUntil||0)-t);
       const mu=Car.fitment(danger===3,[0,0,1,4,5,6][danger],c).lat;
       pace=min(pace,sqrt(mu*6/max(.006,bend))+grace*decel+1.2*risk)
     }else if(t+1.5>race.lockUntil)pace=min(pace,27+3*risk)
   }
   let score=0,want;
   for(const item of race.items){
     const ds=item.s-c.s;
     if(!item.active||ds<-.3||ds>max(28,v*1.95))continue;
     const n=item.value;
     let merit=0;
     if(item.kind==='road'){
       if(d.held>=0)continue;
       merit=n===d.kit?6:n===kind?0:(p.skill[n]-74)*.084+1.1*risk;
     }else if(n!==d.kit){
       merit=n===kind?7:n===d.held?6:d.kit===kind?-3:n===p.kit?3:d.bot===6?2.5:.38;
     }
     const rank=merit-.026*ds-.21*abs(c.x-item.x);
     if(rank>score){score=rank;want=item}
   }
   if(want&&v*v*turn<lat*(.57+.28*risk))goal=want.x;
   const damage=max(c.damage,c.hubMask ? .92 : 0);
   if(!a.pit)for(const pit of race.pit){
     if(pit.s-c.s<max(26,1.7*v)&&pit.end>c.s+10&&damage>.41-.38*p.care){a.pit=pit;break}
   }
   if(a.pit&&a.pit.end<c.s)a.pit=null;
   if(a.pit){
     goal=a.pit.x;score=7;
     const target=min(29,(a.pit.end-a.pit.s)/(1.1+1.2*p.care+damage));
     pace=min(pace,sqrt(target**2+2*decel*max(0,a.pit.s-c.s)))
   }
   if(c.s-a.start<13)goal=c.x;
   if((warning>=3&&warning!==kind)||v*v*turn>lat*1.08)goal=lim(c.x,-1.2,1.2);
   // Score candidate corridors at bumper width. A timid driver waits
   // behind traffic. An aggressive one accepts a narrowing gap.
   let best=Infinity,target=goal;
   const check=x=>{
     let loss=.78*abs(x-goal)+.38*abs(x-a.target)+.18*abs(x-c.x);
     if(abs(x)>2.7)loss+=.88*(abs(x)-2.7);
     for(const b of nearby){
       const gap=b.c.s-c.s,closing=v-b.c.speed,dx=abs(x-b.c.x);
       const ahead=gap-lim(closing*1.25,-3,17);
       if(gap< -5||ahead>14||dx>2.9)continue;
       if(b===revenge&&gap> -4&&gap<11&&abs(c.slide)<.10){
          loss+=1.9*dx;continue
       }
       const w=lim((15-max(0,ahead))/9);
       loss+=w*(6.2-1.9*risk)*lim((2.65-.32*risk-dx)/.68);
       // A lane change cannot cross another car currently alongside.
       if(abs(gap)<5.5&&(x-b.c.x)*(c.x-b.c.x)<0)loss+=15;
     }
     if(loss<best){best=loss;target=x}
   };
   check(goal);check(a.target);
   for(let k=-5;k<=5;k++)check(k*.58);
   a.target=lim(target,-2.9,2.9);
   for(const b of nearby){
     const gap=b.c.s-c.s,dx=abs(c.x-b.c.x);
     if(gap<=0||gap>29||dx>2.3||b===revenge&&gap<10)continue;
     const margin=4.65+1.9*p.care+v*(.09+.16*p.care);
     const pass=abs(a.target-b.c.x)>2.1;
     if(pass&&dx>1.45&&gap>5)continue;
     const close=(gap-margin)*(pass?1.3:.75);
     const cap=max(2.1,b.c.speed+close+(pass?2:0));
     pace=min(pace,cap)
   }
   a.pace=pace;
 }
 // Slew the desired line so a colour change never snaps the wheel.
 const slew=dt*min(4.6,.55+4*kit.lat);
 a.lane+=lim(a.target-a.lane,-slew,slew);
 const look=road(c.s+v*(.082+dt+v*(base?.009:.0066)));
 const omega=min(max(1.45,2.52-.027*v),.74+1.52*sqrt(kit.lat)),v0=max(4,v);
 const heading=atan2(sin(c.course),cos(c.course));
 const k=look.curvature-(2*omega*heading+(c.x-a.lane)*omega*omega/v0)/v0;
 const demand=k*v,blend=lim((v-4)/6);
 const slip=(base?.012:.006)*lim(demand*v,-1.3*lat,1.3*lat);
 const wheel=atan(2.73*k)+blend*(.16*(demand-c.yawRate)+.93*(slip-1.365*k-c.slide));
 const catchAngle=atan2(c.vLat+1.365*c.yawRate,max(2,c.longSpeed))+.78*slip+.1*(demand-c.yawRate);
 const aim=lerp(wheel,catchAngle,blend*lim((abs(c.slide)-.085)*7.5));
 const aligned=lim(1-1.9*max(0,abs(heading)-.08));
 const speed=min(a.pace,4+50*aligned*aligned);
 const effort=2.65*(speed-v)+9.81*look.grade+v*v*.0008+(base?1.05:.29);
 const corner=lim(abs(v*v*look.curvature)/lat);
 const margin=lim(1.38-6.4*abs(c.slide)*smooth(.45,2.5,v),.3,1)*sqrt(1-.58*corner*corner);
 const cap=min(9.6,kit.drive*(7.2+1.2*risk))*c.grip*margin+(1-smooth(1,4,v))*2.1;
 return {throttle:lim(min(cap,effort)/max(1,c.capacity||6)),brake:lim(-effort/(base?7.3:10.8),0,.81*margin),
 steer:lim(demand/max(.1,c.lock(base)),-1,1),wheelAngle:lim(aim,-1,1),pilot:true,auto:true,maneuver:v<6&&abs(heading)>.52};
}
