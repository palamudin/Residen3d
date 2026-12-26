 // The column is sampled at a point on the refracted ray. Near the waterline
 // the live advection field takes over from the offshore SLT1 eddies.
 let centre=q+transmitted.xz*min(2.2,.54*optical)+.038*slope;
 let shallowWake=1.-smoothstep(3.,10.5,h);
 var load=columnLoad(centre);
 if(shallowWake>.001&&C.ocean.w>.001){
   let drift=vec2f(.048,-.036);
   let twist=siltSwirl(centre+drift*t,t);
   let rot=mat2x2f(vec2f(.608,.794),vec2f(-.794,.608));
   let broad=siltSwirl(rot*(centre-drift*t)*.477+vec2f(6.,-4.),.613*t+4.72);
   let shift=.44*twist.yz+.74*(transpose(rot)*broad.yz);
   let detour=shift*shallowWake*smoothstep(.06,1.22,h);
   let localLoad=columnLoad(centre-detour);
   let activity=clamp(.15*twist.x+.21*broad.x,-.57,.88);
   let churn=shallowWake*(.25+.75*smoothstep(.024,.36,h));
   load=mix(load,localLoad,.81)*max(vec2f(.21),1.+vec2f(.94,1.28)*churn*activity);
   // Shear entrains bed material at the foot. Avoid brown crests:
   // only the fraction traversed near the bottom is sand-rich.
   let lift=churn*sat(.44*abs(C.ocean.y)+.36*surge+.26*C.met.x);
   let orbital=sat(.28*C.biology.w*inverseSqrt(max(.075,h))-.063);
   load.y=(load.y+.19*lift*orbital*(1.+activity))*
        (1.-.82*local*smoothstep(.035,.31,p.y-C.ocean.x));
 }
 let grains=min(vec2f(2.5),C.ocean.w*load);
 let atten=absorptionLoad(grains);
 let trans=exp(-optical*(vec3f(.94,.282,.22)+atten));
