"""Replay the published R28 to R32 changes with exact hunk matching.

The standalone source embeds WGSL as a JSON string. Expand just that string
for patching so the shader edits can be reviewed one line at a time.
"""
import json
from pathlib import Path
import re

def expanded(src):
    i=src.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(src[i:])
    w=re.sub(r'(?m)^[ \t]+','',w)
    return src[:i]+'\n<W>\n'+w+'\n</W>\n'+src[i+n:]

def apply(src):
    lines=expanded(src).splitlines(keepends=True)
    patch=Path(__file__).with_name('wake32.diff').read_text(encoding='utf-8')
    out=[]
    offset=0
    changes=re.split(r'^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@\n',patch,flags=re.M)
    assert len(changes)>1
    for start,count,body in zip(changes[1::3],changes[2::3],changes[3::3]):
        mark=int(start)-(count!='0')
        chunk=body.splitlines(keepends=True)
        old=[s[1:] for s in chunk if s[0] in ' -']
        new=[s[1:] for s in chunk if s[0] in ' +']
        if lines[mark:mark+len(old)]!=old:
            raise ValueError(f'R32 hunk differs at line {start} of expanded page')
        out.extend(lines[offset:mark])
        out.extend(new)
        offset=mark+len(old)
    out.extend(lines[offset:])
    head,rest=''.join(out).split('\n<W>\n')
    wgsl,tail=rest.split('\n</W>\n')
    return head+json.dumps(wgsl,ensure_ascii=False)+tail
