"""Stable player-facing Arcade URL, mix control and performance capture."""
def apply(s):
    def edit(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,(a[:92],s.count(a))
        s=s.replace(a,b)
    edit('/ &nbsp; R33<','/ &nbsp; R34<',2)
    edit("book={build:'R33'","book={build:'R34'")
    edit('>Graphics</button>','>Graphics &amp; sound</button>',s.count('>Graphics</button>'))
    edit('aria-label="Graphics">\n<div class="rrSheet">','aria-label="Graphics and sound">\n<div class="rrSheet">')
    edit('Crash Roulette &nbsp; / &nbsp; Graphics</span>', 'Crash Roulette &nbsp; / &nbsp; Graphics &amp; sound</span>')
    edit('<div id="graphics"><h2 class="kicker">','''<div id="graphics">
<label>Rival engines<select id="mix34" aria-describedby="mixNote34">
<option value="0">Off</option><option value="1">Background</option><option value="2" selected>Balanced</option><option value="3">Loud</option></select></label>
<p id="mixNote34">N switches rival engines on or off during a race. M mutes all sound.</p>
<h2 class="kicker">''')
    edit('#gfx33 label{','#mixNote34{grid-column:span 3;align-self:center}\n@media(max-width:1040px){#mixNote34{grid-column:1/-1}}\n#gfx33 label{')
    edit('M toggles sound.</p>', 'M toggles sound. N toggles rival engines.</p>')
    edit(' let voiceTime=0,lastCut34=null,voiceTick34=null;', ''' let voiceTime=0,lastCut34=null,voiceTick34=null;
 const control34=$('mix34');
 let lastMix34=2;
 function setMix34(k,save){
  motor.mix34=Number.isInteger(k)&&k>=0&&k<=3?k:2;
  if(motor.mix34)lastMix34=motor.mix34;
  control34.value=String(motor.mix34);
  if(save)try{localStorage.setItem('roulette-audio-rivals',control34.value)}catch{}
  lastCut34=null;
  if(!motor.mix34)motor.gridMix(null,0)
 }
 let initial34=2;
 try{initial34=+(localStorage.getItem('roulette-audio-rivals')??2)}catch{}
 setMix34(params.has('rivals')?+params.get('rivals'):initial34,false);
 control34.onchange=()=>setMix34(+control34.value,true);''')
    edit("  if(menuPause&&e.code!=='Escape')return true;", """  if(menuPause&&e.code!=='Escape')return true;
  if(!e.ctrlKey&&e.code==='KeyN'){
   e.preventDefault();
   if(!e.repeat){
    setMix34(motor.mix34?0:lastMix34,true);
    if(!muted)wake();
    msg(motor.mix34?'Rival engines on':'Rival engines off')
   }
   return true
  }""")
    edit('  if(!motor.ctx||paused||muted)return hero;', '''  if(!motor.ctx||paused||muted){
   if(motor.rrVoices?.size)motor.gridMix(null,0);
   lastCut34=voiceTick34=null;voiceTime=0;
   return hero
  }''')
    edit(' const counters=[...fields29,',""" const audioKeys34=['rivalVoices34','rivalMix34','audioRunning34','featuredID34'];
 const counters=[...audioKeys34,...fields29,""")
    edit('  row.air=air;row.draws=s.calls;',"""  row.air=air;row.draws=s.calls;
  row.rivalMix34=motor.mix34;
  row.audioRunning34=+(motor.ctx?.state==='running'&&!muted&&!paused);
  row.rivalVoices34=row.audioRunning34?motor.rrVoices?.size||0:0;
  row.featuredID34=row.audioRunning34?(rr.probe?.focus29?.c||rr.focus).netId:0;
  if(lens.drone&&high33()&&a.live)row.camera='Overhead drone';""")
    edit("   o.setting_mode28=r.settings.mode28;", """   o.setting_mode28=r.settings.mode28;
   for(const k of audioKeys34.slice(0,3))o[k+'_mean']=r.metrics[k].mean;
   o.rivalVoices34_max=r.metrics.rivalVoices34.max;""")
    edit("   notes:['R32 pacing", """   notes:['R34 rivalVoices34 counts active rival engines when audio runs. rivalMix34 is 0 off, 1 background, 2 balanced, 3 loud. cpu_audio_ms covers control updates only.','R32 pacing""")
    return s
