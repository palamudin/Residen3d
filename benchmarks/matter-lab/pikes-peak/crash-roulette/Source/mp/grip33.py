"""Roulette-only power grip. Scripted runs retain their original input response."""
def apply(s: str) -> str:
    def edit(old, new):
        nonlocal s
        assert s.count(old)==1, (s.count(old),old)
        s=s.replace(old,new)
    edit('    step(dt,input,road,g){\n      this.structure.time+=dt;', '    step(dt,input,road,g,arcade33=false){\n      this.structure.time+=dt;')
    edit('this.gears(dt,input);this.controller(dt,input,abs(this.speed),g);','''this.gears(dt,input);this.controller(dt,input,abs(this.speed),g);
      this.power33=arcade33&&this.rrKit!=null&&this.coupled&&this.gear>0&&this.driveN>0&&
       !this.parking&&!input.brake&&this.brake<.02&&input.throttle>0?this.throttle*this.bite:0;''')
    edit('        const available=lookup(rubber22.grip,load/250)*w.grip*traction(w);','        const base33=lookup(rubber22.grip,load/250)*w.grip*traction(w);')
    edit('        const limitX=available*(braking?rubber22.brake:rubber22.drive)/rubber22.lat;', '''        const gas33=c.power33&&request>0&&along>=0&&w.shaft>0?c.power33*w.shaft:0;
        const available=base33*(1+.36*gas33);
        const envelope33=available*(braking?rubber22.brake:rubber22.drive)/rubber22.lat;
        const corner33=gas33?.90*response:0;
        const limitX=corner33?envelope33*Math.sqrt(1-corner33*corner33):envelope33;''')
    edit('const budget=available*Math.sqrt(max(0,1-(fl/max(1,limitX))**2));','const budget=available*Math.sqrt(max(0,1-(fl/max(1,envelope33))**2));')
    edit('if(t>=d.until)c.step(h,input,listen,c.localKey22==null?r.base:!!(c.localKey22&1));','if(t>=d.until)c.step(h,input,listen,c.localKey22==null?r.base:!!(c.localKey22&1),!meter||meter.live);')
    return s
