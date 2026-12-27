const readAhead03:bool=__READ_AHEAD_03__;
struct ReadAhead03 {
 pale:f32, dark:f32, facet:vec2f, mineral:f32, frost:f32
}
fn readAheadCues03(roadUV:vec2f,fx:vec2f,fy:vec2f,origin:f32,wear:f32)->ReadAhead03{
 // Sparse, tilted pebbles with cell-safe placements. The footprint filter
 // compresses contrast before a pebble turns into a subpixel flash.
 let chart=mat2x2f(vec2f(5.625,2.375),vec2f(-2.375,5.625));
 let strip=floor(roadUV.y*.125)*8.;
 let off=chart[1]*(origin+strip);
 let uv=chart*vec2f(roadUV.x,roadUV.y-strip)+fract(off);
 let x=chart*fx;let y=chart*fy;
 let tile=vec2i(floor(uv))+vec2i(floor(off));
 let rnd=bedDice(tile+vec2i(193,-71));
 let xy=fract(uv)-.5-.36*(rnd.xy-.5);
 let ax=normalize(rnd.zw-.5+vec2f(.001,.002));
 let axes=mat2x2f(ax,vec2f(-ax.y,ax.x));
 let q=xy*axes;
 let d=length(q*vec2f(1.,1.27));
 let r=.075+.20*rnd.z*rnd.z+.015*rnd.w;
 let n0=axes*(q*vec2f(1.,1.61)/max(.024,d));
 let footprint=max(.016,.50*(abs(dot(n0,x))+abs(dot(n0,y))));
 let major=max(length(x),length(y));
 let area=1.-smoothstep(.28,2.13,major);
 let chip=smoothstep(-footprint,footprint,r-d)*area*(1.-.81*wear);
 let light=smoothstep(.57,.91,rnd.w);
 let outline=smoothstep(-.064-footprint,footprint,r-d)*(1.-smoothstep(-footprint,footprint,r-d));
 let patches=mat2x2f(vec2f(1.92,.47),vec2f(.18,.34));
 let uvb=patches*vec2f(roadUV.x,roadUV.y+origin);
 let grain=sealedNoise(uvb)-.5;
 let patchFoot=max(length(patches*fx),length(patches*fy));
 let b=1.-smoothstep(.13,1.12,patchFoot);
 let mineral=grain*b;
 let frost=smoothstep(.42,.69,grain+.50-.21*wear)*b;
 // Once a pixel covers several stones lengthwise, carry the average exposed
 // mineral area, never oversized individual glints.
 let resolved=chip*light;
 let aggregate=(1.-area)*frost*.18*(1.-.81*wear);
 return ReadAhead03(resolved+aggregate,outline*area*(1.-.79*wear),n0*chip*(1.-smoothstep(.18,.83,major)),mineral,frost);
}
fn lookAheadFade03(dist:f32,nearColumn:f32)->f32{
 // Keep the contact view, transition softly, and let metre-scale cues
 // outlive stones without a band tied to the cached relief window.
 return smoothstep(1.7,5.2,dist)*(1.-smoothstep(44.,86.,dist))*(1.-.92*nearColumn);
}
