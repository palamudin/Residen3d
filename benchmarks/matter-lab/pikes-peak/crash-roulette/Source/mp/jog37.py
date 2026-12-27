"""R37. Driver eye position is a local transform, independent of the lens."""
def apply(s):
    def change(a,b):
        nonlocal s
        assert s.count(a)==1,a
        s=s.replace(a,b)
    change('let head37;', 'const jog37=[0,0,0];\nlet head37;')
    change('case 7:return Math.tan(33*Math.PI/180);','case 7:return Math.tan(27*Math.PI/180);')
    i=s.index('  const height=1.173,seat=-.135,tilt=.108;')
    change(s[i:s.index('  const b=head37&&',i)], '''  const height=1.196+.01*jog37[2],seat=.055+.01*jog37[0],tilt=.135;
''')
    change('Vmul(x,-.38+dx37)','Vmul(x,-.30+.01*jog37[1]+dx37)')
    change('seat+advance+dz37','seat+dz37')
    change('c.heave+.30*c.roll+.09*c.pitch','c.heave+(.30-.01*jog37[1])*c.roll+(.055+.01*jog37[0])*c.pitch')
    # The lite cockpit is drawn on a fixed 2304 x 900 overlay.
    change('''  const scale=Math.max(H/900,W/2304);
  g.save();g.translate(W*.5,H);g.scale(scale,scale);g.translate(-800,-900);''','''  const dx37=63+6*jog37[1],dy37=41+5*jog37[2];
  const scale=Math.max(H/(900-Math.abs(dy37)),W/(2304-2*Math.abs(dx37)),(H/900)*(1.14+.006*jog37[0]));
  g.save();g.translate(W*.5,H);g.scale(scale,scale);g.translate(-800-dx37,-900+dy37);''')
    change('T toggles the fixed overhead view. C cycles views. Scroll to zoom, drag to rotate and double-click to reset.', 'Z selects the cockpit. J adjusts the seat. C cycles views. T toggles overhead. Scroll to zoom, drag to rotate and double-click to reset.')
    change('C cycles views. M toggles sound.', 'C cycles views. Z selects the cockpit. J adjusts the seat and lens. M toggles sound.')
    change('#rrPause .rrSheet{','''#jog37{position:absolute;bottom:3%;left:50%;transform:translateX(-50%);pointer-events:auto;font:15px Bar,sans-serif;text-align:center;letter-spacing:.04em}
#jog37 button{font:inherit;text-transform:uppercase;min-height:0;height:30px;padding:0 8px;border:0;border-radius:2px}
#tab37{margin:auto;background:#061321c9;border-bottom:2px solid var(--fire)!important}
#jog37 kbd{background:#dce8ef;color:#101723;padding:0 5px;border-radius:2px;font:bold 13px/18px Bar,sans-serif}
#trim37{width:min(350px,96vw);background:#081522f5;padding:10px 12px 8px;border-left:3px solid var(--fire);box-shadow:0 5px 22px #0006}
#trim37 header{display:flex;align-items:center;gap:6px;margin-bottom:5px}
#trim37 strong{margin-right:auto;font:22px/1 Race,sans-serif}
#trim37 button{background:#213141;color:#e4eef5}
#jog37 button:hover{background:#395367}
#trim37 div{display:grid;grid-template-columns:58px 1fr 64px 51px;gap:6px;align-items:center;border-top:1px solid #ffffff1a;padding:3px 0}
#trim37 div button{font-size:13px;background:transparent;padding:0}
#trim37 output{font:17px/1 Bar,sans-serif;color:#ffad7d;text-align:right;letter-spacing:0;text-transform:none;font-variant-numeric:tabular-nums}
#trim37 input{width:100%;margin:0;height:24px;appearance:none;background:repeating-linear-gradient(90deg,#899dad 0 1px,transparent 1px 6px) center / 100% 11px no-repeat;cursor:ew-resize;touch-action:none}
#trim37 input::-webkit-slider-thumb{appearance:none;height:21px;width:9px;background:var(--fire);border:1px solid #ffb794;border-radius:1px}
#trim37 input::-moz-range-thumb{height:21px;width:9px;background:var(--fire);border:1px solid #ffb794;border-radius:1px}
#trim37 small{font:12px/1.5 Bar,sans-serif;color:#b5c8d8;text-transform:none;letter-spacing:.02em}
@media(min-width:980px){#jog37:has(#tab37[hidden]){left:min(66%,calc(80% - 175px))}}
@media(max-height:530px){#trim37 div{padding:0}#trim37 div button{height:23px}#trim37{padding:5px 8px}#trim37 small{display:none}}
#rrPause .rrSheet{''')
    change('<section id="rrLive" hidden>', '''<section id="rrLive" hidden>
 <aside id="jog37" hidden aria-label="Cockpit">
  <button id="tab37" aria-keyshortcuts="J"><kbd>J</kbd> Adjust seat</button>
  <section id="trim37" hidden aria-label="Driver view">
   <header><strong>Driver view</strong><button id="reset37">Reset</button><button id="close37">Done <kbd>J</kbd></button></header>
   <small>Scroll or drag a dial · Tap a label to move one step</small>
  </section>
 </aside>''')
    change('   if(n<5||n===7)returnView=n;', '   if(n!==7&&!trim37.hidden)show37(false);\n   if(n<5||n===7)returnView=n;')
    change(' function setFov(value,persist=true){',''' const trim37=$('trim37'),tab37=$('tab37'),box37=$('jog37');
 const saved37='peak-seat-37',dials37=[];
 try{
   const a=JSON.parse(localStorage.getItem(saved37));
   if(Array.isArray(a))jog37.forEach((_,i)=>jog37[i]=Number.isInteger(a[i])?a[i]:0)
 }catch{}
 function show37(v){
   tab37.hidden=v;trim37.hidden=!v;
   if(v){if(cam.mode!==7||sky33.on)lensMode(7);dials37[3]()}
 }
 function display37(r){
   const hide=r.view||sky33.on||cam.mode!==7||r.local?.done;
   if(hide&&!trim37.hidden)show37(false);
   if(box37.hidden!==hide)box37.hidden=hide
 }
 [['Back','Forward',-19,11,'Fore and aft'],['Left','Right',-13,12,'Lateral position'],
  ['Down','Up',-8,8,'Eye height'],['Narrow','Wide',30,90,'Field of view']].forEach(([l,h,min,max,name],i)=>{
   const div=document.createElement('div'),seat=i<3;
   div.innerHTML='<button>'+l+'</button><input aria-label="'+name+'" type="range" min="'+min+'" max="'+max+'"><button>'+h+'</button><output></output>';
   trim37.insertBefore(div,trim37.lastElementChild);
   const [a,d,b,o]=div.children;
   if(seat)jog37[i]=lim(jog37[i],min,max);
   function sync(){
     const val=seat?jog37[i]:(lenses[7]||54);
     d.value=val;o.textContent=seat?(val>0?'+':'')+val+' cm':val+'°';
     d.setAttribute('aria-valuetext',o.textContent)
   }
   function set(v){
     v=lim(v,min,max);
     if(seat){
       jog37[i]=v;redraw=true;sync();
       try{localStorage.setItem(saved37,JSON.stringify(jog37))}catch{}
     }else setFov(v)
   }
   d.oninput=()=>set(+d.value);
   a.onclick=()=>set(+d.value-1);b.onclick=()=>set(+d.value+1);
   d.onpointerdown=()=>d.dataset.pointer='1';
   d.onblur=()=>delete d.dataset.pointer;
   d.onpointerup=d.onpointercancel=()=>d.blur();
   div.onwheel=e=>{e.preventDefault();e.stopPropagation();if(e.deltaY)set(+d.value-Math.sign(e.deltaY))};
   dials37.push(sync);sync()
 });
 box37.onkeydown=e=>{
   if(e.target.type==='range'&&!e.target.dataset.pointer&&/^(Arrow|Home|End|Page)/.test(e.code)||e.code==='Space'||e.code==='Enter')e.stopPropagation()
 };
 box37.addEventListener('click',e=>{if(e.detail)e.target.closest('button')?.blur()});
 tab37.onclick=()=>show37(true);$('close37').onclick=()=>show37(false);
 $('reset37').onclick=()=>{
   jog37.fill(0);try{localStorage.removeItem(saved37)}catch{}
   setFov(0);dials37.forEach(f=>f())
 };
 function setFov(value,persist=true){''')
    change("   if(persist)try{localStorage.setItem('peak-fov-07'", """   if(cam.mode===7&&!trim37.hidden)dials37[3]();
   if(persist)try{localStorage.setItem('peak-fov-07'""")
    change("  grid33.hidden=t>=0||!high33();","  display37(r);\n  grid33.hidden=t>=0||!high33();")
    change("  document.body.classList.remove('rrWatch','rrPlaying','rrClean');","  show37(false);box37.hidden=true;\n  document.body.classList.remove('rrWatch','rrPlaying','rrClean');")
    change("  if(!e.ctrlKey&&e.code==='KeyN'){","""  if(!menuPause&&!r.view&&!r.local?.done&&!e.ctrlKey&&(e.code==='KeyJ'||e.code==='Escape'&&!trim37.hidden)){
   e.preventDefault();if(!e.repeat){clean=false;document.body.classList.remove('rrClean');show37(trim37.hidden);display37(r)}return true
  }
  if(!e.ctrlKey&&e.code==='KeyN'){""")
    return s
