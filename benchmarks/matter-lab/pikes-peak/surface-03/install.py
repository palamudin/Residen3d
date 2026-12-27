"""Surface 03 from Surface 02: readable projected mineral/film cues, no physics changes."""
from pathlib import Path
import json,sys
root=Path(__file__).parent
src=Path(sys.argv[1]).read_text()
line=next(l for l in src.splitlines() if l.startswith('const shader='))
wg=json.loads(line[len('const shader='):-1])
def once(t,a,b):
 assert t.count(a)==1,(a[:90],t.count(a))
 return t.replace(a,b,1)
def js(a,b):
 global src
 src=once(src,a,b)
def gpu(a,b):
 global wg
 wg=once(wg,a,b)
gpu('fn strata(q:vec2i,s:i32)->f32{', (root/'cues.wgsl').read_text()+'\nfn strata(q:vec2i,s:i32)->f32{')
gpu('var filmLight24=vec4f(0.);var cacheLight24=false;var damp02=0.;',
'''var filmLight24=vec4f(0.);var cacheLight24=false;var damp02=0.;
var filmAhead03=0.;var treadAhead03=-1.;''')
gpu('''if(water>.005){
var drops=vec3f(0.);''','''if(driving&&readAhead03){
 filmAhead03=sat(wetCover*coat);
 treadAhead03=sat(stroke);
}
if(water>.005){
var drops=vec3f(0.);''')
# Runs after near visual playback, uses the existing road chart/solar cues and the
# same tracked pressure/film. Applies only to the road, not the rest of the map.
gpu('if(probeStage24==2u){return vec4f(base*ao+.125*n,vis);}', '''if(readAhead03&&kind==1&&dist>1.7&&dist<86.&&abs(v.a.x)<5.8&&(zone.g>.5||zone.wx.x>.5)){
 let fade=lookAheadFade03(dist,bed39.w)*edgeWeight(v.a.x);
 var pu=grad.u;var pv=grad.v;
 if(!guard){pu=dpdx(v.a.xy);pv=dpdy(v.a.xy);}
 let station=v.a.y+roadOrigin();
 var wear=treadAhead03;if(wear<0.){wear=smoothstep(.00025,.011,tread(v.a.x,station));}
 let cues=readAheadCues03(v.a.xy,pu,pv,roadOrigin(),sat(wear));
 let halfSun=normalize(L-ray);
 let skyAngle=pow(1.-sat(dot(normalize(v.n),-ray)),4.);
 let key=zone.wx.x;
 if(g>.5&&(key==0.||key==1.||key==4.)){
  let air=fade*(1.-filmAhead03);
  let k=u32(clamp(station+24.,0.,20198.));
  let side=normalize(spine[k].x.xyz);
  let forward=normalize(cross(side,vec3f(0,1,0)));
  let facet=normalize(n-.36*(side*cues.facet.x+forward*cues.facet.y));
  let color=vec3f(.376,.394,.399)*(1.+.19*cues.mineral)*(1.-.22*damp02);
  // Area-averaged pale rock faces stay legible, sparkles remain sun-driven.
  base=mix(base*(1.+air*.26*cues.mineral),color,sat(air*cues.pale*.86));
  ao*=1.-air*.19*cues.dark;
  n=normalize(mix(n,facet,.53*air));
  sparkle+=air*min(cues.pale,length(cues.facet))*.115*pow(sat(dot(facet,halfSun)),30.);
 }else if(key==3.){
  // Broken white crust and exposed compressed grooves, not gravel glints.
  let grain=fade*(1.-.73*wear);
  base*=1.+grain*(.22*cues.mineral+.074*cues.frost);
  sparkle+=grain*.042*cues.frost*pow(sat(dot(n,halfSun)),15.);
 }else if(key==2.&&zone.wx.y<.006){
  // Blue-grey glaze and dull frost have distinct cues under the same sun.
  let glaze=sat(.59+.46*wear-.72*cues.frost);
  base*=1.-fade*.16*glaze;
  reflected+=fade*glaze*skyAngle*vec3f(.033,.051,.079);
 }else if(key==1.||key==4.){
  // Hard wet road: legible ribbons of grazing sky light only on the film.
  let glaze=fade*filmAhead03;
  reflected+=glaze*skyAngle*vec3f(.026,.033,.043);
 }
}
if(probeStage24==2u){return vec4f(base*ao+.125*n,vis);}''')
# Existing shaders use a single packed literal. Change only the rendering module and
# feed a build-time branch selected by the driver's A/B URL; leave all mechanics alone.
src=once(src,line,'const shader='+json.dumps(wg,separators=(',',':'))+';')
js(".replace('__SHARED_MUD_01__',String(sharedMud01))", """.replace('__SHARED_MUD_01__',String(sharedMud01)).replace('__READ_AHEAD_03__',String(!surfaceParams01.has('noReadAhead')))""")
js("'surfaceBench','lite','gpu','workers'].includes(k)", "'surfaceBench','noReadAhead','lite','gpu','workers'].includes(k)")
# Lite uses its already loaded stone atlas rather than copying the GPU shader onto CPU.
js('const coastN=(rolling+','const coastN=(rolling+') # verifies vehicle-force anchor; no change
js('  const deep=coating.mode===5,snowStill=coating.mode===3||deep,pavedMud=coating.mode===4&&!gravel,shared=sharedMud01&&coating.mode===4&&gravel;',
   '  const deep=coating.mode===5,snowStill=coating.mode===3||deep,pavedMud=coating.mode===4&&!gravel,shared=sharedMud01&&coating.mode===4&&gravel;\n  const readGravel03=!surfaceParams01.has(\'noReadAhead\')&&(coating.mode<2||coating.mode===4);')
js('       const pigment=rock*(.385-.14*amount)+dust*9;','''       const pigment=rock*(.385-.14*amount)+dust*9;
       // The same baked texture supplies coarse highlights without another lookup.
       if(readGravel03&&d>3&&d<76){
        const gain=smooth(3,8,d)*(1-smooth(39,76,d))*(1-.75*amount);
        rockR03=gain*smooth(9,37,rock)*26;
       }''')
js('      let shade=1+.25*macro','      let rockR03=0;\n      let shade=1+.25*macro')
js('       red=181+pigment;green=132+pigment*.93;blue=97+pigment*.87+3*amount','       red=181+pigment+rockR03*.43;green=132+pigment*.93+rockR03*.76;blue=97+pigment*.87+3*amount+rockR03')
# Keep the canvas camera selectors and A/B harness intact.
js("revision:'Surface 02'","revision:'Surface 03',readAhead:!surfaceParams01.has('noReadAhead')")
js("'pikes-surface-02-'+report.mode","'pikes-surface-03-'+report.mode")
Path(sys.argv[2]).write_text(src)
