   let k=u32(clamp(station+24.,0.,20198.));
   let axis=normalize(mix(spine[k].x.xyz,spine[k+1u].x.xyz,fract(station)));
   let tangent=normalize(cross(vec3f(0.,1.,0.),axis));
   let roadN=normalize(v.n);
   let drx=dpdx(v.a.xy);let dry=dpdy(v.a.xy);
   let roadSpan=max(length(drx),length(dry));
   var rut=RutRelief();
   if(snow||mud){
    rut=readRut(v.a.xy,drx,dry,dist,sediment,snow);
    stroke=rut.stroke;
    ledge=rut.wall;high=rut.rim;
    let walls=mix(.70,1.,sat(roadSpan*19.));
    let slope=rut.grade*select(.043,select(.065,.117,C.wx.w>1.),snow)*walls*(1.-.44*rut.front)+rut.normal;
    trackNormal=normalize(roadN+axis*slope.x+tangent*slope.y);
    let sunWalk=vec2f(dot(axis,L),dot(tangent,L));
    let away=sat(-dot(sunWalk,rut.grade)*.16);
    let trench=(1.-rut.print.z)*rut.pack;
    let shade=rut.wall*(.11+.25*away)+trench*(.11+.1*away);
    ao*=1.-shade;
    // Direct shadow from the far wall is independent of diffuse cavity.
    if(rut.front>.01&&vis>.018&&dist<20.){
     let depth=select(select(.013,.043,g>.5),select(.065,.117,C.wx.w>1.),snow);
     let rise=max(.025,dot(roadN,L));
     var wallShadow=0.;
     for(var h=1;h<=3;h++){
      let run=.022*f32(h*h);
      let t=vec2f(acrossRoad,station)+run*sunWalk;
      let step=(stroke-skinSample(t.x,t.y))*depth-run*rise;
      wallShadow=max(wallShadow,smoothstep(.0005,.004+roadSpan*.35,step));
     }
     vis*=1.-.68*wallShadow*rut.front*(1.-smoothstep(12.,20.,dist));
    }
   }else{
    // Slush and ice polish at the pressure boundary. A wet tyre
    // clears a transient fan and carries narrow ribbons of water.
    let wetTrace=skinSample(acrossRoad,station);
    stroke=0.;ledge=0.;high=0.;
    trackNormal=normalize(mix(n,roadN,.45));
    if(abs(wetTrace)>.0001){
     rut=readRut(v.a.xy,drx,dry,dist,sediment,false);
     let glaze=C.wx.y<.006;
     let edge=rut.wall*smoothstep(.008,.07,abs(wetTrace));
     let fill=mix(sat(wetTrace),rut.pack,.84);
     ledge=edge;high=max(rut.bank,rut.rim);
     let swept=fill*(1.-.39*rut.print.z);
     if(ice){
      stroke=mix(sat(wetTrace),swept,select(.75,.59,glaze));
      let g0=rut.grade*select(.015,.002,glaze)+rut.normal*select(.48,.12,glaze);
      trackNormal=normalize(trackNormal+axis*g0.x+tangent*g0.y);
      ao*=1.-.094*edge;
      base*=1.+.16*high-.15*stroke;
     }else{
      stroke=swept;
      filmBreak=sat(.95*swept+.12*edge);
      base*=1.-.15*edge;
     }
    }
   }
   if(snow){
    let pack=rut.pack;
    let frost=.065*rut.lumps+.158*rut.grain;
    let crest=high*.118+rut.bank*.083;
    let fold=rut.print.z*(.14+.11*pack);
    let powder=vec3f(.691,.785,.898)*(.919+.12*marbling+frost+crest);
    let floorTint=vec3f(.292,.391,.527)*(.914+.13*marbling+.11*rut.grain);
    let body=mix(powder,floorTint,pack*.89)*(1.+fold-.155*ledge);
    let mask=select(.993-.086*pack,1.-.024*pack,C.wx.w>1.);
    base=mix(base,body,mask);
    n=normalize(mix(n,trackNormal,mask));
    let crystal=smoothstep(.42,.66,rut.grain)*(1.-smoothstep(.0025,.009,roadSpan));
    sparkle=sparkle*.04+crystal*pow(sat(dot(n,normalize(L-ray))),18.)*.53;
    reflected*=.05;
   }else if(ice){
    let pack=sat(stroke);
    let crust=vec3f(.69,.781,.88)*(.87+.15*marbling+.10*(grains-.45)+.048*(fleck-.5));
    let loose=mix(crust,crust*vec3f(.47,.55,.65),pack*.76);
    let scatter=smoothstep(.29,.79,.45*marbling+.42*grains+.28*fleck+.18*high-.47*pack);
    let mask=select(.24+.69*scatter,.12+.27*scatter,C.wx.y<.006);
    base=mix(base,loose*(1.+.21*high),mask);
    n=normalize(mix(n,trackNormal,mask)+vec3f(m.y-.5,0.,m.z-.5)*.087*(1.-pack));
    let glaze=C.wx.y<.006; sparkle*=select(.13,1.45,glaze);reflected*=select(.11,1.42,glaze);
    let crystal=smoothstep(.87,.99,noise(plane*138.))*(1.-smoothstep(.002,.009,wetFoot));
    sparkle+=crystal*pow(sat(dot(n,normalize(L-ray))),12.)*.34*(1.-smoothstep(2.,8.,dist));
   }
   if(mud){
    let pool=sealedPool(acrossRoad,station);
    let depth=sealedDepth(acrossRoad,pool);
    let height=sealedLift(acrossRoad,stroke,depth);
    // Patches break at the sediment surface. A thin cut retains fine
    // sediment, a saturated bank keeps its colour even in a puddle.
    let clots=rut.lumps;
    let eddies=sat(.5+1.13*clots+.21*(marbling-.5)+.09*grains-.045);
    let flecks=sat(.5+rut.grain);
    let veil=smoothstep(.00045,.0024,height);
    let thick=height+(.0032*rut.rim-.0028*rut.pack)*veil;
    silt=sealedFilm(acrossRoad,pool,thick,stroke,eddies,flecks);
    let wicking=smoothstep(-.065,.126,clots+.43*(pool-.5)-.24*rut.pack+.21*rut.bank);
    let wash=rut.pack;
    let ridge=max(rut.bank,rut.rim);
    let cut=sat(.91*wash+.17*ledge);
    let paste=select(.48+.49*wicking,silt.x,sealedMud);
    let grit=sat(.45+.37*(marbling-.56)+.27*clots+.27*rut.grain-.17*pool);
    let clusters=smoothstep(-.23,.16,.43*clots+.64*rut.grain+.18*(grains-.48));
    let deposit=mix(vec3f(.058,.026,.014),vec3f(.22,.115,.061),grit);
    // Baked mineral facets and compacted fines share the same light.
    let facets=clamp(.6*rut.grain+.25*(flecks-.5)+.15*(grains-.5),-.41,.41);
    let crumb=facets*(.42+.34*ridge)*(1.-.82*silt.y);
    let surface=deposit*(.91+.18*ridge+.09*clusters+crumb-.18*silt.y-.11*ledge);
    let floorTint=mix(base*.89,vec3f(.061,.032,.018),select(.53,.13,sealedMud));
    let seam=sat(4.*paste*(1.-paste));
    let absorb=1.-.15*seam;
    let clay=mix(surface,floorTint,cut)*absorb;
    base=mix(base*(1.-.18*wash),clay,max(paste,.61*cut));
    // Rubber clears the stone first. Fines collect inside the grooves,
    // breaking up where only a thin film remains on the paint.
    let residue=select(.74,.21+.66*smoothstep(.002,.013,depth),sealedMud);
    let stamp=rut.print.z*(.44+.56*clusters)*residue;
    base+=vec3f(.106,.058,.027)*(stamp+(.035+.14*clusters)*ridge);
    let rise=select(.043,mix(depth-.00045,.031,smoothstep(-.104,.04,-stroke)),sealedMud);
    let grade=rut.grade*rise*.73+rut.normal*(.61+.32*ridge+.68*seam);
    let slope=axis*grade.x+tangent*grade.y;
    n=normalize(mix(n,roadN,sat(.89*paste+.11*wash))+slope);
    ao*=1.-.14*sat(-dot(slope,L))-.125*ledge;
    base*=1.+.13*sat(dot(slope,L));
    reflected*=1.-.87*paste;
    sparkle*=1.-.88*paste;
    if(!sealedMud){
     silt.y*=.51;
     silt.z*=.83;
    }
    filmBreak=sat(.8*ridge+ledge+.71*rut.print.z);
    glazeEdge=sat(4.*silt.y*(1.-silt.y));
   }
   if(!sealedMud&&!snow){ao*=1.-.22*sat(stroke)-.13*ledge;}
