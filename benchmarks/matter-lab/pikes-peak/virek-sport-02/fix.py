"""Sport 02: material dispatch by authored material identity, no HT24 overlays.
Apply only to verified Sport 01 standalones (9498e6e0)."""
import base64,hashlib,json,pathlib,re,sys
root=pathlib.Path(__file__).resolve().parent
source=pathlib.Path(sys.argv[1]); dest=pathlib.Path(sys.argv[2])
s=source.read_text()
known={'Pikes-Peak-Sport.html':'23ae6342b7e41df01e401a96de55e7e92c378c8080239b5c232e107e98c0c3d1','Crash-Roulette-Sport.html':'584f3ba2f5a7f54178cece383786c47583218ea0f6ab306f56402c006e8725d5'}
# Exact original text bytes. HTML only has LF.
assert hashlib.sha256(source.read_bytes()).hexdigest() in known.values(),'Sport 01 version mismatch'
def rep(a,b,n=1):
 global s
 assert s.count(a)==n,(a[:120],s.count(a),n)
 s=s.replace(a,b)
blob=base64.b64encode((root/'sport-car.bin.gz').read_bytes()).decode()
s,n=re.subn(r'("car":")[A-Za-z0-9+/=]+(")',lambda m:m[1]+blob+m[2],s,count=1);assert n==1
# Extended tags are an explicit non-wheel material class. They do not alter
# positions, pose bindings, indices or fracture groups.
rep('tri(a,b,c,col,tag&7,tag>>3,meshId);','tri(a,b,c,col,tag>=64?tag:tag&7,tag>=64?0:tag>>3,meshId);')
rep('const key=mat+8*w+(Math.round(col[0]*255)<<6)+(Math.round(col[1]*255)<<14)+(Math.round(col[2]*255)<<22);',
    'const key=mat+8*w+256*Math.round(col[0]*255)+65536*Math.round(col[1]*255)+16777216*Math.round(col[2]*255);')
rep('rest[o+9]=10+mat+8*w+(m===97?.125:0);',
    'rest[o+9]=mat>=64?50+mat-64:10+mat+8*w+(m===97?.125:0);')
# Obsolete number placard injected by an old face color threshold.
a=s.index('  if(runningGear&&mat===0&&(m===337||m===339)');b=s.index('  if(v.travel!==undefined)',a)
s=s[:a]+s[b:]
rep(' let columnFace=0;\n','')
a=s.index('  if(part===89){');b=s.index('  if(mask){',a)
s=s[:a]+'''  if(part===89){
   // All and only authored steering assembly triangles turn together.
   for(const v of [i,j,k])rest[v*10+9]=Math.floor(rest[v*10+9])+.25;
  }
'''+s[b:]
# The transparent cover draw owns actual lens and instrument geometry,
# not the old coordinate-based faux glass on unrelated surfaces.
a=s.index(' const panes=[];',s.index('async function createGpuBody'))
b=s.index(' const changes=',a)
s=s[:a]+''' const panes=[],optics=[];
 for(let i=0;i<indices.length;i+=3){
  const v=indices[i],mesh=data[source[v]*16+3],tag=Math.floor(base[v*10+9]);
  if(mesh>=90&&mesh<=97)panes.push(indices[i],indices[i+1],indices[i+2]);
  else if(tag>=52&&tag<=54)optics.push(indices[i],indices[i+1],indices[i+2])
 }
 const opticalIndex=create(optics.length*4,U.INDEX,new Uint32Array(optics));
 const overlay=new Uint32Array(optics.length+panes.length);overlay.set(optics);overlay.set(panes,optics.length);
 const glazing=create(overlay.byteLength,U.INDEX,overlay);
'''+s[b:]
rep('  panes(pass){\n   pass.setVertexBuffer(1,rest);\n   pass.setVertexBuffer(0,active);pass.setIndexBuffer(glazing,\'uint32\');pass.drawIndexed(panes.length)\n  },',
'''  panes(pass,cabin=false,peer=null){
   pass.setVertexBuffer(1,rest);
   pass.setVertexBuffer(0,peer?peer.geometry:active);
   pass.setIndexBuffer(cabin?glazing:opticalIndex,'uint32');
   pass.drawIndexed(cabin?overlay.length:optics.length)
  },''')
