"""Crash Roulette R36. Upgrade the boot screen and restore GPU reconfiguration."""
from pathlib import Path
import re,base64

def renderer(s):
    # configure() needs the outer GPU device d when resizing the road cache.
    for old,new in (("const d=g.plumeDensity|0","const density=g.plumeDensity|0"),
                    ("const key33=d+4*a","const key33=density+4*a"),
                    ("[1,.75,1.25,1.6][d]","[1,.75,1.25,1.6][density]")):
        assert s.count(old)==1,old
        s=s.replace(old,new)
    return s

styles = """
#loader{background:#07111d}
#loader .wordmark{top:16%;text-align:center;pointer-events:none;filter:drop-shadow(.1em .22em .12em #020b19a6)}
#loader .wordmark h1{font-size:min(12.5vw,14.5vh);letter-spacing:-.018em;color:#fff;
 text-shadow:0 .021em #bec6cd,0 .04em #162839,.02em .06em #0e1b2b,.03em .071em #ec4526}
#loader .wordmark div{position:relative;width:82%;margin:.23em auto 0;justify-content:center;
 font:normal min(3.85vw,4.45vh)/1 Race,Impact,sans-serif;color:#fff6d5;letter-spacing:.045em;
 background:linear-gradient(98deg,#ef3514,#ff5626);transform:skewX(-15deg);
 padding:.09em 0 .1em;text-shadow:0 .055em .03em #ac2919}
#loader .wordmark i{position:absolute;height:.22em;width:23%;left:-25%;transform:none;
 background:#ff772b;box-shadow:0 -.29em #ffce55,0 .29em #f33320}
#loader .wordmark i+i{left:102%}
#loader:after{background:linear-gradient(#03102488,transparent 33% 71%,#030c1af5)}
#loader .loadState{bottom:4%;width:min(50vw,62vh);font:normal clamp(13px,1.12vw,21px)/1.1 Bar,sans-serif;text-align:left;filter:drop-shadow(0 1px 2px #000)}
#loader .track{width:100%;height:clamp(3px,.52vh,6px);margin:0 0 .58em;background:#f9fdff50}
#loader #progress{background:linear-gradient(90deg,#ff371b,#ff832e 96%,#ffda65)}
#loader #loadPct{float:right;font-variant-numeric:tabular-nums}
#loader .surfaceQuad{--pad:clamp(12px,2.1vmax,4vh)}
#loader .surfaceQuad:after{background:#ffffff94}
#loader .surfaceQuad:before{background:linear-gradient(transparent 27%,#ffffff94 36% 76%,transparent 88%)}
#loader #loadDrag{width:clamp(32px,5vh,52px);height:clamp(32px,5vh,52px)}
#loader #loadDrag svg{width:94%;height:94%}
@media(min-aspect-ratio:16/9){
 #loadShot i{background-size:min(100vw,228vh) auto;background-position:50% 74%}
}
@media(min-aspect-ratio:21/10){#loader .wordmark{top:13.4%}}
@media(min-aspect-ratio:228/100){
 #loadShot{mask-image:linear-gradient(90deg,transparent calc(50% - 114vh),black calc(50% - 93vh) calc(50% + 93vh),transparent calc(50% + 114vh))}
}
@media(max-aspect-ratio:6/5){
 #loader .wordmark{top:18%}
 #loader .wordmark h1{font-size:min(16vw,15vh)}
 #loader .wordmark div{font-size:min(5vw,4.7vh)}
 #loadShot i{background-size:auto min(100vh,84vw)}
 #loader:after{background:linear-gradient(#07111d 0%,transparent 39% 63%,#07111d)}
 #loader .loadState{bottom:clamp(9%,calc(25vh - 16vw),14%);width:min(86vw,440px)}
 #loadShot{mask-image:linear-gradient(transparent calc(50% - 42vw),black calc(50% - 26vw) calc(50% + 26vw),transparent calc(50% + 42vw))}
}
@media(max-height:500px) and (min-aspect-ratio:6/5){
 #loader .loadState{width:max(45vw,280px);bottom:3%}
}
"""

def apply(s):
    s=renderer(s)
    def plate(m):
        payload=(Path(__file__).with_name('grid36')/(m[2]+'.avif')).read_bytes()
        return m[1]+base64.b64encode(payload).decode('ascii')
    s,n=re.subn(r'(--(poster|oldRoad|mud|deep):url\(data:image/avif;base64,)[A-Za-z0-9+/=]+',plate,s)
    assert n==4
    for old,new in (
        ('</head>', '<style>'+styles+'</style>\n</head>'),
        ('<strong class="rrBuild">Crash Roulette &nbsp; / &nbsp; R35</strong>', ''),
        ('<span id="status" role="status">','<span id="loadPct"></span><span id="status" role="status">'),
        ("const report=async(str,p)=>{label('status',str);$('progress').style.width=(p|| (str.startsWith('Building')?48:78))+'%';",
         """let bootPct=0;
 const showProgress=p=>{
  bootPct=Math.max(bootPct,Math.round(p));
  $('progress').style.width=bootPct+'%';
  label('loadPct',bootPct+'%')
 };
 const report=async(str,p)=>{label('status',str);showProgress(p||(str.startsWith('Building')?48:78));"""),
        ("$('progress').style.width='100%';","showProgress(100);"),
        ('/ &nbsp; R35<','/ &nbsp; R36<'),("book={build:'R35'","book={build:'R36'")):
        assert s.count(old)==1, old
        s=s.replace(old,new)
    return s
