"""Send the powertrain on join and on every hosted input, including retries.

Protocol 8 pedal flags stay in bits 0..3. The gearbox and engine use
one-based IDs in 4..6 and 7..9 so old senders get Sport and the I6 turbo.
Use the same host and client build for non-default powertrains.
"""


def apply(s):
    def edit(before, after):
        nonlocal s
        assert s.count(before) == 1, (before, s.count(before))
        s = s.replace(before, after)

    # Seed the grid before the initial snapshot, including on a fresh join.
    edit('fit:peakWire.setup(car),dir:',
         'fit:peakWire.setup(car),box:car.box,engine:car.engine,dir:')
    edit('   peakWire.select(p.c,m.fit);',
         '''   peakWire.select(p.c,m.fit);
   if(Number.isInteger(m.engine)&&m.engine>=0&&m.engine<7)p.c.engine=m.engine;
   if(Number.isInteger(m.box)&&Car.boxes[m.box])p.c.box=m.box;''')
    edit('|(input.analog?8:0);',
         '|(input.analog?8:0)|((car.box+1)<<4)|((car.engine+1)<<7);')
    edit('  const f=a[3]|0;\n  return {steer:lim(a[0]',
         '''  const f=a[3]|0,bits=f===a[3]&&f>=0&&f<1024?f:0;
  const code=bits>>4&7,box=code&&code<=Car.boxes.length?code-1:1;
  const engine=((bits>>7)||4)-1;
  return {box,engine,steer:lim(a[0]''')
    edit('   const c=p.c,cmd=take(p);',
         '''   const c=p.c,cmd=take(p);
   // Apply on playout. A missing tick keeps the previous setup.
   if(cmd?.engine!==undefined&&cmd.engine!==c.engine)c.engine=cmd.engine;
   if(cmd?.box!==undefined&&cmd.box!==c.box)c.box=cmd.box;''')

    # The last body slot was a Boolean presence flag. A positive integer
    # remains truthy to earlier readers. 1+3+2+9+9 = 24 bits, exact in f32.
    # Only restore the two envelopes on a hard correction. Snapshot lag must
    # never change a local selector or inject old boost after an engine swap.
    edit('b.y,b.flash,b.air,1],i);',
         '''b.y,b.flash,b.air,
    1|(c.engine+1)<<1|c.box<<4|Math.round(c.boost*511)<<6|Math.round(c.demand*511)<<15],i);''')
    edit('   if(!b[18]){c.rigid=null;return}',
         '''   const drive=b[18];
   if(!drive){c.rigid=null;return}
   if((drive&63)===(1|(c.engine+1)<<1|c.box<<4)){
    c.boost=(drive>>6&511)/511;c.demand=(drive>>15&511)/511
   }''')
    return s
