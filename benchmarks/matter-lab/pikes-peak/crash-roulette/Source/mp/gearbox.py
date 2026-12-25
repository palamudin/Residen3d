"""Per-car gearing, wheel torque and shift calibration."""
from pathlib import Path

def apply(s):
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    edit('  const pull = [0,10.8,8.5,6.6,5.1,4.4,3.9];\n','')
    start=s.index('  const shaftRatio=ceiling.map(')
    stop=s.index('    c.engineN=0;c.dragFront=.4;',start)
    s=s[:start]+Path('mp/gearbox.js').read_text()+'''  function engineBrake(c,dt,old,input){
    const {shaftRatio,overrunGain}=c.driveBox;
'''+s[stop:]
    edit('  class Car {', '''  class Car {
    static boxes=boxes;
    _box=1;
    get box(){return this._box}
    get driveBox(){return boxes[this._box]}
    set box(i){
      if(!Number.isInteger(i)||!boxes[i]||this._box===i)return;
      this._box=i;
      this.cityLoad=this.throttle;
      const q=boxes[i],ratio=(this.kit?.radius||.338)/.338;
      // A menu change cannot rewrite momentum or invent a downshift.
      // If the replacement gear would over-rev, engage a taller gear.
      while(this.gear>0&&this.gear<6&&this.longSpeed>q.ceiling[this.gear]*ratio)this.gear++;
      this.top=(this.gear<0?q.reverse:q.ceiling[this.gear])*ratio;
      this.gap=this.engineN=this.engaging=0;
      this.limiter=false;
      if(this.gear&&(this.shiftTime>0||abs(this.longSpeed)>.5)){
        this.shiftTime=q.shift;this.coupled=false
      }
    }''')
    edit('this.top=ceiling[1];','this.top=this.driveBox.ceiling[1];this.cityLoad=0;')
    edit('    gears(dt,input){','''    gears(dt,input){
      const box=this.driveBox,ceiling=box.ceiling;''')
    edit('      let next=this.gear;', '''      let next=this.gear;
      // Hold demand through a brief lift so the city box doesn't hunt
      // between its economy and full-load shift points on corner entry.
      let ease=0;
      if(this.box===0){
        this.cityLoad=max(gas,this.cityLoad-.5*dt);
        ease=1-smooth(.20,.90,this.cityLoad)
      }''')
    edit('ceiling[next]*ratio*.925','ceiling[next]*ratio*(box.up-.25*ease)')
    edit('ceiling[next-1]*ratio*.76','ceiling[next-1]*ratio*(box.down-.235*ease)')
    edit('if(this.coast&&next>0&&next<old&&forward>','if((this.coast||this.box!==1)&&next>0&&next<old&&forward>')
    edit('this.gear=next;this.shiftTime=.118;', 'this.gear=next;this.shiftTime=box.shift;')
    edit('this.gear<0?10.5:ceiling[this.gear]','this.gear<0?box.reverse:ceiling[this.gear]')
    edit('(c.gear<0?-5.4:(pull[c.gear]||0))','(c.gear<0?c.driveBox.reversePull:(c.driveBox.pull[c.gear]||0))')
    edit('  const pull=car.gear===1?10.8:car.gear===2?8.5:car.gear===3?6.6:car.gear===4?5.1:car.gear===6?3.9:4.4;', '  const pull=car.driveBox.pull[car.gear]||4.4;')
    edit('car.gear=1;car.top=18;car.limiter=false;', 'car.gear=1;car.top=car.driveBox.ceiling[1];car.limiter=false;')
    return s
