patch("const layers=['Dry','Rain','Sleet','Snow','Mud'];","const layers=['Dry','Rain','Sleet','Snow','Mud','Deep snow','Ice'];")
patch('[.016,.043,.59,.94,.43,.21,.84,0]];', '''[.016,.043,1,.94,.43,.21,.84,0],
  [.150,.117,1,1.21,.52,.93,.08,1.18],
  [.004,.002,1,.01,.08,0,.74,.24]];''')
patch('m=lim(m|0,0,4);if(mode!==m)','m=lim(m|0,0,6);if(mode!==m)')
patch('Array.from({length:10},()=>new Map())','Array.from({length:14},()=>new Map())',2)
patch('frame.set([mode,p[5]', 'frame.set([mode===5?3:mode===6?2:mode,p[5]')
patch('const wxMode=coating.mode;', 'const wxMode=coating.mode===5?3:coating.mode===6?2:coating.mode;')
patch('if(coating.mode&&!cam.inspect)','if(coating.mode&&coating.mode!==6&&!cam.inspect)')
patch('coating.mode===3?30300','(coating.mode===3||coating.mode===5)?30300')
patch('const snowStill=cam.photo&&coating.mode===3,deep=snowStill&&cam.deepSnow;', 'const deep=coating.mode===5,snowStill=coating.mode===3||deep;')
patch(')),wx=coating.mode;', ')),wx=deep?3:coating.mode===6?2:coating.mode;')
patch('cam.photo&&coating.mode&&coating.mode!==4','cam.photo&&coating.mode&&coating.mode!==4&&coating.mode!==6')
patch('(coating.mode+1)%5','(coating.mode+1)%layers.length')
patch("s.toLowerCase()===params.get('weather')","s.toLowerCase()===(params.get('weather')||'').toLowerCase().replace(/[-_]/g,' ')")
patch('<option>Mud · gravel</option>', '<option>Mud · gravel</option><option>Deep snow</option><option>Ice</option>',3)
patch('rain, sleet, snow, mud and dry roads','rain, sleet, snow, mud, deep snow, ice and dry roads')
# Apply solver edits inside the main game only. The immutable terrain build
# worker does not simulate cars or run atmospheric contact.
prefix,s=s[:s.index('// PEAK WORLD BEGIN')],s[s.index('// PEAK WORLD BEGIN'):]
def replaceRange(a,b,text):
 i=s.index(a)
 patch(s[i:s.index(b,i)],text)
patch('const coating=(()=>{',use('fitment.js')+'\nconst coating=(()=>{')
replaceRange('  const turn=wet?', '  p.extraDrag=', '''  // Nominal coefficients are in the kit. Only local conditions go here.
  const turn=wet?.035*clear-.16*flood*speed+(g?.22*clear:0):
   slush?.26*clear-.10*flood*speed:mode===6?-.025*clear:
   mode===3||mode===5?.083*clear-.037*speed:.088*clear-.15*pocket;
  p.grip*=lim((1+turn)*(1-.20*edge),.58,1.26);
''')
patch('grip left, drag','reserved, drag')
patch('rad=.133+.048*Math.abs(ratio)', 'rad=.5*(c.kit?.width||.22)+.023+.048*Math.abs(ratio)')
patch('const radius=.144+.022*strength','const radius=.034+.5*(car.kit?.width||.22)+.022*strength')
patch('this.grit=this.rough=this.depth=0; this.grip=1;', 'this.kit=null;this.ride=0;this.grit=this.rough=this.depth=0; this.grip=1;')
patch('this.heave=(h[0]+h[1]+h[2]+h[3])*.25;', 'this.heave=(h[0]+h[1]+h[2]+h[3])*.25+this.ride;')
patch('this.roll*a.x-.035;', 'this.roll*a.x-.035+this.kit.radius-.348;')
patch('let grip=0,grit=0,rough=0,depth=0;', '''let grip=0,grit=0,rough=0,depth=0;
      const old=this.kit,kit=this.kit=fitment(gravel);
      if(!this.rigid)this.ride=kit.lift;''')
patch('w.grip=p.grip*(.7+.3*w.pressure/225);', '''if(old!==kit){
          w.pressure=max(115,kit.kPa-(old?.kPa??225)+w.pressure);
          w.kappa=(w.kappa||0)*((old?.radius||kit.radius)/kit.radius);
          // Move the spring seats gradually when a layer appears beneath a
          // moving car. Leave the body pose, momentum and airborne state alone.
          w.shiftH=this.rigid&&old?w.road+(w.shiftH||0)-p.height:0
        }
        w.grip=p.grip*(.7+.3*w.pressure/kit.kPa);''')
