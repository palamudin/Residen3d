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
from mp import bedphysics,bedrender,rig,pack16
s=pack16.apply(rig.apply(bedrender.apply(bedphysics.apply(s))))
from mp import field,wakebench
s=field.apply(wakebench.apply(s))
from mp import airgame,airbench
s=airgame.apply(airbench.apply(s))
from mp import weather,roadbank
s=weather.apply(roadbank.apply(s))
from mp import skylight
s=skylight.apply(s)
from mp import roadstore,roadbench
s=roadstore.apply(roadbench.apply(s))
from mp import strips21,grass21,bench21,resident21
s=resident21.apply(bench21.apply(grass21.apply(strips21.apply(s))))
from mp import blade21
s=blade21.apply(s)
from mp import order22,road22,bench22
s=bench22.apply(road22.apply(order22.apply(s)))
from mp import waves22,stamps22,drivers22,link22,localbed22
s=link22.apply(drivers22.apply(stamps22.apply(waves22.apply(s))))
s=localbed22.apply(s)
from mp import underlay23,ownership23,bench23
s=bench23.apply(ownership23.apply(underlay23.apply(s)))
from mp import port24,optimize24,settled24,shading24,lab24,bench24
s=bench24.apply(lab24.apply(shading24.apply(settled24.apply(optimize24.apply(port24.apply(s))))))
from mp import water25,blades25,soil25,bench25
s=bench25.apply(soil25.apply(blades25.apply(water25.apply(s))))
from mp import grass26,road26,guard26,bench26
s=bench26.apply(guard26.apply(road26.apply(grass26.apply(s))))
from mp import grass27,shade27,space27,bench27
s=bench27.apply(space27.apply(shade27.apply(grass27.apply(s))))
from mp import bench28,group28
s=group28.apply(bench28.apply(s))
patch(' / &nbsp; R22<',' / &nbsp; R28<',2)
from mp import upgrade32
s=upgrade32.apply(s)
assert len(s.encode())+4<10_000_000
out=P('mp/Pikes-Peak-Residen3d.html')
out.write_text(s)
P('mp/debug.js').write_text(s.split('<script>')[1].split('</script>')[0])
print(len(s.encode()),len(s[s.index('// PEAK WORLD BEGIN'):s.index('// PEAK WORLD END')]))
# Direct edition has a fixed default. No server, redirect or URL suffix is required.
assert s.count("const rrLanding='home';")==1
P('mp/Pikes-Peak-Residen3d-R32.html').write_text(s.replace("const rrLanding='home';","const rrLanding='roulette';"))

# The standalone arcade edition starts from the R32 direct edition.
from mp import camera33, grip33, smoke33, arcade33, plume33, lite33
arcade=s.replace("const rrLanding='home';","const rrLanding='roulette';")
for mod in (camera33,grip33,smoke33,arcade33,plume33,lite33):
    arcade=mod.apply(arcade)
assert len(arcade.encode())<10_000_000
P('mp/Pikes-Peak-Residen3d-R33.html').write_bytes(arcade.encode())
P('mp/debug33.js').write_text(arcade.split('<script>')[1].split('</script>')[0])

# Standalone arcade channel. Preserve R33 for comparisons.
from mp import sound34, arcade34, drive34, link34, rules34
player=arcade
for mod in (sound34,arcade34,drive34,link34,rules34):
    player=mod.apply(player)

from mp import sound35, instant35, pull35
for mod in (sound35,instant35,pull35):
    player=mod.apply(player)
assert player.count('/ &nbsp; R34<')==2 and player.count("book={build:'R34'")==1
player=player.replace('/ &nbsp; R34<','/ &nbsp; R35<').replace("book={build:'R34'","book={build:'R35'")
player=player.replace('More throttle gives you more grip.', 'Steer into the corner and add throttle to pull out of a slide.')
from mp import loader36patch
player=loader36patch.apply(player)
from mp import mud37, ride37, seat37, jog37
for mod in (mud37,ride37,seat37,jog37):
    player=mod.apply(player)
assert player.count('/ &nbsp; R36<')==1 and player.count("book={build:'R36'")==1
player=player.replace('/ &nbsp; R36<','/ &nbsp; R37<').replace("book={build:'R36'","book={build:'R37'")
assert len(player.encode())<10_000_000
P('mp/Crash-Roulette.html').write_bytes(player.encode())
P('mp/debug37.js').write_text(player.split('<script>')[1].split('</script>')[0])
