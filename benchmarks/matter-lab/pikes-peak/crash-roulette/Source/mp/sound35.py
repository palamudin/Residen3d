"""Cache two short pickup transients on the existing audio context."""
def apply(s):
    def insert(anchor, extra):
        nonlocal s
        assert s.count(anchor)==1,anchor
        s=s.replace(anchor,anchor+extra)
    insert('      this.master=gain(compressor);',r"""
      // Rising road sweep and a two-stage metal latch. No idle audio nodes.
      this.cues35=[0,1].map(kit=>{
       const b=ctx.createBuffer(1,6000,24000),a=b.getChannelData(0);
       const sin=x=>Math.sin(6.2831853*x),dec=x=>Math.exp(-x);
       let seed=218,lo=0;
       const hit=(x,n)=>Math.min(1,x*900)*(.49*dec(x*41)*sin(177*x+3*(1-dec(163*x)))+.23*dec(x*37)*sin(1285*x)+.42*dec(x*96)*n);
       for(let i=0;i<a.length;i++){
        const t=i/24000,u=Math.max(0,t-.067);
        seed=Math.imul(seed,1664525)+1013904223|0;
        const n=seed/2147483648;lo+=.26*(n-lo);
        const p=506*t+3620*t*t;
        a[i]=Math.min(1,200*(.25-t))*(kit?
         .69*hit(t,n)+hit(u,n)+.18*sin(718*u)*dec(19*u):
         Math.min(1,t*235)*dec(10*t)*(.44*sin(p)+.16*sin(2.03*p)+.37*lo)+.13*sin(2294*u)*dec(17*u))
       }
       return b
      });""")
    insert(' const r={active:false,drivers:[],start:688,finish:1950,items,pit,colors,round:1,',r"""
  pickup35(kit){
   if(paused||menuPause||muted||motor.ctx?.state!=='running'||!motor.cues35)return;
   const src=motor.ctx.createBufferSource();
   src.buffer=motor.cues35[+kit];src.connect(motor.master);src.start()
  },""")
    insert('   o.active=false;o.wake=r.time+2.35',"""
   if(d===r.local)r.pickup35(o.kind==='car')""")
    insert('  for(const b of next)restore(grid[b.id-1],b,sample?.[b.id-1]);',"""
  if(r.local&&sample&&old===me.seat&&!r.again&&!r.local.done){
   const prev=sample[old-1].ack,now=next[old-1].ack;
   if((now&7)&&(now&7)!==(prev&7))r.pickup35?.(false);
   if((now>>3)&&(now>>3)!==(prev>>3))r.pickup35?.(true)
  }""")
    return s