patch('const forward=max(0,this.longSpeed);','const ratio=(this.kit?.radius||.338)/.338,forward=max(0,this.longSpeed);')
patch('forward>ceiling[next]*.925','forward>ceiling[next]*ratio*.925')
patch('forward<ceiling[next-1]*.76','forward<ceiling[next-1]*ratio*.76')
patch('forward>ceiling[next])','forward>ceiling[next]*ratio)')
patch('this.top=this.gear<0?10.5:ceiling[this.gear];','this.top=(this.gear<0?10.5:ceiling[this.gear])*ratio;')
patch('coast*overrunGain[c.gear]*c.coast','coast*overrunGain[c.gear]*(.338/(c.kit?.radius||.338))*c.coast')
patch('(gravel?8.1:11.5)*this.frontGrip','9.81*(this.kit||fitment(gravel)).lat*this.frontGrip')
patch('const peak=(g?.171:.12)*this.targetSlip','const peak=(this.kit||fitment(g)).rad*this.targetSlip')
replaceRange('  const tireTables=[false,true]', '  function lookup(table,i)', '')
patch('tires=tireTables[+!!g];','''tires=c.kit||fitment(g);
      c.ride+=cap(tires.lift-c.ride,-.28*dt,.28*dt);''')
patch('const pullN=mass*','const pullN=mass*(.338/tires.radius)*')
patch('const brakeN=c.brake*mass*(g?7.96:11.48);','const brakeN=c.brake*mass*12.75;')
patch('rolling=(g?.45:c.coast?.09:.18)+c.rough*.23+c.grit*.55+c.depth*3.6;', 'rolling=9.81*tires.rr+(c.coast?0:.09)+c.rough*.19+c.grit*.51+min(.045,c.depth)*2.2;')
patch('up[j]*baseY;', 'up[j]*(baseY+c.ride);')
patch('const travel=up[1]>.44?(bottom-this.y-r[1])/up[1]:-.1;', '''w.shiftH=(w.shiftH||0)+cap(-(w.shiftH||0),-.36*dt,.36*dt);
        const travel=up[1]>.44?(bottom+w.shiftH-this.y-r[1])/up[1]:-.17;''')
patch('const stroke=cap(travel,-.08,.113);','const stroke=cap(travel,-.08/tires.damp,.113/tires.damp);')
patch('w.compression=stroke-.035;', 'w.compression=stroke-.035-c.ride+tires.radius-.348;')
patch('w.travel-.066','w.travel-.066/tires.damp')
patch('setup.spring*w.travel+setup.bar*twist','setup.spring*tires.spring*w.travel+setup.bar*tires.bar*twist')
patch('setup.damper*vy;', 'setup.damper*tires.damp*vy;')
patch('const load=w.travel<-.08?', 'const load=w.travel<-.08/tires.damp?')
patch('const resistance=(rolling+', 'const resistance=(rolling+')
patch('brakeN*(front?.31:.19)', 'brakeN*(front?.31:.19)')
replaceRange('        let fl=drive-cap(', '          const slideBias=', '''        const request=drive-cap(along*mass/(dt*6),-resistance,resistance);
        const braking=request*along<0;
        const limitX=available*(braking?tires.brake:tires.drive)/tires.lat;
        const share=abs(request)/max(1,limitX),peakX=braking?tires.sb:tires.sx;
        const target=sign(request)*peakX*(braking?min(1,lookup(tires.slip,share*32)):lookup(tires.slip,share*32));
        w.kappa=locked?-sign(along):chase(w.kappa||0,target,dt,tires.lag);
        let fl=sign(request)*limitX*(braking?min(1,share):lookup(tires.force,share*32));
        let fs=sign(alpha)*response*available;
        if(locked){
          const k=.82/max(.55,Math.hypot(side,along));
          fl=-k*limitX*along;fs=-k*available*side;
        }else{
          const budget=available*Math.sqrt(max(0,1-(fl/max(1,limitX))**2));
''')
patch('along/.35*(1+.23*cap((abs(drive)-.73*available)/max(1,available)))','(along+max(abs(along),min(4,abs(drive)/800))*w.kappa)/tires.radius')
patch('const skidSpeed=along-.35*spin;', 'const skidSpeed=along-tires.radius*spin;')
patch('max(0,(abs(drive)-available*.79)/max(1,available))','max(0,abs(w.kappa)/peakX-.79)')
patch('  Car.pair=peakContacts;', '  Car.fitment=fitment;Car.kits=tyreKits;Car.pair=peakContacts;')
patch('const index=(dir<0?2:0)+(gravel?1:0);','const kit=fitment(gravel),index=(dir<0?2:0)+(gravel?1:0)+coating.mode*4;')
patch('const lateral=gravel?5.55:7.45;', 'const lateral=min(gravel?5.55:7.45,6.7*kit.lat);')
patch('const cruise=gravel?42:52,brake=gravel?4.45:5.65;', 'const cruise=min(gravel?42:52,52*sqrt(kit.lat)),brake=min(gravel?4.45:5.65,5.6*kit.brake);')
patch('const power=(gravel?5.95:8.9)*car.grip', 'const power=min(8.9,kit.drive*7.7)*car.grip')
s=prefix+s
patch('<p>Y cycles conditions.', '<p id="tyreFit" aria-live="polite"></p>\n   <p>Y cycles conditions.')
patch("gravel=flag;settleRoad();", """gravel=flag;settleRoad();
   const k=fitment(gravel);
   label('tyreFit',k.name+'  ·  '+Math.round(1000*k.width)+' mm / R'+k.rim+'  ·  '+k.kPa+' kPa  ·  Ride '+(k.lift>0?'+':'')+Math.round(1000*k.lift)+' mm');""")
