"""Apply Quick Race shortcuts to a Pikes Peak or Crash Roulette Upper Gears standalone."""
import argparse
from pathlib import Path

def patch(src):
    def sub(old,new):
        nonlocal src
        if src.count(old)!=1: raise ValueError(f'Expected one anchor: {old[:110]}')
        src=src.replace(old,new,1)
    sub('<p>Drive &nbsp; / &nbsp; Q deploys your road change. E fits your car kit. R recovers the car.', '<p>Drive &nbsp; / &nbsp; <span id="rrKeys04">Q cycles surface conditions. E cycles engines. Ctrl switches gravel/tarmac. B deploys a road pickup. K fits a car kit.</span> R recovers the car.')
    sub(" const keys22=roadSet.map(([m,g])=>2*m+Number(g));", """ const keys22=roadSet.map(([m,g])=>2*m+Number(g));
 const currentKey04=()=>2*r.cover+Number(r.base);
 const raceRow04=k=>{
  const i=keys22.indexOf(k),mode=k>>1;
  return i>=0?i:mode===1||mode===2?2:mode===4?3:mode===6?5:mode>=3?4:k&1
 };""")
    sub("const k=coating.waveKey22(c.s,c.x,keys22[r.surface],c),changed=k!==c.localKey22;\n  c.localKey22=k;d.surface22=keys22.indexOf(k);",
        "const k=coating.waveKey22(c.s,c.x,currentKey04(),c),changed=k!==c.localKey22;\n  c.localKey22=k;d.surface22=raceRow04(k);")
    sub(" function switchTo(n,remote22=false){"," function switchTo(n,remote22=false,offlineRoad04=null){")
    sub("  const [m,b]=roadSet[n];\n  coating.pulse=", "  const [m,b]=offlineRoad04??roadSet[n],key04=m*2+Number(b);\n  coating.pulse=")
    sub("else if(n!==r.surface||!r.probe?.planned){","else if(key04!==currentKey04()||!r.probe?.planned){")
    sub("r.wave22={key:keys22[n],old:keys22[r.surface],p,start:r.time,prev,live35:!r.probe?.planned}",
        "r.wave22={key:key04,old:currentKey04(),p,start:r.time,prev,live35:!r.probe?.planned}")
    sub(" function action(k){\n  if(k==='Escape')", """ function quickKey04(k){
  if(net||r.view||r.probe?.planned||!['KeyQ','KeyE','ControlLeft','ControlRight'].includes(k))return false;
  if(k==='KeyE'){
   car.engine=(car.engine+1)%Car.engines.length;
   msg(car.motorSpec.name,true);
  }else{
   const mode=k==='KeyQ'?(r.cover+1)%layers.length:r.cover;
   const base=k==='KeyQ'?r.base:!r.base;
   // Quick setup is immediate. Only real road pickups start a spreading wave.
   r.author=0;switchTo(raceRow04(2*mode+Number(base)),false,[mode,base]);
   msg(coating.name(base),true);
  }
  redraw=true;return true
 }
 function action(k){
  if(k==='Escape')""")
    sub("  }else if(k==='KeyQ'||k==='KeyB'){\n   if(r.local.held>=0)r.local.use=true\n  }else if(k==='KeyE'){",
        "  }else if(quickKey04(k)){return\n  }else if(k==='KeyQ'||k==='KeyB'){\n   if(r.local.held>=0)r.local.use=true\n  }else if(k==='KeyE'||k==='KeyK'){")
    sub("  if(!r.active||e.altKey||e.metaKey)return false;\n  if(menuPause", """  if(!r.active||e.altKey||e.metaKey)return false;
  if(e.ctrlKey&&!['ControlLeft','ControlRight'].includes(e.code))return true;
  if(e.isComposing||e.target?.isContentEditable||e.target?.matches?.('input,textarea,select'))return true;
  if(menuPause""")
    sub("   if(pressed(14)||pressed(3))action('KeyQ');if(pressed(12))action('KeyE');if(pressed(1))r.recover();",
        "   if(pressed(14)||pressed(3))action('KeyB');if(pressed(12))action('KeyK');if(pressed(1))r.recover();")
    sub(" $('rrPower').onclick=()=>action('KeyQ');\n $('rrKit34').onclick=()=>action('KeyE');",
        " $('rrPower').onclick=()=>action('KeyB');\n $('rrKit34').onclick=()=>action('KeyK');")
    sub("  label('rrRoad',roads[here22]);", """  const key04=d.c.localKey22??currentKey04();
  label('rrRoad',net?roads[here22]:((key04>>1)===0?roads[key04&1]:layers[key04>>1]+((key04&1)?' / Gravel':'')));""")
    sub("  label('rrMatch',packs[d.kit]+'   /   '+fitNames[fit]+' grip');",
        "  label('rrMatch',(!net&&d.c.engine!==spec[d.kit][2]?d.c.motorSpec.name:packs[d.kit])+'   /   '+fitNames[fit]+' grip');")
    sub("  label('rrPauseTitle',net?'Room still running':'Race paused');",
        """  label('rrPauseTitle',net?'Room still running':'Race paused');
  label('rrKeys04',net?'Q / B deploys a road pickup. E / K fits a car kit.':
   'Q cycles surface conditions. E cycles engines. Ctrl switches gravel/tarmac. B deploys a road pickup. K fits a car kit.');""")
    sub("  net=name?rrLink(r,name,watch,tiles):null;","""  net=name?rrLink(r,name,watch,tiles):null;
  $('rrPower').setAttribute('aria-keyshortcuts',net?'Q B':'B');
  $('rrKit34').setAttribute('aria-keyshortcuts',net?'E K':'K');""")
    sub("KeyE:()=>{if(!auto)shift=1},KeyQ:()=>{if(!auto)shift=-1}",
        "KeyE:()=>{if(!auto)shift=1;else if(freeDrive&&!race.active)nextTone()},KeyQ:()=>{if(!auto)shift=-1;else if(freeDrive&&!race.active)cycleWeather()}")
    sub("In Sequential, Q shifts down and E shifts up.", "In Automatic Quick Drive, Q cycles surface and E cycles engine. In Sequential, Q shifts down and E shifts up.")
    return src

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('base',type=Path);ap.add_argument('out',type=Path)
    args=ap.parse_args()
    if args.base.resolve()==args.out.resolve(): ap.error('output must not overwrite the input')
    args.out.write_text(patch(args.base.read_text(encoding='utf-8')),encoding='utf-8')
