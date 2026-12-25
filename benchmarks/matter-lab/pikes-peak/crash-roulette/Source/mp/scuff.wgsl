  // Rubber lives above paint and aggregate. Route-local sampling means
  // a mark made in a slide remains under the same wheel path after a lap.
  if(g<.5&&C.wx.x<.5&&side<4.8&&dist<164.){
   let level=skinSample(f,s);
   if(level>.001){
    let ink=pressProfile(localRoad,roadFoot);
    let texel=length(vec2f(dot(ink.yz,pu),dot(ink.yz,pv)));
    let scatter=.46*(salt-.51)+.25*(sediment.x-.52)+.29*(pebble-.5);
    let amount=sat(ink.x+scatter*min(ink.x*1.3,.32));
    let cover=smoothstep(.032-.30*texel,.27+.46*texel,amount);
    let rib=skinPrint(localRoad,roadFoot,amount,dist,scatter);
    // Grains protrude through thin rubber and carry streaks parallel
    // to the tyre grooves. Occlude fresh compacted rubber on repeated passes.
    let pores=clodField(localRoad,vec2f(43.,27.),vec2f(.87*scatter,.13)).x*(1.-smoothstep(.006,.027,projected));
    let toothLoss=clamp(.94+.72*scatter+.26*pores,.49,1.);
    let fill=cover*(.24+.69*amount)*toothLoss*(1.-rib.z*(.63-.34*amount));
    let rubber=vec3f(.010,.0105,.011)*(.91+.59*scatter);
    let dark=mix(base,min(base,rubber),sat(fill));
    let film=sat(fill*(1.12-.3*scatter));
    let facing=normalize(v.n);
    n=normalize(mix(n,facing,.38*film));
    let specular=pow(sat(dot(reflect(ray,n),L)),27.);
    base=dark;
    reflected*=1.-.66*film;
    sparkle=mix(sparkle,.022*specular+.006*pow(1.-angle,4.),film);
   }
  }
  if(g>.5&&abs(height)>.000003&&dist<31.){
   let track=gravelCut(localRoad);
   let mag=length(track.yz);
   let dir=track.yz/max(.001,mag);
   let span=.0036+.62*length(vec2f(dot(dir,pu),dot(dir,pv)));
   let resolve=1.-smoothstep(16.,31.,dist);
   let grit=(rock.a-.55)*.6+(salt-.5)*.33+.36*(chips.x-.5);
   let x=(track.x-.115)/max(4.5,mag)+grit*.012;
   let gate=resolve*smoothstep(1.,4.,mag);
   let cutline=(1.-smoothstep(.18*span,1.6*span,abs(x)))*gate;
   let crest=(1.-smoothstep(.004,.023+span,abs(x+.014)))*gate;
   let bank=smoothstep(.025,.35,-track.x)*resolve;
   let packed=smoothstep(-span,span,x)*smoothstep(.012,.18,track.x)*resolve;
   let wall=(.62*cutline-.33*crest)*(.0036/span);
   let bevel=across*dir.x+along*dir.y;
   n=normalize(n+bevel*wall+vec3f(rock.g-.5,0.,rock.b-.5)*bank*.41);
   ao*=1.-.20*cutline-.15*sat(-dot(bevel,L))*cutline;
   base*=1.-.24*packed+.28*crest+.12*bank+.43*stamp.z;
   base+=vec3f(.033,.018,.009)*stamp.z;
   sparkle*=1.-.49*packed;
  }
