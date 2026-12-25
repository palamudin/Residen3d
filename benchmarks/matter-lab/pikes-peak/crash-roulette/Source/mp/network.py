patch('<section id="netLobby"',use('peer.html')+'<section id="netLobby"')
patch(' const race=(()=>{','\n'+use('peerlink.js')+'\n'+use('mesh.js')+'\n'+use('peers.js')+'''
 const peerDefault=!params.has('race')&&!params.has('local');
 const race=peerDefault?namedDrive():(()=>{''')
patch("if(race.menu){if(e.code==='Escape')", """if(race.menu&&peerDefault){
    if(e.code==='Escape')$('peerBack').click();
    else if((e.key==='Enter'||e.code==='Enter')&&!e.isComposing&&e.target===$('peerName')){e.preventDefault();if(!e.repeat)$('peerDrive').click()}
    return
   }
   if(race.menu){if(e.code==='Escape')""")
patch("if(local)url.searchParams.set('local','1');","url.searchParams.set(local?'local':'race','1');")
patch("if(params.has('room')&&!params.has('bench')","if((params.has('room')||new URLSearchParams((location.hash||'').slice(1)).has('room'))&&!params.has('bench')")
