"""A contact-limited turn toward the nose under power, in the arcade solver."""
def apply(s,strength=.7,lead=.07,catch=.42,arm=.16,road=.54):
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,a
        s=s.replace(a,b)
    edit('  return {...a,rating,drive:drive*q', '''  // Cache powered turn authority per kit and surface. Dry asphalt
  // already has substantial lateral bite, so it needs less assistance.
  const pull35=(.24+.76*q*q)*(n===0?ROAD:1);
  return {...a,rating,pull35,drive:drive*q'''.replace('ROAD',str(road)))
    edit('let tx=0,ty=0,tz=0,slip=0,n=0;','let tx=0,ty=0,tz=0,slip=0,n=0,pull35=0,live35=0,side35=0;')
    edit('        const available=base33*(1+.36*gas33);','''        if(gas33&&base33>0&&(!map||map.grip)){
          pull35+=gas33*base33*(rubber22.pull35??0);live35++
        }
        const available=base33*(1+.36*gas33);''')
    edit('        fx+=x;fy+=y;fz+=z;', '''        if(gas33&&!scraping)side35+=gas33*(x*right[0]+z*right[2]);
        fx+=x;fy+=y;fz+=z;''')
    edit('      // Equal/opposite axle forces above also provide yaw damping.', '''      // A powered drift turns velocity toward the car, never the road.
      // Limit authority with real loaded, driven contacts and local kit match.
      if(live35>=2&&speed>5&&!c.crashing&&!c.off&&up[1]>.87){
        const a=v[0]/speed,b=v[2]/speed;
        const ahead=f[0]*a+f[2]*b;
        const authority=smooth(5,15,speed)*smooth(.18,.67,ahead)*(1-c.impact);
        const sideG=abs(side35)*inv;
        // At high lateral load, shorten the effective roll arm of the
        // powered tyres only. External hits still use their real lever arms.
        const roll35=ARM*side35*authority*smooth(7,13,sideG);
        tx-=f[0]*roll35;tz-=f[2]*roll35;
        const t=min(pull35,14*mass)*authority;
        const turn=cap(4*(f[0]*b-f[2]*a+LEAD*c.stick),-1,1);
        const push=STRENGTH*t*turn;
        fx+=push*b;fz-=push*a;
        CATCH
      }
      // Equal/opposite axle forces above also provide yaw damping.'''.replace('ARM',str(arm)).replace('LEAD',str(lead)).replace('STRENGTH',str(strength)).replace('CATCH',('ty-='+str(catch)+'*t*cap(omega[1]-c.stick*11*tires.lat/speed,-1,1)*smooth(.15,.58,abs(c.slide));') if catch else ''))
    return s
