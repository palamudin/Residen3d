from pathlib import Path
import sys,json,re
sys.path.insert(0,'.')
from mp import tiles,render
P=Path
s=P('release/Pikes-Peak-Surface-06.html').read_text()
def use(file):return P('mp/'+file).read_text()
s=tiles.apply(s)
s=render.apply(s)
s=render.applyWake(s)
if P('mp/promo.py').exists():
 from mp import promo
 s=promo.apply(s)
def patch(t,r,count=1):
 global s
 assert s.count(t)==count,(t,s.count(t))
 s=s.replace(t,r)
j=s.rindex('const ROUTE_NOTE =')
s=s[:j]+'// PEAK WORLD BEGIN\n'+s[j:]
patch('  globalThis.Car=Car;',use('contacts.js')+'\n  Car.pair=peakContacts;Car.Body=Body;Car.shell=contactShell;globalThis.Car=Car;')
patch('// Free Drive overview.',use('wire.js')+'\n'+use('authority.js').replace('peakContacts(moving','Car.pair(moving')+'\n// PEAK WORLD END\n// Free Drive overview.')
patch('Pikes Peak · Surface 06','Pikes Peak · Residen3d',s.count('Pikes Peak · Surface 06'))
if P('mp/inject.py').exists():exec(use('inject.py'))
exec(use('studio.py'))
exec(use('tyres.py'))
if P('mp/tread.py').exists():exec(use('tread.py'))
exec(use('loader.py'))
exec(use('network.py'))
exec(use('manual.py'))
exec(use('camera.py'))
exec(use('drive.py'))
exec(use('air.py'))
exec(use('folds.py'))
exec(use('hubs.py'))
exec(use('parts.py'))
exec(use('intrusion.py'))
exec(use('rims.py'))
exec(use('contact.py'))
exec(use('contactart.py'))
exec(use('contactmap.py'))
exec(use('patchtrail.py'))
exec(use('layers.py'))
exec(use('mudshade.py'))
s=verge.apply(s)
exec(use("rocks.py"))
from mp import cover
s=cover.apply(s)
from mp import undulations,pavement,traces
s=undulations.apply(s)
s=pavement.apply(s)
s=traces.apply(s)
from mp import gearbox
s=gearbox.apply(s)
from mp import powertrain
s=powertrain.apply(s)
from mp import box_sync
s=box_sync.apply(s)
from mp import motor,engine_ui
s=engine_ui.apply(motor.apply(s))
from mp import cove,roulette
s=roulette.apply(cove.apply(s))
from mp import impacts,terminals
s=terminals.apply(impacts.apply(s))
from mp import matchups,aero,livery
s=livery.apply(aero.apply(matchups.apply(s)))
from mp import roadfx,kitfx,fronts
s=fronts.apply(kitfx.apply(roadfx.apply(s)))
assert len(s.encode())+4<10_000_000
out=P('mp/Pikes-Peak-Residen3d.html')
out.write_text(s)
P('mp/debug.js').write_text(s.split('<script>')[1].split('</script>')[0])
print(len(s.encode()),len(s[s.index('// PEAK WORLD BEGIN'):s.index('// PEAK WORLD END')]))
# Direct edition has a fixed default. No server, redirect or URL suffix is required.
assert s.count("const rrLanding='home';")==1
P('mp/Pikes-Peak-Residen3d-R15.html').write_text(s.replace("const rrLanding='home';","const rrLanding='roulette';"))