rep('  if(rigCam.inCar&&(damagedGlass||frame[148]>.5)){glass.use(pass);vehicle.panes(pass);drawCount++}',
'''  // Covers are drawn after opaque geometry with no depth write, including
  // the physical instrument lenses. Only cockpit needs the window film.
  if(!cam.section&&!cam.rear&&(cam.drone||cam.inspect||cam.mode!==2)){
   glass.use(pass);vehicle.panes(pass,rigCam.inCar);drawCount++
  }
  for(const peer of peers)if(peer.main&&peer.detail){
   glass.use(pass,-1,peer);vehicle.panes(pass,false,peer);drawCount++
  }''')
# Replace the embedded shader with a material-driven one. All other shaders,
# scene, road and physics code are unchanged.
m=re.search(r'const shader=("(?:[^"\\]|\\.)*");',s);assert m
wg=json.loads(m.group(1))
def wr(a,b,n=1):
 global wg
 assert wg.count(a)==n,(a[:100],wg.count(a),n)
 wg=wg.replace(a,b)
wr('if(a.w==16.25){','if(fract(a.w)==.25&&(a.w<18.||(a.w>=50.&&a.w<64.))){')
wr('let tag=i32(a.w)-10;','''// 50..59 are Sport-only material classes, never wheel indices.
if(a.w>=50.&&a.w<64.){
 a.w=floor(a.w);
 let basis=mat3x3f(C.bx.xyz,C.by.xyz,C.bz.xyz);
 let local=basis*p;
 return V(relativeClip((C.body.xyz-C.eye.xyz)+local),C.body.xyz+local,basis*n,a);
}
let tag=i32(a.w)-10;''')
wr('if(round(i.a.w)==12.){return vec4f(0.,0.,-1.,1.);}', 'if(round(i.a.w)==12.||(i.a.w>=52.&&i.a.w<55.)||floor(i.a.w)==59.){return vec4f(0.,0.,-1.,1.);}')
wr('fn carPaint(p:vec3f,n0:vec3f,L:vec3f,ink:vec4f,k:i32,vis:f32)->vec3f{\nlet kit=rrPack();',
'''fn carPaint(p:vec3f,n0:vec3f,L:vec3f,ink:vec4f,kind:i32,vis:f32)->vec3f{
let k=select(kind,select(16,13,kind==51),kind>=50&&kind<=59);
let kit=rrPack();''')
wr('let sunRed=k==11&&srgb.x>srgb.y*1.5;', 'let sunRed=k==11; // paint identity, not RGB heuristic')
# Remove old procedural screw/scuff texture applied to any newly authored
# underbody material, and the fake back-window demister (the blend has one).
a=wg.index('if(k==16&&chassis.y<.35&&dot(n,C.by.xyz)<-.51){');b=wg.index('let refPower=',a);wg=wg[:a]+wg[b:]
a=wg.index('if(chassis.z< -1.26&&abs(chassis.x)<.57){');b=wg.index('\n}\n}',a);wg=wg[:a]+wg[b+3:] # retain the enclosing coated brace
wr('if(k==15){c+=vec3f(.77,.76,.69);}\nreturn c;}','''if(k==15){c+=srgb*srgb*.77;}
if(kind==50||kind==55||kind==58){c+=srgb*srgb*select(.38,1.35,kind==55);}
if((kind==56||kind==57)&&srgb.r>srgb.g*1.35&&srgb.g>.15){c+=srgb*srgb*.7;}
return c;}''') if 'if(k==15){c+=vec3f(.77,.76,.69);}\nreturn c;}' in wg else wr('if(k==15){c+=vec3f(.77,.76,.69);}\nreturn c;\n}', '''if(k==15){c+=srgb*srgb*.77;}
if(kind==50||kind==55||kind==58){c+=srgb*srgb*select(.38,1.35,kind==55);}
if((kind==56||kind==57)&&srgb.r>srgb.g*1.35&&srgb.g>.15){c+=srgb*srgb*.7;}
return c;
}''')
wr('if(kind>=10){\nvar code=reflectionTag(n,kind);','if(kind>=10){\nif((kind>=52&&kind<=54)||kind==59){discard;}\nvar code=reflectionTag(n,kind);')
# Animate authored tachometer/speedometer needles in their own planes.
# The model's scales are 0..8,000 rpm and 0..260 km/h, span ±132°.
wr('''@vertex fn cabinVS(i:WIn,@location(3) restLocal:vec3f)->CockpitV{
let v=getWorld(i);
return CockpitV(v.clip,v.p,v.n,select(i.a,v.a,i.a.w>=16.75||i.a.w==11.),restLocal);
}''','''fn sportNeedleRotate(q:vec3f,axis:vec3f,a:f32)->vec3f{
 return q*cos(a)+cross(axis,q)*sin(a)+axis*dot(axis,q)*(1.-cos(a));
}
@vertex fn cabinVS(i:WIn,@location(3) restLocal:vec3f)->CockpitV{
 var j=i;
 let kind=i32(floor(i.a.w));
 if(kind==56||kind==57){
  let tach=kind==56;
  let amount=select(sat(abs(C.extra.y)*3.6/260.),sat(C.bx.w/8000.),tach);
  let axis=normalize(vec3f(0.,.215,-.9766));
  let pivot=vec3f(select(-.304,-.456,tach),.869,.50442071);
  let restAngle=select(-60.975,-51.036,tach);
  let angle=(-132.+264.*amount-restAngle)*.01745329252;
  // Retain the locally deformed gauge pose rather than rotating the old world-space overlay.
  j.p=pivot+sportNeedleRotate(restLocal-pivot,axis,angle)+(i.p-restLocal);
  j.n=sportNeedleRotate(i.n,axis,angle);
 }
 let v=getWorld(j);
 return CockpitV(v.clip,v.p,v.n,select(i.a,v.a,i.a.w>=16.75||i.a.w==11.),restLocal);
}''')
a=wg.index('fn cabinFinish(');b=wg.index('@group(0) @binding(22) var fissures',a)
wg=wg[:a]+'''// Authored colour and class only. No position-based rings, overlays,
// faux logos, piping, stitching, carbon strip or projected instrument faces.
fn cabinFinish(v:CockpitV,sight:vec3f,n:vec3f,vis:f32,k:i32)->vec3f{
 let B=mat3x3f(C.bx.xyz,C.by.xyz,C.bz.xyz);
 let localN=transpose(B)*n;
 let r=transpose(B)*reflect(-sight,n);
 let col=clamp(v.a.rgb,vec3f(0.),vec3f(1.));
 let metal=select(0.,.65,k==13);
 let bright=k==55;
 let needle=k==56||k==57;
 let emitter=k==50||bright||(needle&&col.r>1.35*col.g&&col.g>.15);
 let dielectric=pow(col,vec3f(2.16));
 let ambient=vec3f(.56,.728,.96)*(.28+.47*smoothstep(-.46,1.,localN.y)+.16*abs(localN.x))
  +vec3f(.086,.067,.056);
 let direct=sat(dot(n,C.sun.xyz))*vis;
 let graze=pow(1.-sat(dot(n,sight)),3.);
 let halfV=sat(dot(n,normalize(sight+C.sun.xyz)));
 let reveal=max(smoothstep(.14,.62,r.z)*(1.-smoothstep(.08,.52,abs(r.y-.185))),
  smoothstep(.34,.83,abs(r.x))*(1.-smoothstep(.09,.46,abs(r.y-.085))));
 let spec=(.022+.29*metal+.13*graze)*(ambient*reveal+C.beam.rgb*pow(halfV,34.+132.*metal)*direct);
 let emission=select(vec3f(0.),dielectric*select(.38,1.35,bright),emitter);
 return dielectric*(ambient+direct*C.beam.rgb*.82)+spec+emission;
}

@fragment fn cabinFS(v:CockpitV)->@location(0)vec4f{
 let p=v.local;
 let k=i32(round(v.a.w));
 let sight=normalize(C.eye.xyz-v.p);
 let n=normalize(v.n)*select(-1.,1.,dot(v.n,sight)>0.);
 if(k==12||(k>=52&&k<=54)||k==59){discard;}
 // Exactly the actual authored mirror surfaces, not all silver surfaces above a height.
 if(k==51){
  let left=p.x<-.7;let right=p.x>.7;
  let lo=select(select(-.11954908,.8606119,right),-1.0457743,left);
  let hi=select(select(.10714087,1.0388014,right),-.8521934,left);
  let bottom=select(1.1993014,.9735966,left||right);
  let top=select(1.2632939,1.089086,left||right);
  let uv=clamp(vec2f(1.-(p.x-lo)/(hi-lo),1.-(p.y-bottom)/(top-bottom)),vec2f(0.),vec2f(1.));
  let reflection=textureSampleLevel(rearView,clampSam,uv,0.).rgb;
  return vec4f(.005+reflection*vec3f(.61,.704,.741),-1.);
 }
 let vis=light(v.p,n);
 if(k==58){
  // Only the actual 31 mm authored trip screen can display live digits.
  let p=1000.*vec2f(v.local.x+.38,v.local.y-.87285);
  var signal=vec3f(0.);
  let speed=clamp(i32(round(abs(C.extra.y)*3.6)),0,999);
  let count=1+i32(speed>=10)+i32(speed>=100);
  for(var i=0;i<3;i++){
   if(i>=count){break;}
   let dx=(f32(i)-.5*f32(count-1))*8.0;
   let g=vec2f((p.x-dx)/6.5,p.y/7.8);
   let scale=array<i32,3>(1,10,100)[count-i-1];
   if(abs(g.x)<.68&&abs(g.y)<1.05){signal+=vec3f(.78,.90,1.)*digitLamp(g,speed/scale%10);}
  }
  let gear=i32(C.beam.w);
  let xy=vec2f(p.x,p.y-15.5)/3.5;
  if(abs(xy.x)<.8&&abs(xy.y)<1.1){
   var mask=0.;
   if(gear==0){
    let d=min(min(lineDist(xy,vec2f(-.5,-.85),vec2f(-.5,.85)),lineDist(xy,vec2f(.5,-.85),vec2f(.5,.85))),
     lineDist(xy,vec2f(-.5,.85),vec2f(.5,-.85)));
    mask=1.-smoothstep(.08,.16,d);
   }else{mask=digitLamp(xy,clamp(gear,-1,9));}
   signal+=vec3f(.22,.70,.95)*mask;
  }
  return vec4f(cabinFinish(v,sight,n,vis,50)+signal,-1.);
 }
 if(k==10||k==13||k==16||k==50||k==55||k==56||k==57){
  return vec4f(cabinFinish(v,sight,n,vis,k),-1.);
 }
 return vec4f(carPaint(v.p,n,C.sun.xyz,v.a,k,vis),-reflectionTag(n,k));
}

'''+wg[b:]
# Physically plausible light tint at the modeled pane. No fake HT24
# dashboard reflection, roof frit, perforated sunshade or circular wipe mask.
a=wg.index('let p=v.local;',wg.index('@fragment fn crackFS('));b=wg.index('if(v.a.x<=1.01){',a)
wg=wg[:a]+'''let k=i32(round(v.a.w));
let ray=normalize(v.p-C.eye.xyz);
let n=normalize(v.n);
let f=.04+.96*pow(1.-sat(abs(dot(n,ray))),5.);
let glint=pow(sat(dot(ray,C.sun.xyz)),16.);
if(k>=52&&k<=54){
 let opacity=clamp(.016+.19*f+.025*glint,.016,.23);
 let tint=select(vec3f(.54,.66,.81),vec3f(.35,.035,.024),k==54);
 return vec4f(tint*(.22+.56*f)+C.beam.rgb*.15*glint,opacity);
}
let a=select(0.,clamp(.02+.16*f+.065*glint,.0,.27),C.tune.x>.5);
let film=vec3f(.035,.054,.072)+C.beam.rgb*.12*glint;
'''+wg[b:]
# Diagnostic dead code removed completely so future porting can't revive it accidentally.
a=wg.index('fn dialFace(');b=wg.index('fn reflectionTag(',a);wg=wg[:a]+wg[b:]
# The old coordinate-driven navigation graphic was the only cabin consumer
# of the road spine; auto-layout must not receive its now-unused binding.
rep("make('cabinVS','cabinFS',geo,'shade',[0,1,2,5,6,7,12,13,15,21,22,23,28,55,56])","make('cabinVS','cabinFS',geo,'shade',[0,1,2,5,6,7,12,13,21,22,23,28,55,56])")
# The shader is one JS string; replace just that literal.
s=s[:m.start(1)]+json.dumps(wg,ensure_ascii=False)+s[m.end(1):]
# Lite uses the same authored vehicle, no old 2D cockpit illustration.
a=s.index('function makeLiteCockpit(){');b=s.index('async function makeLite(',a);s=s[:a]+s[b:]
rep(' let cockpit;\n','')
rep('''  }else if(inside){
   cockpit??=makeLiteCockpit();
   cockpit(ctx,W,H,car,cam,dot3(sunDir,right),dot3(sunDir,aim));
''','''  }else if(inside){
   loadBody();
   if(body){body.mesh.update(car,{p,x:axis,y:up,f});drawBody(car,cam,sunDir,view,F,gravel)}
''')
rep('const number=(v[i+9]-10)>>3;','''const tag=v[i+9],kind=Math.floor(tag);
   const number=tag>=50?0:(tag-10)>>3;
   if(number===0&&(tag<18||tag>=50)&&tag%1===.25){
    const axis=[0,.29847577,-.95441718],hub=[-.38,.871,.292],angle=steeringRotation(car);
    const q=Vadd(hub,turnPiece(Vsub([a,b,c],hub),axis,angle));
    [a,b,c]=q;[nx,ny,nz]=turnPiece([nx,ny,nz],axis,angle)
   }else if(kind===56||kind===57){
    const tach=kind===56,amount=lim(tach?car.rpm/8000:Math.abs(car.speed)*3.6/260),pivot=[tach?-.456:-.304,.869,.50442071],axis=[0,.215,-.9766];
    const angle=(-132+264*amount-(tach?-51.036:-60.975))*Math.PI/180;
    const rest=[mesh.base[i],mesh.base[i+1],mesh.base[i+2]],q=Vadd(Vadd(pivot,turnPiece(Vsub(rest,pivot),axis,angle)),Vsub([a,b,c],rest));
    [a,b,c]=q;[nx,ny,nz]=turnPiece([nx,ny,nz],axis,angle)
   }''')
