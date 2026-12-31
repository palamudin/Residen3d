"""Retarget HT24-generated fittings to the fitted Sport02 body.
Keep the Sport02 packet, material classes, wheel stations, and driving dynamics.
All dimensions in the mount table were measured in the prior release coordinate frame.
"""
import pathlib,json,sys,re
root=pathlib.Path(__file__).resolve().parent
mount=json.loads((root/'mounts.json').read_text())
src,dest=map(pathlib.Path,sys.argv[1:3]);s=src.read_text()
def replace(a,b,n=1):
 global s
 assert s.count(a)==n,(a[:100],s.count(a),n)
 s=s.replace(a,b)
def section(a,b,new):
 global s
 i=s.index(a);j=s.index(b,i)
 s=s[:i]+new+s[j:]
# Preserve the existing 13-point-per-side contact topology and wheel probes.
section('    for(const [x,y,z] of [[.53,.23,2.29]','      shell.push([x*s,y-cm,z]);',
 '    // Measured Sport panel/roof contact stations; 3 mm conservative margin.\n    for(const [x,y,z] of '+json.dumps(mount['shell'],separators=(',',':'))+'){\n')
replace('const outline=[0,1,3,5,6,19,18,16,14,13];','const outline=[0,1,3,5,7,6,19,20,18,16,14,13];')
# Existing hinge and island deformation interpolation retained; fix bumper peel pivot
# to actual carrier beam centers, plus wing peel pivot at fitted fender seam.
replace('const sportHinges=[[0,.63,1.75],[0,.67,-1.77]', 'const sportHinges=[[0,.503,1.984],[0,.542,-2.079]')
replace('[-.80,.88,.91],[.80,.88,.91]];','[-.854,.88,.832],[.854,.88,.832]];')
# Retain authored surfaces and their materials. Do not generate duplicate HT24
# body floor, full exhaust or wheelhouse liner over the Sport's own assemblies.
section(' // Recessed tunnel, stamped longitudinal channels and sill reinforcements.', ' // Separate front sump plate and kicked-up nose.',
 ' // Sport owns the fixed floor, tunnel, wheelhouse, complete exhaust and tail pipes.\n // Only the articulated running gear and selectable skid/coachwork are generated.\n')
# New body includes its own rear rolled exhaust tips. Do not stack old four tips
# over these (different aperture and height) or leave them floating beyond the bumper.
section('choose(55);\nfor(const s of both)for(const u of [-1,1]){','for(const f of both){',
 ' // The authored Sport exhaust exits are used by every kit.\n')
