"""Arcade rooms carry a redeemable car pickup in existing snapshot space."""
def apply(s):
    start=s.index('function rrLink(r,room,watch,tiles){')
    end=s.index('const rrStandard=race;',start)
    part=s[start:end]
    def edit(a,b,n=1):
        nonlocal part
        assert part.count(a)==n,(a,part.count(a))
        part=part.replace(a,b)
    edit("peakLink('crash-roulette-arcade:'","peakLink('crash-roulette-arcade34:'")
    edit('Number(!!r.sectors),22]);','Number(!!r.sectors),22,34]);')
    edit("if(p.born===undefined&&Number.isSafeInteger(m[1])", "if(m[5]===34&&p.born===undefined&&Number.isSafeInteger(m[1])")
    edit(' let owner=me;', ''' let owner=me,pending34=0;
 // Snapshot ack packs both banks and the issue tick or remaining bot delay.
 // Retries refer to one pickup, never to a replacement of the same kind.
 function inventory34(d){
  if(d.done||r.again)return 0;
  const k=(d.heldKit??-1)+1;
  if(!k)d.token34=0;
  else if(d.bot>=0)d.token34=Math.max(0,(d.kitReady34||0)-r.tick)*8+k;
  else if((d.token34&7)!==k)d.token34=(r.tick&262143)*8+k;
  return 8*d.token34+d.held+1
 }''')
    edit('d.ai=null;d.use=d.recover=false','d.ai=null;d.useKit=d.use=d.recover=false',2)
    edit('if(d.bot!==bot){d.ai=null;', 'if(d.bot!==bot){if(d.bot===-1&&!human)d.heldKit=-1;d.token34=0;d.ai=null;')
    edit('    r.sectors?.rebuild()', '''    const moved=id=>id===1?j+1:id===j+1?1:id;
    r.author=moved(r.author);if(r.event)r.event.id=moved(r.event.id);
    r.sectors?.rebuild()''')
    edit('sample=null;shift=0;age=0;', 'sample=null;pending34=shift=0;age=0;')
    edit('  const d=r.local;if(!d)return;', '''  const d=r.local;
  if(!d||d.done||r.again){
   pending34=shift=0;
   if(d)d.useKit=d.use=d.recover=false;
   return
  }''')
    edit('  if(clock%2&&!shift&&!d.use&&!d.recover)return;', '''  const pressed=d.useKit;d.useKit=false;
  if(pressed)pending34=d.token34||0;
  if(pending34!==d.token34)pending34=0;
  if(clock%2&&!shift&&!pressed&&!d.use&&!d.recover)return;''')
    edit('  if(link.send(owner.id,JSON.stringify([++serial,cmd.steer||0,cmd.throttle||0,cmd.brake||0,f,shift]))){','''  const msg=[++serial,cmd.steer||0,cmd.throttle||0,cmd.brake||0,f,shift,8*r.round+d.id];
  if(pending34)msg.push(pending34);
  if(link.send(owner.id,JSON.stringify(msg))){''')
    edit('||m.length!==6||!m.every','||r.again||grid[p.seat-1].done||m[6]!==8*r.round+p.seat||(m.length!==7&&m.length!==8)||!m.every')
    edit('   if(f&16)d.use=true;if(f&32)d.recover=true;', '''   if(f&16)d.use=true;if(f&32)d.recover=true;
   if(m[7]===d.token34&&d.token34&&d.heldKit===(d.token34&7)-1){
    d.useKit=true;d.token34=0
   }''')
    edit('ack:d.held,guessed:', 'ack:inventory34(d),guessed:')
    edit('!valid(b.ack,-1,5)', '!valid(b.ack,0,16777215)||(b.ack&7)===7||(b.ack>>3&7)===7')
    edit('  if(old!==me.seat)shift=0;', '  if(old!==me.seat||n!==round||r.again||next[me.seat-1]?.park)pending34=shift=0;')
    edit('d.held=b.ack;', 'd.held=(b.ack&7)-1;d.token34=b.ack>>3;d.heldKit=(d.token34&7)-1;')
    edit('d.done=!!b.park;', '''d.done=!!b.park;
  if(d.bot>=0)d.kitReady34=d.heldKit<0?0:r.tick+(d.token34>>3);
  if(d.done||r.again){d.useKit=d.use=d.recover=false;d.heldKit=d.held=-1;d.token34=0;d.remote=null}''')
    edit('p.mark22=null;p.cages=[]}', 'p.mark22=null;p.cages=[];p.input=null;p.last=-999}')
    edit('    const d=grid[p.seat-1];d.remote=clock-p.last<36?p.input:idle;', '''    const d=grid[p.seat-1];
    if(d.done||r.again){
     d.remote=p.input=null;p.last=-999;d.useKit=d.use=d.recover=false;d.token34=0
    }else d.remote=clock-p.last<36?p.input:idle;''')
    return s[:start]+part+s[end:]
