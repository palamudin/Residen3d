"""Switchable crank and pipe audio. Keep the existing room, surface and impact buses."""
from pathlib import Path
import re
from mp import pressure

def apply(s):
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,a
        s=s.replace(a,b)
    def splice(a,b,content):
        nonlocal s
        assert s.count(a)==1,a
        i=s.index(a)
        j=s.index(b,i)
        s=s[:i]+content+s[j:]
    edit('Sound sources under CC0 by domasx2 (engine), TinyWorlds (gravel) and Kenney (impacts). The audio engine synthesizes each drive in real time.',
         'Seven engine sounds use cycles measured from a CC0 recording by domasx2. CC0 gravel by TinyWorlds and impacts by Kenney.')
    edit('companded. The game synthesizes the running mix locally. The combustion pulse\nwas equalized and looped over 36 firings. Gravel is broken into short grains.',
         'companded. Cycle data comes from 36 firing intervals of loop_0.wav.\nThe engine renders these orders with procedural intake and exhaust pulses.\nGravel is broken into short grains.')
    measured=pressure.learn(s)
    splice('// Hybrid six-cylinder mix.', '(function () {', '// Procedural engines with the original CC0 road and impact mix.\n')
    edit('  class MotorAudio {', Path('mp/motor.js').read_text().replace('__PEAK_PRESSURE__',measured)+Path('mp/mesh-audio.js').read_text()+Path('mp/motor-host.js').read_text()+'  class MotorAudio {')
    s,n=re.subn('const samples=\\{"motor":"[A-Za-z0-9+/=]+",','const samples={',s)
    assert n==1
    splice('      const loop=(out,buffer)=>','      const oscillator=(out,hz)=>','')
    splice('      this.bass=gain(bus);','      this.singing=gain(bus);','')
    edit('this.boost=0;this.readyAt=0;this.lastJ=0;', 'this.lastJ=0;')
    splice('      // One wave period covers two crank revolutions.', '      this.gears=gain(bus);', '''      const split=ctx.createChannelSplitter(2);
      this.exhaust=gain(bus,.88);this.intake=gain(bus,.71);
      split.connect(this.exhaust,0);split.connect(this.intake,1);
      this.engineReady=peakConnect(this,ctx,split).catch(e=>console.error('Peak engine audio',e));
''')
    splice("      this.rasp=layer('bandpass',1100,1.4);","      this.drag=layer('bandpass',480,2);",'')
    edit('Generate a cone thud, short crack, downshift and pressure release.', 'Generate the impact thud and short crack.')
    edit("['snap',.33,[130,267,498,942],.093],\n        ['cut',.24,[78,134,247],.061],['vent',.54,[],.16]", "['snap',.33,[130,267,498,942],.093]")
    edit("          if(name==='vent')y=(x-low)*(.48+.26*Math.sin(105*t-65*t*t));\n          else{","          {")
    edit('      const joules=car.chassisJ||0;', '''      const packet=peakPacket(globalThis.peakEngine,car,paused||muted);
      if(!this.packet||packet.some((v,k)=>v!==this.packet[k])){
        this.packet=packet;this.sendEngine?.(packet)
      }
      const joules=car.chassisJ||0;''')
    splice('      const v=Math.abs(car.speed), motion=clamp(v/27), rpm=car.rpm;', '      const ground=car.grounded==null?1:clamp(car.grounded*.25);','''      const v=Math.abs(car.speed), motion=clamp(v/27),load=packet[2],shift=packet[5];
      const slip=clamp(car.slip)*clamp(v/5);
''')
    splice('      // The loop contains 36 measured combustion pulses.', '      set(this.singing.gain,','')
    splice('      const glide=Math.max(.012,Math.min(.04,dt*1.2));','      set(this.whine.frequency,','''      set(this.exhaust.gain,inCar?.69:.88,.043);
      set(this.intake.gain,inCar?.91:.71,.043);
''')
    splice('      set(this.rasp.gain,','      set(this.air.gain,','')
    splice('      if(t>=this.readyAt&&(shift&&!this.lastShift', '      this.lastImpact=car.impact;',"""      if(shift&&!this.lastShift)this.strike('metal',.062,-.18,.6,.046);
""")
    edit('this.lastImpact=this.lastShift=this.lastGas=0;', 'this.lastImpact=this.lastShift=0;')
    edit('this.lastGas=0;this.lastShift=false;', 'this.lastShift=false;')
    edit('this.lastGas=load;', '')
    # Remove the old continuous triangle tone and the independent shift sample.
    splice('      this.gears=gain(bus);','      const noise=ctx.createBuffer','')
    splice('      set(this.whine.frequency,','      set(this.air.gain,','')
    splice('      if(shift&&!this.lastShift)this.strike','      this.lastImpact=car.impact;','')
    edit('      this.lastImpact=car.impact; this.lastShift=shift; ','      this.lastImpact=car.impact;')
    edit('this.lastImpact=this.lastShift=0;', 'this.lastImpact=0;')
    edit('this.lastShift=false;this.lastImpact=car.impact;', 'this.lastImpact=car.impact;')
    edit('motion=clamp(v/27),load=packet[2],shift=packet[5];', 'motion=clamp(v/27);')
    return s
