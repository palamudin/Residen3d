# One split control and one surface table for the live title and the studio.
i=s.index('   <div id="quad"')
j=s.index('   </div>',i)+9
quad=s[i:j].replace('id="quad"','id="menuQuad"').replace('id="q','id="menu')
patch('<section id="launch" aria-label="Pikes Peak main menu" hidden>', '''<section id="launch" aria-label="Pikes Peak main menu" hidden>
  <div id="mountainShot" aria-hidden="true"></div>
'''+quad)
patch('19.99 km</small></div></div>', '''19.99 km</small></div>
  <button type="button" id="npPromo" aria-label="Photo studio" title="Photo studio (O)"><svg aria-hidden="true"><use href="#camera"/></svg><span>Photo studio</span></button></div>''')
i=s.index('   <label>Comparison<select id="photoCompare"')
s=s[:i]+use('studio.html')+s[s.index('\n',i)+1:]
patch('<h2>Photo mode</h2>','<h2>Photo studio</h2>')
patch("const layers=['loader','launch'].map(id=>attachWipe(document.getElementById(id),v=>layers.forEach(w=>w.set(v))));",
  "const load=attachWipe(document.getElementById('loader'),v=>load.set(v));return load")
patch('function titleWipe(){',use('promo.js')+'\nfunction titleWipe(){')
patch('titleWipe();','const loadSplit=titleWipe();')
patch(" const items=['quick','course','npMenu'",use('title.js')+" const items=['quick','course','npMenu'")
patch('  focusHome(homeItem)\n }', '''  focusHome(homeItem);
  if(!titleKey)mainSplit.set(loadSplit.value/100,.5);
  paintTitle()
 }''')
patch('    home=false;', '    releaseTitle();home=false;')
patch('if(race.active||!ready||home||selecting||examining||pace.running||photo?.active', 'if(race.active||!ready||home&&!promo||selecting||examining||pace.running&&!title||photo?.active')
patch('  photo??=createPhotoMode();', '  if(!title){photo??=createPhotoMode()}')
patch('  if(!prior)pace.pause();\n  paused=true;controlsOff();flightUI();updateMotor(.016);\n  $(\'overlay\').hidden=true;$(\'notice\').style.opacity=0;\n  photo.open({', '''  const session={
   point:home?mainSplit.point:null,''')
patch("    if(prior)$('openPhoto').focus({preventScroll:true})\n   }\n  })",'''    if(home){paintTitle();$('npPromo').focus({preventScroll:true})}
    else if(prior)$('openPhoto').focus({preventScroll:true})
   }
  };
  if(title){stageShot(session);return}
  if(!prior)pace.pause();
  paused=true;controlsOff();flightUI();updateMotor(.016);
  $('overlay').hidden=true;$('notice').style.opacity=0;
  photo.open(session)''')
patch("   if(home&&$('confirmGrade').hidden&&!e.ctrlKey){", """   if(home&&$('confirmGrade').hidden&&!e.ctrlKey){
    if(e.code==='KeyO'&&!launch.hidden){e.preventDefault();if(!e.repeat)photograph(true);return}""")
patch("const name='Pikes-Peak-'+(compare.value==='live'?live.gravel?'gravel':'tarmac':compare.value)", """const name='Pikes-Peak-'+(compare.value==='live'?single.value<0?live.gravel?'gravel':'tarmac':studioBase(+single.value&1)+'-'+conditions[+single.value>>1].replace(' ','-'):compare.value)""")
# Preserve the 120 Hz contact profile. Extra accumulation is local to the still.
patch('skin.update(frame,gravel,car.s);','''skin.update(frame,gravel,car.s);
  if(cam.photo&&cam.deepSnow&&coating.mode===3)frame[179]=1.18;''')