# The wing blade/stanchions move as a unit relative to rear body; their feet
# are measured on the deck at a common Z within the actual panel boundary.
replace('const gt=k===1,r=k===2,winter=k===16;\nblade(w,y,z,', 'const gt=k===1,r=k===2,winter=k===16;\nlet zz=z+63;\nblade(w,y,zz,')
replace('if(r)blade(572,1126,-2146,147,20,carbon);','if(r)blade(572,1126,-2083,147,20,carbon);')
replace('const f=gt?427:r?524:winter?595:479;\nslab(s*f,1069,-2112,r?130:99,45,177,r?amber:carbon);\ncheek(s*(f+25),1070,-2120,[[83,-20],[102,14],[7,y-1070],[-123,y-1062],[-55,9],[-51,-12]],r?54:31,r?amber:carbon);',
 '''const f=gt?427:r?524:winter?480:479;
const my=(gt?1053:r?1045:winter?1048:1048)+16;
slab(s*f,my,-2000,r?112:86,45,105,r?amber:carbon);
cheek(s*(f+25),my,-2000,[[52,-20],[52,14],[zz+23+2000,y-my], [zz-72+2000,y-my+8],[-46,9],[-46,-12]],r?54:31,r?amber:carbon);''')
replace('cheek(s*(w+6),y,z,gt?', 'cheek(s*(w+6),y,zz,gt?')
replace('y-24,z+t*23','y-24,zz+t*23',2)
replace('cheek(s*441,1218,-2180,','cheek(s*441,1218,-2117,')
replace('1340,z+t*78','1340,zz+t*78',2)
replace('cheek(s*779,1070,-2090,','cheek(s*630,1058,-1990,')
replace('1238,z+t*39','1238,zz+t*39',2)
# The integrated lip now follows the much narrower Sport deck; preserve
# spoiler span above body, shrink its attachment chord to fit this deck.
replace('x=t*659,h=1094-48*q,z=-2252+168*q,r=1-.35*q*q;', 'x=t*548,h=1072-32*q,z=-2189+142*q,r=1-.35*q*q;')
# Lower the roof scoop foot to the modeled roof skin.
replace('press([0,1519,54]', 'press([0,1501,54]')
replace('slab(0,1518,54','slab(0,1500,54')
replace('slab(t*63,1517,68','slab(t*63,1499,68')
# Rear diffuser moves with rear valance not old rear tail coordinates.
replace('cheek(x,219,-2248+dz,','cheek(x,194,-2128+dz,')
replace('slab(0,229,-2371,836','slab(0,204,-2251,836')
replace('tube([[s*355,232,-2371],[s*574,222,-2307],[s*713,214,-2220],[s*810,211,-2038]]','tube([[s*355,207,-2251],[s*574,197,-2187],[s*713,189,-2100],[s*810,186,-1918]]')
replace('slab(0,171,-2374','slab(0,171,-2254')
replace('170+y*26,-2397],[x*25,170+y*26,-2404]','170+y*26,-2277],[x*25,170+y*26,-2284]')
# Front/rear offroad bar and bracket placements use independent measured
# cross-sections, including the shoulder where the old bar was 186 mm ahead.
bars=mount['bars']
code='''const z=f>0?2312:2401,h=f>0?360:427;
const legacy=[[0,12],[439,-11],[704,-103],[844,-290],[886,-425]];
const fitted=f>0?%s:%s;
const signedX=(x,p)=>[Math.sign(x)*p[0],p[1],p[2]];
function offset(x){
 const u=abs(x);let j=0;while(j<legacy.length-2&&u>legacy[j+1][0])j++;
 const a=legacy[j],b=legacy[j+1],t=clamp01((u-a[0])/(b[0]-a[0]));
 return (fitted[j][2]-f*(z+a[1]))*(1-t)+(fitted[j+1][2]-f*(z+b[1]))*t;
}
const T=(x,b,d)=>[x,h+b,f*(z+d)+offset(x)];
const end=[829,h+45,f>0?1795:-1785];
const positive=[...fitted.slice(0,5),end];
tube([...positive.slice(1).reverse().map(p=>signedX(-1,p)),...positive],26,edge,12);
'''%(json.dumps(bars['1']),json.dumps(bars['-1']))
# positive list sorted across centre, then wrap inward to body. No run-time mesh query.
section('const z=f>0?2312:2401,h=f>0?360:427;','tube([T(-798,4,-312)',code)
# The skirt edge is 43 mm farther inward at y=230. Attach to lower jack rail.
replace('tube([[s*798,230,-885],[s*954,202,-782],[s*964,202,814],[s*798,230,882]]','tube([[s*810,205,-885],[s*951,184,-782],[s*951,184,814],[s*810,205,882]]')
replace('pin([s*746,217,z],[s*954,202,z]','pin([s*805,185,z],[s*951,184,z]')
# Arch kit roots fit the actual ~388 mm lip radius, with supporting cross
# section beyond the tyre, not floating 30–100 mm over the original cover.
replace('const row=[p(851,418),p(w,411),p(w,433),p(w-22,wide?490:472),p(848,wide?521:487)];','const row=[p(912,388),p(w,394),p(w,414),p(w-12,wide?465:442),p(934,wide?477:449)];')
replace('pin(p(w-18,447),p(w+1,447)','pin(p(w-18,427),p(w+1,427)')
# Canards moved from HT24 shoulder to the contour of the new front.
replace('press([s*704,h,2109]','press([s*704,h,2009]')
replace('pin([s*712,173,2214],[s*649,394,2156]','pin([s*712,173,2114],[s*649,394,2056]')
replace('pin([s*719,179,2214],[s*699,223,2201]','pin([s*719,179,2114],[s*699,223,2101]')
# Lamp shell mounts begin behind the measured fascia. The lens face
# projects ahead of the shell, not through the modeled headlights.
replace('pin([s*369,393,2223],[s*369,544,2320]','pin([s*369,393,2190],[s*369,544,2305]')
replace('const x=s*(105+t*186),z=2385-t*31,y=538;\npin([x,y,2188],[x,y,z-13]', 'const x=s*(105+t*186),surface=t?2239:2259,z=surface+108,y=538;\npin([x,y,surface-28],[x,y,z-13]')
replace('tube([[-389,430,2318],[0,430,2353],[389,430,2318]]','tube([[-389,430,2266],[0,430,2310],[389,430,2266]]')
replace('lampBar(12,58,474,2321,hook)','lampBar(12,58,474,2285,hook)')
replace('lampBar(10,41,364,2297,ice)','lampBar(10,41,364,2250,ice)')
replace('slab(s*448,315,2241,159','slab(s*448,315,2155,159')
replace('slab(s*448+j*24,315,2274','slab(s*448+j*24,315,2188')
# Fit sprung corner anchors from the actual chassis top hat, clevis, and
# inner sleeves; retain the existing hub/spin/tyre/contact and spring rates.
replace('const low=at(708,225),near=at(374,210,-221),far=at(406,218,151);',
'''const low=f>0?at(651,265):at(651,265);
  const near=f>0?at(424,225,-204):at(437,299,-140);
  const far=f>0?at(392,233,154):at(441,297,156);''')
