#!/usr/bin/env python3
"""Build either standalone top-gear edition from its matching Surface 03 HTML."""
import argparse
from pathlib import Path

def patch(src):
    def replace(old,new):
        nonlocal src
        if src.count(old)!=1:
            raise ValueError(f'Expected exactly one Surface 03 anchor: {old[:100]}')
        src=src.replace(old,new,1)
    replace("  function engineBrake(c,dt,old,input){", """  // Rally fifth is the pulling gear; sixth is matched to each motor's output.
  // Numbers are km/h at that motor's own redline on a nominal .338 m tyre.
  const rallyUpper04=[null,[178,216],[178,216],[184,232],[187,242],[190,250],[182,231]];
  const rallyGearsets04=Object.freeze(engines.map((motor,i)=>{
    const base=boxes[3],speeds=base.ceiling.slice(0,5);
    if(!rallyUpper04[i])return base;
    for(const v of rallyUpper04[i])speeds.push(v*7140/(3.6*motor.limit));
    return gearbox(base.name,speeds,base.reverse,base.shift,base.up,base.down)
  }));
  function engineBrake(c,dt,old,input){""")
    replace("    get driveBox(){return boxes[this._box]}","    get driveBox(){return this._box===3?rallyGearsets04[this._engine]:boxes[this._box]}")
    replace("  const box=Car.boxes[car.box];","  const box=car.driveBox;")
    # A deterministic physics change must not share old-build rooms.
    replace("const name='pikes08-'+code,channel=", "const name='pikes08-upper-gears:'+code,channel=")
    replace("const link=peakLink(room,{...options,up,down,receive}),key=link.key;","const link=peakLink('upper-gears:'+room,{...options,up,down,receive}),key=link.key;")
    replace("peakLink('crash-roulette-arcade35:'+room","peakLink('crash-roulette-arcade35-upper-gears:'+room")
    return src

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('base',type=Path);p.add_argument('output',type=Path)
    a=p.parse_args()
    if a.base.resolve()==a.output.resolve():p.error('refusing to overwrite the base HTML')
    a.output.write_text(patch(a.base.read_text(encoding='utf-8')),encoding='utf-8')