rep('const m=(v[offset+9]-10)&7,cracked=m===2&&v[offset+6]>1;',
'''const tag=Math.floor(v[offset+9]),m=tag>=50?tag:(tag-10)&7,cracked=m===2&&v[offset+6]>1;
   const inside=cam.mode===7&&!cam.rear;
   if(m>=52&&m<=54||m===59||inside&&m===2&&!cracked)return;''')
rep('''     depth[o]=z;
     // The skin supplies changed normals''','''     // The skin supplies changed normals''')
rep('''     const ice=cracked&&atlas?fractureSample((xA+u*xB+t*xC)*512/z-.5,(yA+u*yB+t*yC)*512/z-.5):0;
     const glow=m===5?115:m===4?102+125*car.brake:0;
     const r=rp*light+spec+env*.65+glow+ice*(warm?202:169);
     const g=gp*light*(warm?.87:1)+spec+env*.83+(m===5?glow:0)+ice*202;
     const b=bp*light*(warm?.76:1)+spec+env+(m===5?glow:0)+ice*(warm?179:223);
''','''     const ice=cracked&&atlas?fractureSample((xA+u*xB+t*xC)*512/z-.5,(yA+u*yB+t*yC)*512/z-.5):0;
     if(inside&&m===2&&ice<.025)continue;
     depth[o]=z;
     if(inside&&m===2){rgba[o]=Math.round(255*lim(ice))<<24|0x00dcd8ce;continue}
     const glow=m===5?115:m===4?102+125*car.brake:0;
     const authored=m===50||m===58?58:m===55?132:(m===56||m===57)&&rp>1.35*gp&&gp>.15?85:0;
     const r=rp*(light+authored)+spec+env*.65+glow+ice*(warm?202:169);
     const g=gp*(light+authored)*(warm?.87:1)+spec+env*.83+(m===5?glow:0)+ice*202;
     const b=bp*(light+authored)*(warm?.76:1)+spec+env+(m===5?glow:0)+ice*(warm?179:223);
''')
# Retain old Balanced-rate units and migrate any previously selected keyboard
# percentage by 0.8 ONCE. 90% becomes 72%; preserve gamepad, steering lock,
# release curve, physics and AI. Expand the lower bound to cover old 50%.
rep('>90%</output><input type="range" id="rrTurn43" min="50" max="150" step="1" value="90"', '>72%</output><input type="range" id="rrTurn43" min="40" max="150" step="1" value="72"')
rep('>90%</output><input type="range" id="keyRamp40" min="50" max="150" step="1" value="90"', '>72%</output><input type="range" id="keyRamp40" min="40" max="150" step="1" value="72"')
rep('constructor(){this.keyRamp40=200;', 'constructor(){this.keyRamp40=20000/72;')
rep('t>=20000/150&&t<=400?t:200','t>=20000/150&&t<=500?t:20000/72')
rep('u>=20000/150&&u<=400?u:200','u>=20000/150&&u<=500?u:20000/72')
rep('const value=Math.max(50,Math.min(150,Math.round(+turn40.value)||90));','const value=Math.max(40,Math.min(150,Math.round(+turn40.value)||72));')
rep("localStorage.setItem('peak-key-rate',String(value))","localStorage.setItem('peak-key-rate-sport2',String(value))")
rep('''   const stored=localStorage.getItem('peak-key-rate');
   const old=localStorage.getItem('peak-key-turn');
   if(stored!==null&&/^\\d+$/.test(stored)&&+stored>=50&&+stored<=150)turn40.value=stored;
   else if(['150','200','280'].includes(old))turn40.value=Math.round(18000/+old);
 }catch{}
 setKeyboardRate();''','''   const stored=localStorage.getItem('peak-key-rate-sport2');
   const previous=localStorage.getItem('peak-key-rate');
   const old=localStorage.getItem('peak-key-turn');
   if(stored!==null&&/^\\d+$/.test(stored)&&+stored>=40&&+stored<=150)turn40.value=stored;
   else{
    if(previous!==null&&/^\\d+$/.test(previous)&&+previous>=50&&+previous<=150)turn40.value=Math.round(+previous*.8);
    else if(['150','200','280'].includes(old))turn40.value=Math.round(Math.round(18000/+old)*.8);
    localStorage.setItem('peak-key-rate-sport2',String(turn40.value))
   }
 }catch{}
 setKeyboardRate();''')
s=s.replace('pikes08-upper-gears-sport:','pikes08-upper-gears-sport2:').replace("peakLink('upper-gears-sport:","peakLink('upper-gears-sport2:").replace('crash-roulette-arcade35-upper-gears-sport:','crash-roulette-arcade35-upper-gears-sport2:')
dest.write_text(s);print(dest,len(s))
(root/'shader.wgsl').write_text(wg)
