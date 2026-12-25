"""Bind the crank to the selectable gear train and existing contact solver."""
from pathlib import Path

def apply(s):
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    def segment(a,b,text):
        nonlocal s
        start=s.index(a)
        s=s[:start]+text+s[s.index(b,start):]
    segment('  const idle = 950;', '  // Trial calibration.',Path('mp/powertrain.js').read_text())
    edit('    static boxes=boxes;', '''    static boxes=boxes;
    static engines=engines;
    _engine=3;
    get engine(){return this._engine}
    get motorSpec(){return engines[this._engine]}
    get redlineScale(){return this.motorSpec.limit/7140}
    clearDrive(){
      this.boost=this.demand=this.torque=this.driveN=this.capacity=0;
      this.bite=1;this.limiter=false
    }
    set engine(id){
      if(!Number.isInteger(id)||!engines[id]||id===this._engine)return;
      this._engine=id;
      this.clearDrive();this.refit();
      this.rpm=cap(this.coupled&&this.top?this.motorSpec.limit*max(0,this.longSpeed*sign(this.gear))/this.top:0,
        this.motorSpec.idle,this.motorSpec.limit)
    }''')
    edit('      this.cityLoad=this.throttle;','''      this.refit()
    }
    refit(){
      this.torque=this.driveN=this.capacity=0;
      this.cityLoad=this.throttle;''')
    edit('const q=boxes[i],ratio=(this.kit?.radius||.338)/.338;',
         'const q=this.driveBox,ratio=this.redlineScale*(this.kit?.radius||.338)/.338;')
    edit('this.rpm=idle; this.limiter=false;', 'this.rpm=this.motorSpec.idle; this.clearDrive();')
    edit('this.top=this.driveBox.ceiling[1];','this.top=this.driveBox.ceiling[1]*this.redlineScale;')
    edit('const ratio=(this.kit?.radius||.338)/.338,forward=', 'const ratio=this.redlineScale*(this.kit?.radius||.338)/.338,forward=')
    edit('if((this.coast||this.box!==1)&&next>0&&next<old&&forward>', 'if(next>0&&next<old&&forward>')
    edit('gas>this.throttle?.095:.048','gas>this.throttle?this.motorSpec.pedal:.037')
    segment('      this.limiter=this.coupled&&shaftSpeed', '    lock(gravel){', '''      engineBrake(this,dt,old,input);
      crank(this,dt,shaftSpeed)
    }
''')
    edit('const rpm=7140*max(0,c.longSpeed)/c.top;', 'const rpm=c.motorSpec.limit*max(0,c.longSpeed)/c.top;')
    edit('const torque=lerp(overrun[i],overrun[i+1],x-i);','const torque=c.motorSpec.drag*lerp(overrun[i],overrun[i+1],x-i);')
    segment('      const pullN=mass*(.338/tires.radius)', '      const brakeN=', '      const pullN=c.driveN;\n')
    edit('  const pull=car.driveBox.pull[car.gear]||4.4;', '  const pull=max(1,car.capacity||6);')
    edit('car.gear=1;car.top=car.driveBox.ceiling[1];car.limiter=false;',
         'car.gear=1;car.top=car.driveBox.ceiling[1]*car.redlineScale;car.rpm=car.motorSpec.idle;car.clearDrive();')
    edit('c.speed=c.longSpeed=c.throttle=c.brake=0;', 'c.speed=c.longSpeed=c.throttle=c.brake=0;c.rpm=c.motorSpec.idle;c.clearDrive();')
    return s
