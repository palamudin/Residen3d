  // Road speed at a reference 7140 rpm, 338 mm rolling radius. Shaft
  // gain is crank rad/s per m/s at that radius, also N per Nm at unity efficiency.
  function gearbox(name,limits,reverse,shift,up,down){
    const ratios=limits.map(x=>x?7140*Math.PI/(30*x):0);
    const braking=ratios.map(g=>g*1300/(1300+4/.35**2+.34*g*g));
    return Object.freeze({name,ceiling:Object.freeze(limits),reverse,shift,up,down,
      reverseGain:-7140*Math.PI/(30*reverse),
      shaftRatio:Object.freeze(ratios),overrunGain:Object.freeze(braking)})
  }
  const boxes=Object.freeze([
    gearbox('City',[0,19.8,32,43,52,59,65],10,.215,.885,.650),
    gearbox('Sport',ceiling,10.5,.118,.925,.760),
    gearbox('Race',[0,23,36,47,58,69,80],9.8,.068,.963,.842),
    gearbox('Rally',[0,14,22,30,38,45,52],8.5,.082,.928,.789)
  ]);
