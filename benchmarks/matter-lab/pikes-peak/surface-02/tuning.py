"""Player-only controls on top of Surface 02. Does not modify car geometry."""
import sys
from pathlib import Path
src=Path(sys.argv[1]).read_text()
def js(a,b):
 global src
 assert src.count(a)==1,(a[:95],src.count(a))
 src=src.replace(a,b,1)
js('      this.counter=aid*correction*(opposite?.45:1);','''      const direction=input.pilot||abs(raw)<(input.analog?.035:.001)?0:sign(raw);
      this.manualSteer02=direction;
      this.handbrake02=!input.pilot;
      this.counter=direction*correction<0?0:aid*correction*(opposite?.45:1);''')
js('''        if(locked){
          const k=.82/max(.55,Math.hypot(side,along));
          fl=-k*limitX*along;fs=-k*available*side;''','''        if(locked){
          const invSpeed=1/max(.55,Math.hypot(side,along));
          // A locked rear tyre uses its braking capacity, even under throttle.
          const brakeLimit=c.handbrake02?available*rubber22.brake/rubber22.lat:limitX;
          fl=-(c.handbrake02?.90:.82)*invSpeed*brakeLimit*along;
          fs=-(c.handbrake02?.76:.82)*invSpeed*available*side;''')
js('''        const goal=c.drift39=chase(c.drift39,desired,dt,desired*c.drift39<0?.064:.145);
        const rate=accel/speed+cap((3.2+1.3*c.assist)*(goal-slip),-1.65,1.65);''','''        const intent=c.manualSteer02||0;
        const previous=intent*c.drift39<0?0:c.drift39;
        const goal=c.drift39=chase(previous,desired,dt,desired*previous<0?.064:.145);
        const correcting=cap((3.2+1.3*c.assist)*(goal-slip),-1.65,1.65);
        const rate=accel/speed+(intent*correcting<0?0:correcting);''')
# Only in the diagnostics that are already accessed with surfaceProbe, not in free play.
js('''    timing(n=100000){''','''    checkControls(brakeOn=false,gravelTest=true,direction=1){
     if(![-1,1].includes(direction)||rr.active||race.active)throw Error('Local diagnostic only');
     car.reset(400,1);car.arcade39=true;car.settle(gravelTest);car.speed=car.longSpeed=15;
     const rows=[];
     for(let j=0;j<14;j++){
      const steer=j<5?direction:j<10?-direction:0;
      car.step(dt,{steer,handbrake:brakeOn&&j>=5&&j<10,brake:0,throttle:.15,auto:true},road,gravelTest);
      rows.push({steer,assist:car.counter,demand:car.stick,manual:car.manualSteer02,rack:car.steer,
       brake:car.brake,parking:car.parking,speed:car.speed,spin:car.wheels.map(w=>w.spin),grip:car.wheels.map(w=>w.grip)})
     }
     redraw=true;return rows
    },
    timing(n=100000){''')
Path(sys.argv[2]).write_text(src)
