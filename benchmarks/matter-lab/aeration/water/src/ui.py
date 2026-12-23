"""Assemble the Wide Flume experiment shell. Water 04 includes live entrainment and surface foam."""
import re

CSS = r"""
:root{color-scheme:dark;--bg:#0b1116;--panel:#10191f;--panel2:#132027;--line:#27353d;--fg:#e8f1f3;--dim:#9cb0ba;--accent:#6de4d4;--mono:"SFMono-Regular",Consolas,"Liberation Mono",monospace}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{background:var(--bg);font:14px/1.4 "Segoe UI",Inter,system-ui,sans-serif;color:var(--fg);font-variant-numeric:tabular-nums;scrollbar-color:#3d555e #0c141a}
body{margin:0;padding:max(env(safe-area-inset-top),0px) max(env(safe-area-inset-right),18px) max(env(safe-area-inset-bottom),24px) max(env(safe-area-inset-left),18px)}
header,main{max-width:1800px;margin:auto}
.row,header,.tools,.brand,.actions,.selectrow,.views,.transport,.legend,.strip,.controls,.band,.kpis{display:flex;align-items:center}
header{min-height:74px;justify-content:space-between;gap:16px}
.brand{gap:12px;white-space:nowrap}
.brand svg{width:38px;height:38px;color:var(--accent)}
.name{font-weight:650;letter-spacing:-.035em;font-size:18px}
h1{margin:0 0 0 4px;font:450 18px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:-.025em;color:#bbccd2;border-left:1px solid #3c4950;padding-left:16px}
.caps,summary em{font:500 10px/1.4 var(--mono);letter-spacing:.115em;text-transform:uppercase;color:var(--dim)}
.edition{color:var(--accent);border:1px solid #2a524e;background:#112625;padding:4px 7px;border-radius:4px}
.tools,.actions,.views,.transport{gap:8px}
.tools{gap:22px}.tools .metric{display:flex;align-items:baseline;gap:7px}
.metric strong,.mono,.legend b{font:500 12px/1.45 var(--mono)}
.metric strong{color:var(--fg);font-size:14px}
.tools .metric strong{min-width:3ch;text-align:right}
svg{display:block;flex-shrink:0}
button,select,input[type=number]{font:500 13px/1.25 "Segoe UI",system-ui,sans-serif;color:var(--fg);min-width:0;max-width:100%;padding:8px 10px;border:1px solid #31424c;outline:0;background:#18262e;border-radius:6px;min-height:34px}
button,select,input[type=range],input[type=checkbox],summary{cursor:pointer}
button{display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap}
button,select,summary{transition:background-color .14s,border-color .14s,color .14s}
button:hover,select:hover{border-color:#5b8487;background:#20343e}
button:active{transform:translateY(1px)}
button:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible,canvas:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
button:disabled{opacity:.45;cursor:default}
#bPlay{color:#062322;font-weight:650;background:var(--accent);border-color:var(--accent);min-width:82px}
#bPlay:hover{background:#94f1e4}
select{appearance:none;padding-right:29px;background-image:linear-gradient(45deg,transparent 50%,#a9c0cb 50%),linear-gradient(135deg,#a9c0cb 50%,transparent 50%);background-position:calc(100% - 15px) 51%,calc(100% - 10px) 51%;background-repeat:no-repeat;background-size:5px 5px;text-overflow:ellipsis}
select:hover{background-color:#20343e}
option{background:#13232b;color:var(--fg)}
main{display:grid;grid-template-columns:minmax(0,1fr) clamp(304px,23vw,366px);gap:14px;align-items:start}
section,aside,details,.work,.stack,.field{min-width:0}
.stack{display:grid;gap:12px}
.work,.card,aside{background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden}
.band{min-height:54px;gap:10px;justify-content:space-between;padding:9px 15px}
.band h2{font-size:13px;font-weight:600;margin:0;letter-spacing:.01em}
.band .row{gap:9px}
.band .index{color:var(--accent);font:500 10px var(--mono);letter-spacing:.085em}
#mode{min-width:160px}
.views{gap:0}.views button{font-size:12px;border-radius:0;padding:7px 11px;min-height:32px;margin-left:-1px;background-color:transparent;color:#bdd1d8}
.views button:first-child{border-radius:6px 0 0 6px;margin-left:0}.views button:last-child{border-radius:0 6px 6px 0}
.views button:hover{background:#193038;color:var(--accent);z-index:1}
.stage{position:relative;background:#081116;border-block:1px solid var(--line);isolation:isolate}
canvas{display:block;width:100%;min-width:0}
#gl{cursor:grab;touch-action:none;height:clamp(320px,min(52vh,44vw),850px)}
#gl:active{cursor:grabbing}
#err:not(:empty){position:absolute;inset:auto 16px 16px;max-height:85%;overflow:auto;white-space:pre-wrap;background:#311f1ff5;color:#ffb1a0;padding:13px;border:1px solid #8a4a44;border-radius:6px;overflow-wrap:anywhere}
#sec{height:clamp(86px,11vh,172px);background:#0a1216}
#map{height:clamp(95px,12vw,210px);image-rendering:pixelated}
.card:has(#map[hidden]){display:none}
.strip{justify-content:space-between;padding:11px 14px;gap:12px;flex-wrap:wrap}
.legend{gap:8px 16px;padding:13px 15px 14px;flex-wrap:wrap;border-top:1px solid var(--line);justify-content:space-between}
.legend span{font-size:12px;color:#b1c4cc;display:flex;align-items:center;gap:7px}
.legend span:before{content:"";width:8px;height:8px;background:var(--sw);border-radius:50%;flex-shrink:0}
.legend b{font-weight:500;color:#e8f1f3;min-width:5ch}
.legend small{font-size:11px}
#tag{font-size:11px}
.mono{color:var(--dim);overflow-wrap:anywhere}
p{margin:0;line-height:1.6;font-size:12px;color:var(--dim)}
#stat,#actstat{padding:10px 15px;line-height:1.6;font-size:11px}
#stat:empty,#actstat:empty,#mlStatus:empty{display:none}
#actstat,#cmp{white-space:pre-wrap}
#ab{display:grid;gap:6px}#abResult{color:var(--accent)}#abResult:empty{display:none}
#mlStatus{color:#b4e5df;font-size:12px;overflow-wrap:anywhere}
.status{display:grid;gap:5px;background:#0e161d;border-top:1px solid var(--line);padding:11px 16px}
.field{display:grid;gap:14px;padding:16px 17px;border-bottom:1px solid var(--line)}
.title{font-size:13px;font-weight:620;color:#e1ecef;display:flex;align-items:center;justify-content:space-between}
.title .caps{color:#7f9ca4}
.field select{width:100%}
#mlCase{background-color:#19302f;border-color:#34635d;color:#c9f9f2;font-weight:600;min-height:38px;font-size:14px}
.controls{gap:6px}
.controls button{flex:1}
label{display:flex;align-items:center;gap:8px;color:#b7c9d0;font-size:12.5px;justify-content:space-between}
label.check{justify-content:start}
label.check input{margin:0}
input[type=checkbox]{flex:0 0 auto;accent-color:var(--accent);width:15px;height:15px}
label.range{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px}
label.range output{grid-row:1;grid-column:2;color:var(--accent);font:500 12px var(--mono)}
input[type=range]{margin:0;width:100%;height:14px;background:transparent;appearance:none;grid-column:1/-1;grid-row:2;accent-color:var(--accent)}
input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:5px;background:#31434b}
input[type=range]::-webkit-slider-thumb{appearance:none;height:12px;width:12px;margin-top:-4px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px #0c1a20}
input[type=range]::-moz-range-track{height:4px;border-radius:5px;background:#31434b}
input[type=range]::-moz-range-thumb{height:12px;width:12px;border:0;border-radius:50%;background:var(--accent)}
input[type=number]{width:85px;font:12px var(--mono);padding:6px 8px}
label select{max-width:55%}
.band label.range{display:flex;gap:10px;font-size:12px}
.band input[type=range]{width:clamp(65px,8vw,122px)}
.band output{min-width:4ch}
.kpis{display:grid;grid-template-columns:1fr 1fr;gap:15px 10px}
.kpis .metric{display:grid;gap:3px}
.kpis strong{font-size:17px;color:#ecf3f5}
.kpis .caps{letter-spacing:.065em}
#mlMass{color:var(--accent)}
details{border-bottom:1px solid var(--line)}
details:last-child{border-bottom:0}
details[open]{background:#0d171d}
summary{display:flex;align-items:center;justify-content:space-between;padding:13px 17px;list-style:none;font-size:13px;font-weight:530;color:#c9d8dc}
summary::-webkit-details-marker{display:none}
summary:after{content:"";width:6px;height:6px;border:solid #8ba6af;border-width:0 1.5px 1.5px 0;transform:rotate(-45deg);margin-right:4px}
details[open] summary:after{transform:rotate(45deg)}
summary:hover,details[open] summary{color:var(--accent)}
details .field{border:0;padding-top:5px}
.note{padding:2px 3px}
.note p{font-size:11.5px;line-height:1.62}
#mlSave,#copyAir{font-size:12px}#pulse{color:var(--accent);border-color:#40716d}
#gasRead{padding:15px;display:grid;grid-template-columns:repeat(4,1fr);gap:12px 0;border-top:1px solid var(--line);background:#0c161b}
#gasRead .metric{display:grid;gap:3px;border-left:1px solid var(--line);padding-left:18px}
#gasRead .metric:first-child{padding-left:0;border:0}
#gasRead .metric strong{font-size:17px;font-weight:600;letter-spacing:-.02em}
#gasRead .metric:nth-child(1) strong{color:#6fe0f6}
#gasRead .metric:nth-child(2) strong{color:#ffd18b}
#gasRead .metric:nth-child(3) strong{color:#8be2cd}
#gasRead .caps{letter-spacing:.08em}
#airBudget{grid-column:1/-1;color:var(--dim);font-size:11px}
#modeHint{position:absolute;bottom:12px;left:12px;pointer-events:none;padding:7px 11px;color:#ecf2f0;background:#10191fd9;border-radius:6px;font:12px var(--mono)}
@media(max-width:650px){#gasRead{grid-template-columns:repeat(2,1fr)}#gasRead .metric:nth-child(3){padding-left:0;border:0}}

#bReset,#mlStep{font-size:12px}
.track{margin-left:auto}
@media(max-width:1060px){
 body{padding-inline:12px}
 main{gap:10px;grid-template-columns:minmax(0,1fr) 293px}
 .field{padding-inline:14px}
 .legend{justify-content:start;gap:10px 15px}
 .legend span,.legend b{font-size:11px}
 .strip{gap:7px;padding:10px}
 .tools{gap:12px}
 .band{padding-inline:12px}
 .band .index,.band .micro{display:none}
 .views button{padding-inline:9px}
}
@media(max-width:820px){
 main{grid-template-columns:1fr}
 aside{grid-row:2}
 .stack{display:contents}
 .work{grid-row:1}
 .brand{gap:8px}
 header{min-height:65px}
 #gl{height:clamp(265px,52vw,520px)}
 .edition{display:none}
 .legend{justify-content:space-between}
 .tools .metric:nth-child(2){display:none}
 .controls{max-width:440px}
 .field{gap:13px}
 .kpis{grid-template-columns:repeat(4,1fr)}
}
@media(max-width:560px){
 body{padding-inline:8px}
 header{min-height:58px;gap:8px}
 .brand svg{width:28px;height:28px}
 .name,h1{font-size:14px}#copyAir{display:none}
 h1{padding-left:9px;margin-left:1px}
 .tools .metric{display:none}
 #mlSave{padding:7px 8px}
 .legend{display:grid;grid-template-columns:repeat(3,1fr);padding:10px;gap:8px}
 .legend span{display:grid;grid-template-columns:6px auto;gap:2px 7px;align-items:center}
 .legend b{grid-column:2}.legend small{display:none}
 .band{padding:8px 10px;min-height:46px;flex-wrap:wrap}
 #mode{min-width:0;max-width:48%;font-size:12px}
 .views button{padding:6px 7px;font-size:11px}
 #mlFocus svg{display:none}
 .strip{justify-content:space-between}
 .strip label{font-size:11px}
 .transport{gap:6px}
 #bPlay{min-width:70px}
 #bReset,#mlStep{padding-inline:8px}
 .kpis{grid-template-columns:1fr 1fr}
 .tools{gap:7px}
 #gl{height:clamp(230px,72vw,340px)}
}
"""
def ui(s):
    prefix, script = s.split('<script>',1)
    # Retain legacy attributes, option values and reset flags.
    defs={}
    for m in re.finditer(r'<select [^>]*>.*?</select>|<input [^>]*>',prefix,re.S):
        node = re.sub(r' style="[^"]+"','',m.group())
        match = re.search(r'id="([^"]+)"',node)
        if match: defs[match[1]]=node
    for key, value in [('lenD','19'), ('widD','3'), ('Hh','0.60'), ('dt','0.12'), ('seed','1')]:
        defs[key]=re.sub(r'value="[^"]+"', 'value="'+value+'"',defs[key])
    for key, value in [('scale','1'), ('wts','0')]:
        defs[key]=defs[key].replace(' selected','').replace('value="'+value+'"','value="'+value+'" selected')
    defs['D']=defs['D'].replace(' selected','').replace('<option>12','<option selected>12')
    defs['newT']=defs['newT'].replace(' checked','')
    defs['scene']=defs['scene'].replace('Wide flume: shore turned across the width (peeling break)','Wide flume').replace('Flume: one beach, cross-section','Single beach').replace('Islet: beach, spit, rocky side, cove, reef','Islet')
    defs['input']=defs['input'].replace('(seven waves at once)','· 7 waves')
    defs['mode']='''<select id="mode" aria-label="View mode">
    <optgroup label="Material field"><option value="3" selected>Water · SDF</option><option value="4">Material branches</option><option value="5">Aeration</option><option value="6">Surface foam</option><option value="7">Bubble mix</option></optgroup>
    <optgroup label="Original flume"><option value="0">Raw particles</option><option value="1">Sheet + free water</option><option value="2">Sheet only</option></optgroup></select>'''
    defs['refine']='<input type="checkbox" id="refine" checked data-reset>'
    defs['impact']='<input type="range" id="impact" min="0.5" max="8" step="0.1" value="5.5" data-reset>'
    defs['sigma']='<input type="range" id="sigma" min="0" max="150" step="0.1" value="72.7">'
    defs['airLife']='<input type="range" id="airLife" min="0.05" max="4" step="0.05" value="0.55">'
    defs['mlFoamOn']='<input type="checkbox" id="mlFoamOn" checked>'
    defs['mlFoamGain']='<input type="range" id="mlFoamGain" min="0" max="3" step="0.05" value="1">'
    defs['mlCellMm']='<input type="range" id="mlCellMm" min="0.3" max="1.6" step="0.05" value="0.85">'
    defs['mlTint']='<input type="range" id="mlTint" min="0" max="1" step="0.05" value="0.35">'
    defs['mlDetail']='<select id="mlDetail"><option value="0">Mean color</option><option value="1" selected>Adaptive</option><option value="2">Fine</option></select>'
    defs['pushSpeed']='<input type="range" id="pushSpeed" min="0.1" max="2.8" step="0.05" value="1.55">'
    defs['disturb']='<input type="checkbox" id="disturb">'
    defs['airGain']='<input type="range" id="airGain" min="0" max="2" step="0.05" value="1">'
    defs['foamLife']='<input type="range" id="foamLife" min="0.04" max="2" step="0.02" value="0.24">'
    defs['slip']='<input type="range" id="slip" min="0" max="2" step="0.05" value="1">'
    defs['breakup']='<input type="range" id="breakup" min="0" max="3" step="0.1" value="1">'
    def r(k,label):
        return f'<label class="range">{label}{defs[k]}<output for="{k}"></output></label>'
    def c(k,label):
        return f'<label class="check">{defs[k]}{label}</label>'
    def v(k,label):
        return f'<label>{label}{defs[k]}</label>'
    def mark(k,label,value):
        return f'<span class="metric"><span class="caps">{label}</span><strong id="{k}">{value}</strong></span>'
    def details(name,html):
        return f'<details><summary>{name}</summary><div class="field">{html}</div></details>'
    def icon(shape):
        return f'<svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="{shape}"/></svg>'
    branches = ''.join(f'<span style="--sw:{col}">{name}<b id="br{i+1}">—</b></span>' for i,(name,col) in enumerate([('Bulk','#539cff'),('Sheet','#42e4cb'),('Ligament','#f7c251'),('Sparse drop','#fa815e'),('Mist proxy','#ecf7ff'),('Film','#93ef9c'),('Spray','#ff8f41')]))
    advanced = ''.join([
      details('Wave &amp; seabed',defs['input']+r('Ts','Period T*')+r('rep','Cycle T*')+r('slopeN','Beach slope 1 in')+r('bar','Bar height / depth')+r('fric','Bed friction')+'<span id="pred" class="mono"></span>'),
      details('Tank &amp; terrain',defs['scene']+v('lenD','Length in depths')+v('widD','Width in depths')+v('shoreK','Far end')+r('swing','Relief')+v('seed','Terrain seed')+c('newT','New terrain every run')+'<button id="bTer">New terrain</button><span id="ang" class="mono"></span>'),
      details('Grid &amp; particle sizes',v('D','Depth in cells')+v('nz','Single beach width')+v('scale','Cell multiplier')+v('wts','Particle weights')+r('wd1','Fine layer · % of depth')+r('wd2','Double every · % of depth')+'<button id="bSizes">Count sizes</button><span id="wstat" class="mono"></span>'),
      details('Solver &amp; replay',r('dt','Time step')+r('K','Stiffness')+r('mu','Viscosity')+r('thr','Sheet threshold')+r('psz','Point size')+defs['source']+r('skinN','Skin cells')+r('soft','Floor softness')+'<p>Table replay and skin mode use the single beach scene.</p><span id="src" class="mono"></span><div id="cmp" class="mono"></div>'),
      details('Recordings',"""<p>Capture the original flume’s column profiles across the tank. Use Save state for the material data.</p>
       <button id="bRec">Record this setup</button><button id="bSet">Record 12 setups</button><button id="bStop">Stop session</button>
       <button id="bDl">Download recordings</button><span id="wrec" class="mono"></span>
       <button id="bCopy">Copy log</button><span id="rec" class="mono"></span>
       <div hidden><button id="bSend"></button><button id="bLong"></button>"""+defs['vary']+'</div>')])
    html = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Wide Flume · Matter Lab Water 04 · Aeration</title>
