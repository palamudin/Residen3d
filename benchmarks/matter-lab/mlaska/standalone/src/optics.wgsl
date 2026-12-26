// RG is advected in bed space. Fine matter remains aloft between arrivals,
// coarse sand mostly lives under the plunging toe. No screen UVs enter here.
fn columnLoad(p:vec2f)->vec2f{
 let uv=(p+vec2f(32,54))/64.;
 let rim=max(abs(uv.x-.5),abs(uv.y-.5));
 let field=textureSampleLevel(sedimentMap,clampSam,uv,0.).rg*(1.-smoothstep(.395,.49,rim));
 let wind=smoothstep(4.,14.,C.met.y);
 let fine=.024+.074*wind+.143*C.met.x+.041*C.ocean.z+.019*(1.-C.biology.y);
 // Actual tracer mass clears gradually at dusk, even when the user jumps time.
 return vec2f(fine+(.42+.48*C.biology.x)*field.r,field.g*(1.24+.48*wind));
}
fn suspended(p:vec2f)->f32{
 let grains=columnLoad(p)*C.ocean.w;
 return min(2.8,grains.r+grains.g);
}
// Beer extinction and a scattering-weighted equilibrium colour. The base
// water is the previous cove calibration. The mineral terms use separate
// absorption and outscatter spectra adapted from the uploaded World v3 rig.
fn absorptionLoad(grains:vec2f)->vec3f{
 let fine=vec3f(.22,.32,.55)+vec3f(.55,.48,.32);
 let sand=vec3f(.13,.31,.69)+vec3f(1.52,1.34,.96);
 return .66*grains.x*fine+.81*grains.y*sand+C.ocean.z*vec3f(.113,.032,.148);
}
fn bayColour(base:vec3f,load:vec2f)->vec3f{
 let tint=C.biology.z;
 let algal=sat(.66*C.ocean.z+.42*sat(tint));
 let water=mix(base,base*vec3f(1.30,1.12,.61)+vec3f(.013,.015,.0),algal);
 let blue=mix(water,water*vec3f(.62,.78,1.24),sat(-tint));
 let mineral=mix(vec3f(.142,.348,.278),vec3f(.288,.351,.236),sat(tint-1.));
 let sand=vec3f(.39,.342,.211);
 let back=.99*load.x+2.41*load.y;
 let c=(blue+.99*load.x*mineral+2.41*load.y*sand)/(1.+back);
 return mix(c,c*vec3f(.91,.95,.88)+vec3f(.074,.027,.0),sat(tint-1.));
}
