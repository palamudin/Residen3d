# Coarse strips, the close mesh and the paint layer all use the signed
# pressure texture. A tyre can expose the asphalt but cannot excavate it.
def sealedMudShader(html):
    j=html.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(html[j:])
    def edit(before,after):
        nonlocal w
        assert w.count(before)==1, ('sealed mud',before[:72],w.count(before))
        w=w.replace(before,after)

    edit('fn skinLift(x:f32,s:f32)->f32{','''// Same road coordinates and integer hash as the suspension contact.
fn sealedHash(i:vec2i)->f32{
 let q=bitcast<vec2u>(i);
 var h=(q.x*1597334677u)^(q.y*3812015801u);
 h=(h^(h>>16u))*2246822519u;
 return f32(h^(h>>13u))*(1./4294967296.);
}
fn sealedNoise(p:vec2f)->f32{
 let i=vec2i(floor(p));let f=fract(p);let t=f*f*(3.-2.*f);
 return mix(mix(sealedHash(i),sealedHash(i+vec2i(1,0)),t.x),
            mix(sealedHash(i+vec2i(0,1)),sealedHash(i+vec2i(1,1)),t.x),t.y);
}
fn sealedPool(x:f32,s:f32)->f32{
 return smoothstep(.24,.81,.66*sealedNoise(vec2f(.63*x,.33*s))+.34*sealedNoise(vec2f(1.82*x,.93*s)));
}
fn sealedDepth(x:f32,pool:f32)->f32{
 return .002+.013*pool+.004*smoothstep(3.6,5.3,abs(x));
}
fn sealedLift(x:f32,cut:f32,depth:f32)->f32{
 return (1.-smoothstep(5.45,5.95,abs(x)))*depth-max(0.,cut)*(depth-.00045)+max(0.,-cut)*.031;
}
// Sediment opacity, free water, wet film and squeezed bank. Clay stays
// in the pores of the exposed paint even after a full-width sweep.
fn sealedFilm(x:f32,pool:f32,h:f32,stroke:f32,eddies:f32,grain:f32)->vec4f{
 let road=1.-smoothstep(5.45,5.95,abs(x));
 let ridge=smoothstep(.012,.32,-stroke);
 let sweep=sat(stroke);
 let veil=(eddies-.5)*.0026+(grain-.5)*.0014;
 let mass=smoothstep(.0006,.0093,h+veil);
 let hide=sat(.16+.82*mass+.11*ridge-.092*sweep)*road;
 let lens=smoothstep(.49,.86,pool+38.*veil+.17*sweep)*(1.-ridge)*road;
 let wet=sat(.44+.25*pool+.36*lens+.13*sweep-.29*ridge)*road;
 return vec4f(hide,lens,wet,ridge);
}
fn skinLift(x:f32,s:f32)->f32{''')
    edit(' let cut=skinSample(x,s);',''' let cut=skinSample(x,s);
 if(C.wx.x==4.&&C.up.w<.5){return sealedLift(x,cut,sealedDepth(x,sealedPool(x,s)));}''')

    edit('  var stroke=0.;var ledge=0.;var high=0.;','''  var stroke=0.;var ledge=0.;var high=0.;
  let sealedMud=mud&&driving&&g<.5;
  var silt=vec4f(0.);''')
    edit('   if(mud){\n    let clay=mix(','''   if(sealedMud){
    let x=acrossRoad;
    let pool=sealedPool(x,station);
    let depth=sealedDepth(x,pool);
    let height=sealedLift(x,stroke,depth);
    let roadSpan=max(length(dx),length(dy));
    // Short, broken streaks in the direction of travel. Integrate them
    // away before subpixel threads begin to shimmer at a grazing angle.
    let fine=1.-smoothstep(.008,.057,roadSpan);
    let strand=noise(vec2f(x*17.+1.72*marbling,station*.91+.84*grains));
    let eddies=noise(vec2f(3.1*x,station*1.59)+marbling*.78);
    let drag=mix(eddies,strand,.72*sat(1.9*abs(stroke))*fine);
    let crumb=.55*grains+.45*mix(.5,fleck,fine);
    silt=sealedFilm(x,pool,height,stroke,drag,crumb);
    let wash=sat(stroke);
    let ridge=silt.w;
    // Keep the asphalt, seam and paint shaded underneath. Across a
    // track the milky suspension darkens where aggregate shows through.
    let ochre=sat(.28+.59*marbling+.35*(drag-.5)+.36*(crumb-.5)-.23*pool);
    let deposit=mix(vec3f(.058,.029,.018),vec3f(.273,.144,.071),ochre);
    let clay=deposit*(.93+.21*ridge+.24*(crumb-.5)-.15*silt.y);
    base=mix(base*(1.-.11*wash),clay,silt.x);
    base+=vec3f(.022,.013,.006)*ridge*drag;
    // Convert pressure differences across 10 cm and 16.67 cm into a
    // banked surface gradient. Only displaced material builds a lip.
    let rise=mix(depth-.00045,.031,smoothstep(-.09,.05,-stroke));
    let bank=(axis*slopeX+.6*tangent*slopeS)*(10.*rise);
    let flecks=(axis*(m.g-.5)+tangent*(m.b-.5))*(.07+.29*ridge)*detailFade;
    let gloss=mix(n,normalize(v.n),silt.x*(.58+.32*silt.y));
    n=normalize(gloss+bank+flecks*silt.x);
    let edgelight=sat(dot(bank,L));
    let shadow=sat(-dot(bank,L));
    ao*=1.-.16*ledge-.25*shadow;
    base*=1.+.19*edgelight;
    reflected*=1.-.84*silt.x;
    sparkle*=1.-.78*silt.x;
   }else if(mud){
    let clay=mix(''')
    edit('   ao*=1.-.26*sat(stroke)-.13*ledge;', '   if(!sealedMud){ao*=1.-.26*sat(stroke)-.13*ledge;}')
    edit('  let water=top*C.wx.z*sat(.6+.78*well+trapped);\n  let pooled=smoothstep(.57,.82,well+trapped)*water*select(.24,1.,driving);','''  var water=top*C.wx.z*sat(.6+.78*well+trapped);
  var pooled=smoothstep(.57,.82,well+trapped)*water*select(.24,1.,driving);
  if(sealedMud){
   water=top*C.wx.z*silt.z;
   pooled=silt.y*water;
  }''')
    return html[:j]+json.dumps(w,separators=(',',':'),ensure_ascii=False)+html[j+n:]
s=sealedMudShader(s)
