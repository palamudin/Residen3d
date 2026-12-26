"""Wake drone reel. Cuts, rank selection and tracking all run on simulation ticks."""
def apply(s: str) -> str:
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1, (s.count(a),a[:88])
        s=s.replace(a,b)
    edit('<option>Lead + wide · 10 s each</option>', '<option>Pack tour · 7 / 6 / 7 s</option>')
    edit('<option>Both · 20 s each</option>', '<option>Lead and plume · 20 s each</option><option>Lead + wide · 10 s each</option>')
    edit("const names29=['Lead drone','Plume wide'];", "const names29=['Lead drone','Plume wide','Mid-pack overhead','Tail drone'];")
    edit("'view29','leader29','focus29','plumeTiles29'", "'view29','leader29','focus29','rank33','plumeTiles29'")
    edit("lens29?names29[lens29-1]:'Lead + wide'", "lens29===4?'Lead + wide':lens29?names29[lens29-1]:'Pack tour'")
    edit('scan=l===1?null:survey29();', 'scan=l===2||l===4?survey29():null;\n  let middle33=null;')
    edit('''   const wide=+(l===2||l===0&&t>1560);
   const change=wide!==previous;
   a.leader29=lead.id;
   let focus=lead;''', '''   const tick33=t-360;
   const shot=l===0?(tick33<=840?0:tick33<=1560?2:3):+(l===2||l===4&&tick33>1200);
   const wide=shot===1,top=shot===2,tail=shot===3,change=shot!==previous;
   a.leader29=lead.id;
   let focus=lead;
   if(top){
    const rank=Math.ceil(rr.drivers.length/2);
    if(change)middle33=(rr.drivers.find(d=>d.rank===rank)||rr.drivers[rank-1]).id;
    focus=rr.drivers.find(d=>d.id===middle33)||a.focus29
   }else if(tail)focus=rr.drivers.find(d=>d.rank===rr.drivers.length)||rr.drivers.at(-1);''')
    edit('let pos=lead.c.s,x=lim(lead.c.x,-4.3,4.3);', 'let pos=focus.c.s,x=lim(focus.c.x,-4.3,4.3);')
    edit('''   const s=station,aim=wide?at(road(s),a.x29,a.h29):at(road(s-10),a.x29*.4,1.1);
   const eye=wide?at(road(s),8.5,46):at(road(s+11.8),.43*a.x29,4.3);
   const drone={eye,aim:Vnorm(Vsub(aim,eye)),fov:wide?61:45};
   if(wide)drone.along=Vnorm(Vsub(road(s+22).p,road(s-22).p));''', '''   const s=station,c=focus.c;
   let drone;
   if(top){
    const eye=at(c.off?fallLane(c):road(c.s),c.x,39);
    drone={eye,aim:[0,-1,0],fov:58}
   }else{
    const aim=wide?at(road(s),a.x29,a.h29):at(road(s+(tail?13:-10)),a.x29*.4,tail?1.45:1.1);
    const eye=wide?at(road(s),8.5,46):at(road(s+(tail?-12.5:11.8)),.43*a.x29,tail?5.4:4.3);
    drone={eye,aim:Vnorm(Vsub(aim,eye)),fov:wide?61:tail?47:45}
   }
   if(top||wide)drone.along=Vnorm(Vsub(road(s+22).p,road(s-22).p));''')
    edit('a.view29=previous=wide;', 'a.view29=previous=shot;')
    edit('r.focus29=a.focus29.id;r.cut29=', 'r.focus29=a.focus29.id;r.rank33=a.focus29.rank;r.cut29=')
    edit("(q.camera===names29[0]?'lead29_':'wide29_')+k", "['lead29_','wide29_','mid33_','tail33_'][names29.indexOf(q.camera)]+k")
    about='A rear-facing drone follows the race leader for 10 seconds. Then a wide shot follows the largest active plume for 10 seconds.'
    edit(about, 'Look back from the leader for 7 seconds, follow the same mid-pack driver straight overhead for 6 seconds, then look forward from behind the last car for 7 seconds.')
    edit("then the largest plume for 20 seconds.'][idx('Lens29')]", "then the largest plume for 20 seconds.','"+about+"'][idx('Lens29')]")
    edit('Fixed lenses follow the leader and active wake.', 'The drones use a fixed field of view for each shot.')
    edit('view29 is 0 for lead and 1 for wide. leader29 and focus29 are driver IDs.', 'view29 is 0 for lead, 1 for plume, 2 for mid-pack overhead and 3 for tail. Pack tour cuts after 7 and 13 seconds. leader29 and focus29 are driver IDs. rank33 is the current rank of the camera subject.')
    return s
