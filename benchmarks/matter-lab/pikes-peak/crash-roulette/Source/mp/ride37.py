"""R37. Spatial input to the existing four wheel solver. SI units."""
import json

def apply(s):
    def rep(old,new,count=1):
        nonlocal s
        assert s.count(old)==count,(old,s.count(old))
        s=s.replace(old,new)
    def shader(old,new):
        rep(json.dumps(old)[1:-1],json.dumps(new)[1:-1])

    # Same signed substrate as mud37. Load-bearing clay can lie below
    # the pool. Water depth affects resistance but cannot support a hub.
    rep('function sealedDepth(s,x){\n const pool=smooth(.24,.81,.66*valnoise(.63*x,.33*s)+.34*valnoise(1.82*x,.93*s));',
        '''function pool37(s,x){return smooth(.24,.81,.66*valnoise(.63*x,.33*s)+.34*valnoise(1.82*x,.93*s))}
function sealedDepth(s,x){
 const pool=pool37(s,x);''')
    rep('  const h=apron*(wet?rain:pr[0]-pr[1]*pressure);','''  let h=apron*(wet?rain:pr[0]-pr[1]*pressure),pond=0,bank=0;
  if(mode===4){
   const pool=pool37(s,x),clod=valnoise(8*x,5*s)-.5;
   bank=apron*(.099+.036*clod)*Math.max(0,-pressure);
   h=apron*(.016+.014*(.5-pool)+.010*clod-.043*clear)+bank;
   pond=lim((apron*(.004+.008*pool)-h)/.036)
  }else if(mode===3||mode===5||slush){
   const drift=valnoise(x*.81,s*.43)-.5,wind=valnoise(2.3*x,1.64*s)-.5;
   h+=apron*(1-clear)*pr[0]*(.49*drift+.19*wind)
  }''')
    rep('  // Nominal coefficients', '''  if(mode===4)p.heap=bank;
  // Nominal coefficients''')
    rep('  p.cut+=wet?', '''  if(mode===4){p.extraDrag+=.84*pond+.43*pocket;p.grip*=1-.13*pond}
  p.cut+=wet?''')
    shader('return (h.x+deep)*edgeWeight(x)-cut*(h.y+.82*deep);','''var depth=h.x+deep;
if(wx.x==3.||(wx.x==2.&&wx.y>.006)){
 let drift=sealedNoise(vec2f(.81*x,.43*s))-.5;
 let wind=sealedNoise(vec2f(2.3*x,1.64*s))-.5;
 depth*=1.+(.49*drift+.19*wind)*(1.-sat(cut/max(.0001,edgeWeight(x))));
}
return depth*edgeWeight(x)-cut*(h.y+.82*deep);''')
    # Spatial corrugation is generated once in the spine and read by both
    # the CPU tyre contacts and GPU road mesh (including its normal).
    rep('  const hard=roll+.39*seam+n(5.27,14)*.018+n(2.34,15)*.007;',
        '''  const wash=smooth(.24,.75,n(12,18)+.5);
  const hard=roll+.39*seam+n(5.27,14)*.022+n(2.34,15)*.012
   +(n(1.36,16)*.028+n(2.78,17)*.018)*(.48+.93*wash);''')

    # Support is sampled at fixed step in road coordinates. A soft tyre
    # follows a low-pass version of the clod contact. No clock-based shake.
    rep('  const axles=[','''  // Surface pair per weather. Yield into previously uncut material (m),
  // compliance pole (rad/s), damping ratio, maximum shaft speed (m/s).
  const media37=[
   [0,86,.81,.91],[.002,74,.68,1.21],
   [.0004,84,.88,.91],[.003,69,.77,1.12],
   [.009,62,.85,.93],[.011,60,.83,1.01],
   [.032,51,.83,.94],[.034,50,.82,.97],
   [.004,67,.87,.93],[.022,60,.72,1.14],
   [.063,41,.82,1.03],[.065,40,.81,1.04],
   [0,88,.74,.9],[0,78,.69,1.13]
  ];
  function follow37(w,dt,tire,active){
    const raw=w.road+(w.shiftH||0);
    if(!active||w.ground37==null||w.bed37==null){
      w.hubV37=w.sink37=0;w.bed37=active&&w.ground37!=null?raw:null;return 0
    }
    const m=media37[w.ground37];
    const target=w.yield37*cap(w.load/3250*.222/tire.width,0,1.26);
    w.sink37+=(target-w.sink37)*dt/(dt+.056);
    const rate=m[1]*cap(w.pressure/222,.75,1.1),a=rate*dt;
    const velocity=(w.hubV37+a*rate*(raw-w.sink37-w.bed37))/(1+a*(a+2*m[2]));
    w.hubV37=cap(velocity,-m[3],m[3]);
    w.bed37+=dt*w.hubV37;
    return cap(w.bed37-raw,-.095,.047)
  }
  const axles=[''')
    rep('        if(old!==kit){','''        const k37=key22??(coating.mode*2+Number(g22)),cover=k37>>1;
        if(w.ground37!==k37||old!==kit){
          w.shiftH=this.rigid&&old?(w.bed37??(w.road+(w.shiftH||0)))-p.height:0;
          w.sink37=0;
          w.ground37=k37
        }
        const soft=cover===4&&!g22?cap(p.layer/.013):1;
        w.yield37=media37[k37][0]*soft*(1-p.sweep)*(1-smooth(5.45,5.95,abs(x)));
        if(old!==kit){''')
    rep('''          // Move the spring seats gradually when a layer appears beneath a
          // moving car. Leave the body pose, momentum and airborne state alone.
          w.shiftH=this.rigid&&old?w.road+(w.shiftH||0)-p.height:0
''','')
    # The detailed (damaged) tyre still has to reach the highest of seven
    # bands. Never bridge air or lift a wheel through a rock / kerb.
    rep('    const shim=min(0,w.shiftH);','''    const flex37=dt?follow37(w,dt,w.waveTyre22||kit,!c.off&&!c.crashing&&up[1]>.87&&abs(c.x)<5.9)
      :w.bed37==null?0:cap(w.bed37-w.road-(w.shiftH||0),-.095,.047);
    const shim=min(0,w.shiftH+flex37);''')
    rep('''        const travel=up[1]>.44?(bottom+w.shiftH-this.y-r[1])/up[1]:-.17;''','''        const delta37=follow37(w,dt,w.waveTyre22||tires,!c.off&&edge<=0&&up[1]>.87&&!c.crashing);
        const travel=up[1]>.44?(bottom+w.shiftH+delta37-this.y-r[1])/up[1]:-.17;''')
    rep('Math.hypot(1,...grad):vy;', 'Math.hypot(1,...grad):vy-w.hubV37;')
    # Extra drawbar resistance depends on the amount of tyre front face
    # immersed in uncompacted material. It disappears when the tyre lifts.
    # Limit only the extra sinkage drag. A coasting tyre in thin snow
    # retains steering authority even on the race compound.
    rep('const resistance=(rolling+9.81*','const coastN=(rolling+9.81*')
    rep(')*load/9.81+brakeN*(front?.31:.19)', ''')*load/9.81;
        const ploughN=w.sink37*13*(rubber22.plough??1)*load/9.81;
        const resistance=coastN+min(ploughN,max(0,.82*base33*rubber22.brake/rubber22.lat-coastN))+brakeN*(front?.31:.19)''')
    # The next owner and a freshly reattached wheel must start with
    # support at this position, never a stale contact from before the swap.
    rep('for(const {c} of grid)for(const w of c.wheels)w.shiftH=0;', '''for(const {c} of grid)for(const w of c.wheels){
    w.shiftH=w.hubV37=w.sink37=0;w.bed37=null
   }''')
    rep('c.hubMask&=~bit;w.lost=false;', 'c.hubMask&=~bit;w.lost=false;w.bed37=null;w.hubV37=w.sink37=0;')
    return s