replace('arm(at(711,223),at(687,398),33,44,steel);','arm(at(651,265),f>0?at(624,399,-5):at(627,302,24),29,42,steel);')
replace('weight=p=>(abs(p[0])-400)/308;', 'weight=p=>(abs(p[0])-(f>0?408:439))/(f>0?243:212);')
replace('pin(at(708,248),at(708,204),28,steel,12);\n  pin(at(708,210),at(708,199),18,iron,12);\n  pin(at(708,201),at(708,193),11,zinc,6);','pin(at(651,288),at(651,244),28,steel,12);\n  pin(at(651,250),at(651,239),18,iron,12);\n  pin(at(651,241),at(651,233),11,zinc,6);')
replace('const top=at(538,754,-27),foot=at(661,383,6);','const top=f>0?at(534,793,10):at(546,747,84),foot=f>0?at(624,399,-5):at(627,302,24);')
# Cradle and fixed hardware already supplied in Sport; do not double-insert
# old boxes and drivetrain. Keep the procedural moving links above.
section(' // Two separate cradles. The cutouts leave the spindle and toe-link',' // Sport owns the fixed floor',
 ' // The authored Sport cradles, rails, and differential are already present.\n')
# Stock Sport owns its splitter and shield; only the six kit profiles may
# have the auxiliary skid plate, narrowed at the nose so it cannot project
# from beneath the new bumper corners.
replace('choose(119);floor(0,156,1667,shield,17,alloy,bright,.988);','choose(55);floor(0,156,1667,shield,17,alloy,bright,.988);')
replace('[529,286],[624,323],[627,497],[-627,497],\n              [-624,323],[-529,286]', '[484,268],[521,303],[468,453],[-468,453],\n              [-521,303],[-484,268]')
replace("const pieces=aero.map(t=>create(t.length*4,GPUBufferUsage.INDEX,new Uint32Array(t)));\n function fairing(pass,k){\n  if(!pieces[k])k=6;\n  pass.setIndexBuffer(pieces[k],'uint32');pass.drawIndexed(aero[k].length);return 1\n }",
        "const pieces=aero.map(t=>t.length?create(t.length*4,GPUBufferUsage.INDEX,new Uint32Array(t)):null);\n function fairing(pass,k){\n  if(k==null||!Number.isInteger(k)||k<0||k>6)k=6;\n  if(!pieces[k])return 0;\n  pass.setIndexBuffer(pieces[k],'uint32');pass.drawIndexed(aero[k].length);return 1\n }")
# Contact geometry and pickup dispatch changed. Prevent mixed-version matches,
# but retain the existing steering slider's storage key.
replace('upper-gears-sport2:', 'upper-gears-sport3:',3)
dest.write_text(s)