<style>{CSS}</style></head>
<body>
<header>
 <div class="brand">
 <svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
 <path d="M3 16C10 19 13 9 20 11S30 18 37 13M3 23C10 26 13 16 20 18S30 25 37 20M3 30C10 33 13 23 20 25S30 32 37 27"/></svg>
 <span class="name">Matter Lab</span><h1>Aerated water</h1><span class="edition caps">Water 04</span>
 </div>
 <div class="tools">
 <div class="metric"><strong id="mlTime">0.00 s</strong><span class="caps">Sim time</span></div>
 <div class="metric"><strong id="mlFps">—</strong><span class="caps">FPS</span></div>
 <button id="copyAir">Copy stats</button><button id="mlSave">{icon('M8 2v8m-3-3 3 3 3-3M2 10v3.5h12V10')}Save state</button></div>
</header>
<main>
 <div class="stack">
 <section class="work" aria-label="Simulation">
 <div class="band">{defs['mode']}
 <div class="views" aria-label="Camera">
 <button id="vSide">Side</button><button id="vBeach">Beach</button><button id="vTop">Top</button>
 <button id="mlFocus">{icon('M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4M6.8 8h2.4M8 6.8v2.4')}Focus</button>
 </div></div>
 <div class="stage"><span id="modeHint" hidden></span><canvas id="gl" aria-label="3D water simulation. Drag to orbit, shift-drag to pan and scroll to zoom."></canvas><div id="err" class="mono" role="alert"></div></div>
 <div class="strip"><div class="transport"><button id="bPlay">Pause</button><button id="mlStep">{icon('M3 3l7 5-7 5zM13 3v10')}Step</button>
 <button id="bReset">{icon('M3 6a5.5 5.5 0 1 1 0 5M2.5 2v4.5H7')}Reset</button><button id="pulse" title="Press the water down in the centre of this view">Pulse</button></div>
 <div class="row" style="gap:14px">{c('disturb','Stir water')}{c('trk','Track crest')}{c('cut','Cutaway')}</div>
 </div>
 <div id="gasRead">
 {mark('airFine','Fine · 0.35 mm','—')}{mark('airCoarse','Coarse · 1.8 mm','—')}{mark('foamWet','Wet foam','—')}{mark('foamDry','Drained foam','—')}
 <p id="airBudget" class="mono" title="Cumulative gas inventory"></p></div>
 <div class="legend" aria-label="Water by material branch">{branches}</div>
 </section>
 <section class="card"><div class="band"><div class="row"><span class="index">01</span><h2>Cross-section</h2>
 <span class="caps micro">Bulk only</span></div>{r('secz','Slice Z')}</div>
 <canvas id="sec" aria-label="Cross-section of the water and bed"></canvas><div class="mono" id="stat"></div></section>
 <section class="card"><div class="band"><div class="row"><span class="index">02</span><h2>Bulk break history</h2></div><span class="mono">Orange · free water</span></div>
 <canvas id="map" aria-label="Bathymetry and free water map"></canvas><div class="mono" id="actstat"></div></section>
 </div>
 <aside aria-label="Experiment controls">
 <div class="field">
 <div class="title">Experiment <span class="caps">WebGPU</span></div>
 <select id="mlCase" aria-label="Experiment"><option value="wide" selected>Wide breaker</option><option value="shore">Shoreline spread</option><option value="rain">Rain impact</option><option value="drop">Drop impact</option><option value="neck">Stretch test</option><option value="still">Still water</option><option value="dam">Dam break</option></select>
 <div id="shoreViews"><p class="mono">Restart Wide breaker and pause at a close-up</p>
 <div class="row" style="gap:7px;flex-wrap:wrap"><button id="channelView" title="River mouth · step 50">Channel</button><button id="shoreView" title="Breaking bank · step 920">Bank</button>
 <span id="viewStep" class="mono" aria-live="polite"></span></div></div>
 <div id="rainPanel" hidden>{r('impact','Release speed · m/s')}</div>
 <div id="ab" hidden><p>No gravity or gas. Run the same stretch to step 170 and pause. Compare surface tension in mN/m.</p>
 <div class="row" style="gap:6px"><button id="abOn">Run 72.7</button><button id="abOff">Run zero</button></div>
 <p id="abResult" role="status"></p></div>
 {r('pushSpeed','Push speed · m/s')}{r('Hh','Wave height / depth')}{r('speed','Playback speed ×')}
 </div>
 <div class="field">
 <div class="title">Air entrainment <span class="caps">Water · SDF</span></div>
 <div class="controls"><button id="mlImpactView" title="Drop impact · pause at step 75">Impact</button><button id="mlBreakerView" title="Wide breaker · pause at step 1,250">Breaker</button></div>
 <p id="mlShot" role="status">Choose a close-up to restart and pause on aerated water.</p>
 {r('airGain','Entrainment ×')}{r('foamLife','Foam half-life · s')}{r('slip','Rise speed ×')}{r('breakup','Breakup rate ×')}
 <button id="coast" title="Disable entrainment, push once and run 35 steps">Pulse without new air · 35 steps</button>
 <p>Watch trapped air reach the surface. This test leaves entrainment at zero. Impact and Breaker restore it.</p>
 </div>
 <div class="field">
 <div class="title">Surface optics <span class="caps">Live preview</span></div>
 {c('mlFoamOn','Show foam cells')}{r('mlFoamGain','Foam opacity ×')}{r('mlCellMm','Cell spacing · mm')}{r('mlTint','Iridescence')}{v('mlDetail','Foam detail')}
 </div>
 <div class="field">
 <div class="title">Shore &amp; spray</div>
 {c('refine','Refine wet edges and spray')}
 <div id="microStats" class="kpis">{mark('mlFine','Film grid','—')}{mark('mlDepth','Mean depth','—')}{mark('mlSpray','Airborne','—')}{mark('mlArea','Film area','—')}</div>
 <p id="mlInfo">Green marks the thin film. Orange marks spray.</p>
 <div class="row" style="gap:8px;flex-wrap:wrap"><button id="compareOff">Coarse</button><button id="compareOn">Refined</button><span id="stopAt" class="mono"></span></div>
 </div>
 <div class="field">
 <div class="title">Water properties</div>
 {r('sigma','Surface tension · mN/m')}{r('airLife','Submerged half-life · s')}
 <label>Cell size at ×1 · mm<input type="number" id="mm" min="2" max="100" value="8" step="1" data-reset></label>
 </div>
 <div class="field">
 <div class="kpis">{mark('mlMass','Mass retained','—')}{mark('mlAir','Air / water','—')}{mark('mlWe','Peak Weber','—')}{mark('mlScale','Grid spacing','—')}</div>
 <div id="mlStatus" role="status">Preparing the material field…</div><div id="tag" class="mono"></div>
 </div>
 {advanced}
 </aside>
 <div class="note"><p>Stir water and drag to push the surface · Drag to orbit · Scroll to zoom · Shift-drag to pan · WASD to move · Q / E for height</p></div>
</main>
'''
    return html+'<script>'+script
