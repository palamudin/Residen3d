"""Geometry-only correction of the generated optional plates and Mud flares.
The imported Sport packet and runtime suspension/steering are not altered.
"""
from pathlib import Path
import sys
a,b=map(Path,sys.argv[1:3]);s=a.read_text()
def rep(old,new):
 global s
 assert s.count(old)==1,(old,s.count(old))
 s=s.replace(old,new)
# Move the optional front skid shield and its fastener edge inboard of
# the measured tyre sweep, then widen ahead of the wheel envelope.
rep('const shield=[[-426,-386],[426,-386],[442,-318],[442,244],[484,268],[521,303],[468,453],[-468,453],\n              [-521,303],[-484,268],[-442,244],[-442,-318]];',
    'const shield=[[-350,-386],[350,-386],[365,-318],[365,165],[400,244],[484,268],[521,303],[468,453],[-468,453],\n              [-521,303],[-484,268],[-400,244],[-365,165],[-365,-318]];')
rep('box(0,176,1930,1219,453,75,black,56);','box(0,176,2025,1130,260,75,black,56);')
rep('for(const z of [1363,1571,1785,2022,2114])bolt(s*398,155,z,10);','for(const z of [1363,1571,1785,2022,2114])bolt(s*(z<1800?330:398),155,z,10);')
# Reprofile the wide arch lip to clear the actual max-bump tire sweep,
# leaving outer radius & width largely unchanged and standard kit unaffected.
rep('const row=[p(912,388),p(w,394),p(w,414),p(w-12,wide?465:442),p(934,wide?477:449)];',
    'const row=[p(912,wide?430:388),p(w,wide?433:394),p(w,wide?447:414),p(w-12,wide?469:442),p(934,wide?477:449)];')
rep('pin(p(w-18,427),p(w+1,427),7,zinc,6);','pin(p(w-18,wide?453:427),p(w+1,wide?453:427),7,zinc,6);')
b.write_text(s)
