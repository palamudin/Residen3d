# A change of weather only touches the covering. A base toggle keeps it.
patch('''   if(m===4)base=true;
''','')
patch('''   if(!flag&&coating.mode===4)coating.set(1);
''','')
patch('   surface(base,true);\n   if(paused)pauseActions()', '   applyRoad(base,true);\n   if(paused)pauseActions()')
patch('''   if(race.change(coating.mode,flag))return;
   if(gravel!==flag&&coating.mode)''','''   if(race.change(coating.mode,flag))return;
   applyRoad(flag,silent)
 }
 function applyRoad(flag,silent){
   if(gravel!==flag&&coating.mode)''')
patch('''Y on keyboard or D-pad left cycles conditions. Ctrl switches the base road. Mud uses gravel, so switching to tarmac in mud brings up rain. Fresh layer clears only this condition’s tracks for this road. Winter and mud tracks last until reload.''','''Y or D-pad left cycles the covering. Ctrl or the top face button swaps tarmac and gravel underneath it. Fresh layer clears tracks for this combination only.''')
patch('Conditions<select id="weatherMode">','Covering<select id="weatherMode">')
patch('Conditions<select id="freeWeather">','Covering<select id="freeWeather">')
patch('Surface<select id="freeRoad">','Base road<select id="freeRoad">')
patch('''<option>Mud · gravel</option><option>Deep snow</option><option>Ice</option></select></label>''','''<option>Mud</option><option>Deep snow</option><option>Ice</option></select></label>''',3)
# Preserve the ten existing plan indices. Six more single-condition runs.
i=s.index('<select id="benchPlan">')
j=s.index('</select>',i)
s=s[:i]+s[i:j].replace('<option>Mud</option><option>Deep snow</option><option>Ice</option>', '''<option>Mud · gravel</option><option>Deep snow · tarmac</option><option>Ice · tarmac</option><option>Mud · tarmac</option><option>Rain · gravel</option><option>Sleet · gravel</option><option>Snow · gravel</option><option>Deep snow · gravel</option><option>Ice · gravel</option>''')+s[j:]
patch('changeLayer(plan>=4?plan-3:0,plan===7||plan<4&&!!(plan%2));','''const bank=[0,1,0,1,2,4,6,9,10,12,8,3,5,7,11,13][plan]??0;
   changeLayer(bank>>1,!!(bank&1));''')
patch('const coating=(()=>{',use('sealed.js')+'\nconst coating=(()=>{')
patch('''  const pr=profiles[mode],pressure=sample(s,x,g),clear=lim(pressure);''','''  const pr=profiles[mode],pressure=sample(s,x,g),clear=lim(pressure);
  if(mode===4&&!g)return sealedContact(p,s,x,v,pressure);''')
patch(' function mark(c,g){',use('smear.js')+'\n function mark(c,g){')
patch('''   const rev=++revision;
   for(let j=Math.ceil(12*(b+Math.min(0,v)-.32));''','''   const rev=++revision;
   if(mode===4&&!g){smear(d,rev,a,b,u,v,ds,rad,drive*1.64,ratio);continue}
   for(let j=Math.ceil(12*(b+Math.min(0,v)-.32));''')
patch('mode===6?2:mode,p[5],p[6],p[7]', 'mode===6?2:mode,mode===4&&!g?0:p[5],p[6],p[7]')
patch('if(coating.mode&&coating.mode!==6&&!cam.inspect)', 'if(coating.mode&&coating.mode!==6&&(gravel||coating.mode!==4)&&!cam.inspect)')
patch('const source=wxMode?kick*','''const film=wxMode===4&&!gravel;
    const thickness=film?sealedLift(sx,coating.sample(ss,sx,false),sealedDepth(ss,sx)):0;
    const source=film?kick*(.065+.48*smooth(.00045,.018,thickness))*(1-.68*(w.sweep||0)):wxMode?kick*''')
patch('if(stone){if(!wxMode||wxMode===4)this.chip(p,vel,1);continue}', 'if(stone){if(!wxMode||wxMode===4&&(!film||thickness>.010))this.chip(p,vel,1);continue}')
patch('vel[1]*=wxMode===3?1.17:wxMode===4?.61:.81;', 'vel[1]*=film?.39:wxMode===3?1.17:wxMode===4?.61:.81;')
# Lite projects real film height near the car. Packing strips reveal markings.
patch('const deep=coating.mode===5,snowStill=coating.mode===3||deep;', 'const deep=coating.mode===5,snowStill=coating.mode===3||deep,pavedMud=coating.mode===4&&!gravel;')
patch('''       const pack=lim(coating.sample(s,fx,gravel)),wx=deep?3:coating.mode===6?2:coating.mode;''','''       const stroke=coating.sample(s,fx,gravel),pack=lim(stroke),wx=deep?3:coating.mode===6?2:coating.mode;
       if(pavedMud){
        const h=sealedLift(fx,stroke,sealedDepth(s,fx));
        const body=smooth(.00045,.007,h),puddle=smooth(.009,.016,h),lip=lim(-stroke*1.43);
        const veil=(.19+.76*body)*(1-smooth(5.36,5.95,side));
        const clay=rock*.18+18*macro+lip*23;
        red=lerp(red,92+clay-puddle*26,veil);
        green=lerp(green,63+clay*.76-puddle*18,veil);
        blue=lerp(blue,44+clay*.67-puddle*7,veil);
        shade*=.84+.14*lip+.13*puddle+.08*pack
       }else{''')
patch('shade*=wx===1?.73+.16*pack:1-.26*pack','shade*=wx===1?.73+.16*pack:1-.26*pack\n       }')
patch('const powder=snowStill?', 'const powder=pavedMud?sealedLift(x,coating.sample(k,x,false),sealedDepth(k,x)):snowStill?')
patch('''   if(refine&&k>= -4){
    const offset=''','''   if(refine&&pavedMud){
    for(let c=-35;c<=35;c++)vertex(c*.15)
   }else if(refine&&k>= -4){
    const offset=''')
patch('close=gravel&&Math.abs(k-car.s)<15;', 'close=(gravel||pavedMud)&&Math.abs(k-car.s)<15;')
