"""Versioned Pikes Peak pressure snapshots, limited to the main solver script."""
from pathlib import Path

def apply(s):
    i=s.rindex('const ROUTE_NOTE =')
    before,s=s[:i],s[i:]
    def patch(old,new):
        nonlocal s
        assert s.count(old)==1,old
        s=s.replace(old,new)
    patch('function markRange(z0,z1){','''let peakSharedRoad=false,peakBaseSerial=0;
const peakBaseRev=new Uint32Array(rh/8);
function markRange(z0,z1){
 peakBaseRev.fill(++peakBaseSerial,z0>>3,(z1>>3)+1);''')
    patch('function clearRuts(){','function clearRuts(){\n peakBaseRev.fill(0);')
    patch('const banks=Array.from({length:10}', 'let banks=Array.from({length:10}')
    patch('return {get mode(){return mode},set(m)', '''return {
  swap(snapshot){
   const old={banks,wetPages,mode};
   banks=snapshot?snapshot.banks:Array.from({length:10},()=>new Map());
   wetPages=snapshot?snapshot.wetPages:new Set();
   mode=snapshot?snapshot.mode:mode;serial++;return old
  },
  page:(b,k)=>banks[b].get(k>>2),
  put(b,k,bytes,empty){
   const bank=banks[b],key=k>>2;
   let page=bank.get(key);
   if(!page){
    if(empty)return;
    page={bytes:neutral.slice(),bank,key,rainAge:0};bank.set(key,page)
   }
   page.bytes.set(bytes,(k&3)*2048);page.rev=++revision;
   if(empty&&!page.bytes.some(v=>v!==128)){bank.delete(key);wetPages.delete(page)}
  },
  get mode(){return mode},set(m)''')
    patch('function makeMotionView(car){',Path('mp/tiles.js').read_text()+'\nfunction makeMotionView(car){')
    for head in ['function endComparison(){','function backup(){','const o=JSON.parse(await file.text());']:
        patch(head,head+'\n  if(peakSharedRoad)return false;')
    patch('function clear(){\n  generation++;','function clear(){\n  if(peakSharedRoad)return false;\n  generation++;')
    patch('if(baseline||!db||failed)return;', 'if(peakSharedRoad||baseline||!db||failed)return;')
    return before+s
