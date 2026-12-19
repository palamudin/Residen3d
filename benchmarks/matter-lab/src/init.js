const $=s=>document.getElementById(s),screenEl=$('screen'),ctx=screenEl.getContext('2d'),stage=$('stage');
const icons={
 book:'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 cube:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10',
 plane:'M4 4h16v16H4z',
 tiles:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 scan:'M3 8V4h4M3 16v4h4M21 8V4h-4m4 12v4h-4M2 12h20',
 down:'m6 9 6 6 6-6',
 reset:'M3 5v5h5M3 10a9 9 0 1 1 2 8',
 home:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 wide:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5',
 close:'M6 6l12 12M6 18 18 6',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
 dice:'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM7.5 7.5h.01m9 0h.01m-9 9h.01m9 0h.01M12 12h.01',
 orbit:'M21 10c1 1 1 2 0 3-3 4-14 5-18 1-3-4 5-7 13-5m-2-3 3 3-3 3M8 6a8 8 0 1 0 12 7',
 light:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19m-14 0 1.5-1.5m11-11L19 5',
 heat:'M11 2c2 7-7 8-6 14 1 8 14 8 14-1 0-3-2-6-4-7 0 3-1 4-2 4 2-4 0-8-2-10ZM10 21c-3-3 2-5 2-6 1 2 4 4 2 6',
 cool:'M12 2v20M3.4 7l17.2 10M3.4 17 20.6 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m10 14-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1',
 step:'M5 4v16l11-8zM20 4v16',play:'M6 3v18l14-9z',pause:'M8 4v16m8-16v16',
 chart:'M3 3v18h18M6 16l4-6 4 3 6-9'
};
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path '+(name==='dice'?'style="stroke-width:2.3"':'')+' d="'+icons[name]+'"/></svg>';
document.querySelectorAll('i[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
const thumbs=[THUMBNAILS];
let cfg={...recipes[0],seed:218,mat:0,cut:0,binding:100,cooling:48};
const initCam={angle:.635,el:.657,light:-1.04,zoom:1,flat:false,repeat:false,channel:0,px:0,py:0};
let cam={...initCam},tool=0,faces=[],bases=null,water=null,vol=null,generatedFor='',dirty=false,paused=true,building=false,renderQueued=false,formWorker=null,job=0,live=false,lastDraw=0;
let cast=null,baseSize=1024,drag=null,toastTimer,advance=0,showFoot=true,ratio=1,activeHistory=[];
let held=0;