patch("row('Air kPa',w=>Math.round(w.pressure)),", """row('Air kPa',w=>Math.round(w.pressure)),
    row('Slip %',w=>Math.round(100*(w.kappa||0))),
    fitment(gravel).name+'  ·  Ride '+Math.round(car.ride*1000)+' mm',""")
patch('frame.set([a.angle,a.steer,a.compression,a.set]', 'frame.set([a.angle,a.steer,a.compression+(cam.photo&&car.kit?fitment(gravel).radius-car.kit.radius:0),a.set]')
patch('const hub=project(centre),R=F*hub[2]*.35;', 'const kit=fitment(gravel),hub=project(centre),R=F*hub[2]*kit.radius;')
patch('centre[i]+axle[i]*side+up[i]*height+roll[i]*along','centre[i]+axle[i]*side*(kit.width/.254)+(up[i]*height+roll[i]*along)*(kit.radius/.35)')
patch('let h=depths[u32(C.wx.x)];','let h=select(depths[u32(C.wx.x)],vec2f(.004,.002),C.wx.x==2.&&C.wx.y<.006);')
patch('let mask=select(.24+.69*scatter,','let mask=select(select(.24+.69*scatter,.12+.27*scatter,C.wx.y<.006),')
patch('sparkle*=.13;reflected*=.11;', 'let glaze=ice&&C.wx.y<.006; sparkle*=select(.13,1.45,glaze);reflected*=select(.11,1.42,glaze);')
patch("KeyY:()=>changeLayer((coating.mode+1)%layers.length)", "KeyY:cycleWeather")
patch(" function readPad(){", """ function cycleWeather(){changeLayer((coating.mode+1)%layers.length)}
 function readPad(){""")
patch("if(pressed(13))flip();if(pressed(3))surface();", "if(pressed(14))cycleWeather();if(pressed(13))flip();if(pressed(3))surface();")
patch('Y changes surface, hold X to', 'Y switches tarmac and gravel. D-pad left cycles weather. Hold X to')
patch('Y cycles conditions.', 'Y on keyboard or D-pad left cycles conditions.')
patch("${row('Grip','%',v=>fixed(v.grip*100))}", """${row('Patch','%',v=>fixed(v.grip*100))}
   ${row('Slip','%',v=>fixed((v.kappa||0)*100,1))}
   ${row('Peak μy','',v=>fixed(fitment(gravel).lat*v.grip,2))}""")
patch("${pair('Front grip',pct(car.frontGrip))}${pair('Rear grip',pct(car.rearGrip))}", """${pair('Tyres',fitment(gravel).name)}${pair('Ride trim',fixed(car.ride*1000)+' mm')}
   ${pair('Front μy',fixed(fitment(gravel).lat*car.frontGrip,2))}${pair('Rear μy',fixed(fitment(gravel).lat*car.rearGrip,2))}""")
patch("'Grip F '+(100*car.frontGrip).toFixed()+'%  ·  R '+(100*car.rearGrip).toFixed()+'%'", "'Peak μy F '+(fitment(gravel).lat*car.frontGrip).toFixed(2)+'  ·  R '+(fitment(gravel).lat*car.rearGrip).toFixed(2)")
# Tread families in the close-up Lite wheel camera.
patch("   for(let j=0;j<51;j++){\n    const a=axangle(flip*wheel.angle+j*tau/51);", """   const repeats=[69,54,44,44,53,49,49,43,29][kit.id];
   for(let j=0;j<repeats;j++){
    const a=axangle(flip*wheel.angle+j*tau/repeats);""")
patch("gravel?'#d5ad8155':'#b2b6c444',R*.009)", """gravel?'#d5ad8155':'#b2b6c444',R*.009)
    if(kit.id===7&&!(j%2)){
     for(let side of [-1,1]){
      const a0=rim(a,.354,.128*side),b0=rim(a+.12,.356,0);
      line(...a0.slice(0,2),...b0.slice(0,2),'#1a1f26',R*.041);
      line(...a0.slice(0,2),...b0.slice(0,2),'#bacbd3',R*.023)
     }
    }else if(kit.id===5||kit.id===6){
     for(const x of [-.089,.091]){
      const q=rim(a,.354,x*(1-.32*(j%2)));
      ctx.beginPath();ctx.arc(q[0],q[1],R*.009,0,tau);ctx.fillStyle='#dfedf5';ctx.fill()
     }
    }""")
patch("for(const offset of [-.065,.065]){","for(const offset of (kit.id===1?[-.087,-.03,.025,.075]:kit.id>=7?[]:[-.065,.065])){")
