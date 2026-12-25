"""Table-driven wheel response for the six Crash Roulette packs only."""
def apply(s):
    def change(old,new):
        nonlocal s
        if s.count(old)!=1: raise ValueError((old,s.count(old)))
        s=s.replace(old,new)

    change('function fitment(g,m=coating.mode,setup=null){', '''// Rows are road switches, columns are Virek packs. Separate race
// envelopes keep the free-drive tyre and weather calibrations intact.
const rrMatch=[
 [100,68,81,48,39,54],
 [47,100,60,75,66,55],
 [54,71,100,58,40,65],
 [36,66,45,100,61,48],
 [36,60,43,60,100,70],
 [39,49,51,44,69,100]
];
function rrRating(kit,surface){return rrMatch[surface][kit]}
const rrShoes=[0,2,1,8,7,6],rrEnvelopes=rrMatch.map((row,n)=>{
 const b=tyreKits[rrShoes[n]];
 // Peak longitudinal, braking, lateral, slip angle, post-peak loss.
 const [drive,brake,lat,angle,drop]=[
  [1.32,1.29,1.21,6.5,.18],
  [1.00,.94,.90,10,.12],
  [1.08,1.04,.98,7.2,.20],
  [.79,.79,.75,11,.10],
  [.81,.75,.69,10,.085],
  [.65,.66,.65,7.3,.105]
 ][n];
 return row.map((rating,k)=>{
  const a=tyreKits[rrShoes[k]],q=rating/100,bite=lat*q,deg=angle*(1+.22*(1-q));
  const spin=drop+.20*(1-q);
  return {...a,rating,drive:drive*q,brake:brake*(.18+.82*q),lat:bite,
   deg,rad:deg*Math.PI/180,drop:spin,loss:spin,
   grip:b.grip.map(f=>f*bite/b.lat),peak:b.peak.map(v=>v*deg/b.deg),
   curve:b.curve.map((v,i)=>i<=32?v:1-(1-v)*spin/b.drop),
   force:b.force.map((v,i)=>i<=32?v:1-(1-v)*spin/b.loss),
   lag:b.lag*(1.38-.56*q),sx:b.sx*(1.36-.58*q),sb:b.sb,
   rr:b.rr*(1.56-.98*q)+.5*Math.max(0,a.rr-b.rr),
   plough:n===3||n===4?.16+1.28*(1-q):1
  }
 })
});
function fitment(g,m=coating.mode,setup=null){
 if(setup?.rrKit!=null){
  const r=m===0?+!!g:m===1?2:m===4?3:m===5?4:m===6?5:-1;
  if(r>=0)return rrEnvelopes[r][setup.rrKit]
 }''')
    change('Car.fitment=fitment;', 'Car.affinity=rrRating;Car.fitment=fitment;')
    change('w.extraDrag=p.extraDrag;', 'w.extraDrag=p.extraDrag*(kit.plough??1);')
    change('spec[k];d.kit=k;', 'spec[k];d.kit=c.rrKit=k;')
    change('car.tyreChoice=saved.tyreChoice;', 'delete car.rrKit;car.tyreChoice=saved.tyreChoice;')
    change('[6,6,0,1]];','[6,6,1,1]];')
    change("'I4 / Studs'", "'I4T / Studs'")
    # Timing is already forecast separately by rrBot. A matching road card
    # can improve a driver's own traction or punish an opponent's setup.
    change('const mine=d.held===d.kit,good=p.skill[d.held]>=p.skill[kind]+6;', '''const fit=Car.affinity,delta=fit(d.kit,d.held)-fit(d.kit,kind);
     const target=revenge||nearby.reduce((a,b)=>!a||abs(b.c.s-c.s)<abs(a.c.s-c.s)?b:a,null);
     const swing=target?delta+fit(target.kit,kind)-fit(target.kit,d.held):delta;
     const mine=d.held===d.kit,good=swing>16||delta>=-8&&p.skill[d.held]>=p.skill[kind]+6;''')
    change('!mine&&d.kit!==kind&&(age>4.4||threat&&age>1.8)', '!mine&&d.kit!==kind&&(age>5.3||swing>=-8&&threat&&age>1.8)')
    change('merit=n===d.kit?6:n===kind?0:(p.skill[n]-74)*.084+1.1*risk;', '''merit=n===d.kit?6:n===kind?0:(p.skill[n]-74)*.084+1.1*risk+(Car.affinity(d.kit,n)-65)*.048;''')
    change('merit=n===kind?7:n===d.held?6:d.kit===kind?-3:n===p.kit?3:d.bot===6?2.5:.38;', '''const surface=warning>=0?warning:kind;
       const gain=Car.affinity(n,surface)-Car.affinity(d.kit,surface);
       merit=n===surface?7:n===d.held&&warning<0?6:(n===p.kit?2.5:d.bot===6?1.9:.38)+.085*gain;''')
    # Wheel.set is a yielded steering toe and displacement. Move the
    # physical upright outboard instead, then bias the stock mesh pivot.
    change('d.kit=c.rrKit=k;', '''d.kit=c.rrKit=k;
  for(const w of c.wheels)w.x=Math.sign(w.x)*(k===3?.85:.791);
  if(c.rigid)c.rigid.hull=Car.fittedShell(c);''')
    change('w.compression,w.set],84+j)', 'w.compression,w.set+(c.rrKit===3?.059*Math.sign(w.x):0)],84+j)')
    change('),a.set],84+4*i)', '),a.set+(car.rrKit===3?.059*Math.sign(a.x):0)],84+4*i)')
    change('let dx=a-ax.x,dy=b-.35,dz=c-ax.z;', 'let dx=a-.791*Math.sign(ax.x),dy=b-.35,dz=c-ax.z;')
    change('if(!c.hubMask&&!c.wheels.some((w,i)=>bent(c,w,i)))return hull;', 'if(c.rrKit!==3&&!c.hubMask&&!c.wheels.some((w,i)=>bent(c,w,i)))return hull;')
    change('else if(bent(c,w,i)){','else if(c.rrKit===3||bent(c,w,i)){')
    # Seven faster cars can keep filling every tile packet at the leader's
    # wheels. Give deferred rows the first quarter of the next packet in
    # submission order. Re-encode from live terrain, never stale bytes.
    change('function collect(station,mode,g,known,maxBytes=16384){','function collect(station,mode,g,known,maxBytes=16384,fair=false){')
    change('const now=known.clock=(known.clock||0)+1;', '''const now=known.clock=(known.clock||0)+1;
  const pending=fair?(known.waiting??=new Set()):null;''')
    change('if(!sent&&rec.data.length===9||n+rec.data.length>cap)return;', '''if(!sent&&rec.data.length===9){pending?.delete(key);return}
   if(n+rec.data.length>cap){if(sent?.seq!==rec.seq)pending?.add(key);return}
   pending?.delete(key);''')
    change('if(!source&&!sent)return;', 'if(!source&&!sent){pending?.delete(key);return}')
    change('  // Start at the driver\'s tyres.', '''  if(pending)for(const key of pending){
   const bank=key>>16,row=(key<<16)>>16;
   if(Math.abs(row-center)>261||!(bank===layer||bank===1&&g))pending.delete(key);
   else add(bank,row);
   if(n>=cap*.25)break
  }
  // Start at the driver's tyres.''')
    change('tiles.collect(d.c.s,coating.mode,gravel,p.known,16384)', 'tiles.collect(d.c.s,coating.mode,gravel,p.known,16384,true)')
    return s