patch('return h.x*(1.-smoothstep(5.45,5.95,abs(x)))-cut*h.y;', '''let deep=select(0.,.064,C.wx.w>1.);\\n return (h.x+deep)*(1.-smoothstep(5.45,5.95,abs(x)))-cut*(h.y+.82*deep);''')
patch('let mask=select(.24+.69*scatter,.991-.175*pack,snow);', '''let mask=select(.24+.69*scatter,select(.991-.175*pack,1.-.06*pack,C.wx.w>1.),snow);\\n    if(C.wx.w>1.){loose*=vec3f(1.04,1.055,1.075)*(.955+.1*marbling);}''')
patch('let loose=mix(crust,crust*vec3f','var loose=mix(crust,crust*vec3f')
patch('let cap=top*C.wx.w*smoothstep','let cap=top*min(1.,C.wx.w)*smoothstep')
# Lite frost uses the actual atlas coverage above a branch to weight settled snow.
patch(' const trees=[],needles=[],mask=assets.pavement', ' const frost=[],trees=[],needles=[],mask=assets.pavement')
patch('  trees.push(mips)\n }\n const stones=[];', '''  trees.push(mips)
 }
 function winterTree(i){
  if(frost[i])return frost[i];
  const c=document.createElement('canvas');c.width=384;c.height=768;
  const g=c.getContext('2d');g.drawImage(trees[i][0],0,0);
  const image=g.getImageData(0,0,384,768),p=image.data;
  for(let j=0;j<p.length;j+=4)if(p[j+3]){
   const a=((p[j-1533]||0)+(p[j-4605]||0)+(p[j-10749]||0))/765;
   const light=lim(.13+p[j+1]/220+.46*(1-a));
   const amount=lim(.13+.79*(1-a)+.27*light);
   for(let k=0;k<3;k++)p[j+k]=lerp(p[j+k],(212+k*19)*light,amount)
  }
  g.putImageData(image,0,0);return frost[i]=c
 }
 const stones=[];''')
patch('  const shrink=cam.photo?', '''  const snowStill=cam.photo&&coating.mode===3,deep=snowStill&&cam.deepSnow;
  const shrink=cam.photo?''')
patch('wx===3?[222,231,240]', 'wx===3?deep?[227,239,252]:[222,231,240]')
patch('wx===3?.95-.18*pack', 'wx===3?deep?.995-.06*pack:.95-.18*pack')
patch('row.push(project(at(r,x,-.012*Math.abs(x)-depth),x,k));','''const powder=snowStill?((deep?.15:.086)-(deep?.117:.065)*coating.sample(k,x,gravel))*(1-smooth(5.34,6.65,Math.abs(x))):0;
    row.push(project(at(r,x,-.012*Math.abs(x)-depth+powder),x,k));''')
patch('    q[8]=(75-31*forest+36*stone)*lit*(warm?.89:1)+15*lim(1.1-lit);','''    q[8]=(75-31*forest+36*stone)*lit*(warm?.89:1)+15*lim(1.1-lit);
    if(snowStill){q[6]=195*lit;q[7]=212*lit;q[8]=233*lit}''')
patch('ctx.drawImage(trees[type][lod],x-h*.25','ctx.drawImage(snowStill?winterTree(type):trees[type][lod],x-h*.25')
patch('  // Lens falloff helps frame the road', '''  if(cam.photo&&coating.mode&&coating.mode!==4){
   const rain=coating.mode===1;
   ctx.fillStyle=rain?'#15304624':'#b1cee410';ctx.fillRect(0,0,W,H);
   ctx.fillStyle=rain?'#e3f5ff47':'#f6fcffb8';
   ctx.beginPath();
   for(let i=0,n=W*H*(rain?.00052:.00033);i<n;i++){
    const x=hash01(314,i)*W,y=hash01(88,i)*H,r=(.2+hash01(19,i)**5)*H/660;
    if(rain||!snowStill&&i%2){ctx.moveTo(x,y);ctx.lineTo(x+1.5*r,y-8*r);ctx.lineTo(x+r*.65,y)}
    else{ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,tau)}
   }
   ctx.fill()
  }
  // Lens falloff helps frame the road''')
