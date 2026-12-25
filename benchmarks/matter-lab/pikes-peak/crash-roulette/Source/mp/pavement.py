"""Fixed wear and loose fragments in the same banked coordinate system as the tyres."""
import json
from pathlib import Path

def apply(s):
    j=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[j:])
    def patch(a,b):
        nonlocal w
        assert w.count(a)==1, (a,w.count(a))
        w=w.replace(a,b)
    funcs,detail=Path('mp/pavement.wgsl').read_text().split('// SURFACE\n')
    hook='fn roadLobe('
    patch(hook,funcs+'\n'+hook)
    hook='  let lip=(tread(f+.065,s)-tread(f-.065,s))*g;'
    patch(hook,detail+'\n'+hook)
    patch('  var tooth=micro;','  var tooth=micro+fractureTooth;')
    patch('let joint=roadJoint(uv,roadFoot,grain);','let joint=roadJoint(uv,roadFoot,grain)*.63;')
    patch('.028*(grain-.5),.011,','.028*(grain-.5)+.18*(wide-.5)+.074*(wash-.5),.009,')
    patch('+.034*(noise(uv*4.16)-.5)+.065*(salt-.49);','+.034*(noise(uv*4.16)-.5)+.065*(salt-.49)+.28*(patchTone-.5);')
    return s[:j]+json.dumps(w,separators=(',',':'),ensure_ascii=False)+s[j+n:]
