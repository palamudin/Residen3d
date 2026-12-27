import pathlib,sys
src,dst=map(pathlib.Path,sys.argv[1:])
s=src.read_text()
def sub(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a))
 s=s.replace(a,b,1)
old='<option value="0">Original</option><option value="150">Quick</option><option value="200" selected>Balanced</option><option value="280">Smooth</option>'
sub(f'<label>Keyboard turn-in<select id="keyRamp40">{old}</select></label>', '''<label for="keyRamp40">Keyboard turn-in <output id="keyRateValue" for="keyRamp40">90%</output><input type="range" id="keyRamp40" min="50" max="150" step="1" value="90"></label>''')
sub(f'<label>Keyboard turn-in<select id="rrTurn43">{old}</select></label>', '''<label for="rrTurn43">Keyboard turn-in <output id="rrRateValue" for="rrTurn43">90%</output><input type="range" id="rrTurn43" min="50" max="150" step="1" value="90"></label>''')
sub('   <label for="keyRamp40">','   <label for="keyRamp40" title="Arcade keyboard only. 100% is the old Balanced turn-in rate. Steering lock and gamepad are unchanged.">')
sub(" for(const [el,k] of [[startCam41,'rr-start-view'],[keys41,'peak-key-turn']]){\n  try{const t=localStorage.getItem(k);if([...el.options].some(o=>o.value===t))el.value=t}catch{}\n  el.onchange=()=>{\n   if(el===keys41){$('keyRamp40').value=el.value;car.keyRamp40=+el.value}\n   try{localStorage.setItem(k,el.value)}catch{}\n  }\n }",""" try{const t=localStorage.getItem('rr-start-view');if([...startCam41.options].some(o=>o.value===t))startCam41.value=t}catch{}
 startCam41.onchange=()=>{try{localStorage.setItem('rr-start-view',startCam41.value)}catch{}};
 keys41.oninput=()=>{
  const rate=$('keyRamp40');rate.value=keys41.value;rate.dispatchEvent(new Event('input'));
 };""")
sub("if(!view){car.keyRamp40=+keys41.value;lensMode(Math.max(0,lens),true)}","if(!view)lensMode(Math.max(0,lens),true)")
sub("  keys41.value=$('keyRamp40').value;\n","")
sub(""" try{const t=localStorage.getItem('peak-key-turn');if(['0','150','200','280'].includes(t))turn40.value=t}catch{}
 car.keyRamp40=+turn40.value;
 turn40.onchange=()=>{
   car.keyRamp40=+turn40.value;
   try{localStorage.setItem('peak-key-turn',turn40.value)}catch{}
 };""",""" function setKeyboardRate(save=false){
   const value=Math.max(50,Math.min(150,Math.round(+turn40.value)||90));
   turn40.value=$('rrTurn43').value=value;
   $('keyRateValue').value=$('rrRateValue').value=value+'%';
   car.keyRamp40=20000/value;
   if(save)try{localStorage.setItem('peak-key-rate',String(value))}catch{}
 }
 try{
   const stored=localStorage.getItem('peak-key-rate');
   const old=localStorage.getItem('peak-key-turn');
   if(stored!==null&&/^\\d+$/.test(stored)&&+stored>=50&&+stored<=150)turn40.value=stored;
   else if(['150','200','280'].includes(old))turn40.value=Math.round(18000/+old);
 }catch{}
 setKeyboardRate();
 turn40.oninput=()=>setKeyboardRate(true);""")
sub("p.c.keyRamp40=t===0||t===150||t===280?t:200","p.c.keyRamp40=t===0||Number.isFinite(t)&&t>=20000/150&&t<=400?t:200")
sub("p.keyRamp40=u===0||u===150||u===280?u:200","p.keyRamp40=u===0||Number.isFinite(u)&&u>=20000/150&&u<=400?u:200")
dst.write_text(s)
