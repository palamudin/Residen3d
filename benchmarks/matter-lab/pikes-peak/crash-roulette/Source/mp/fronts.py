"""Carry surface changes outwards from the pickup owner. Keep gameplay on the race clock."""
from pathlib import Path
import json,re

def apply(s):
    def js(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    i=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[i:])
    def edit(a,b):
        nonlocal w
        assert w.count(a)==1,(a,w.count(a))
        w=w.replace(a,b)
    def source(ext):return Path(__file__).with_suffix(ext).read_text()
    edit('corners:array<CornerPose,4>,','''corners:array<CornerPose,4>,
 waveA:vec4f,waveB:vec4f,beforeA:vec4f,beforeB:vec4f,waveData:vec4f,''')
    edit('fn viewNear()',source('.wgsl')+'\nfn viewNear()')
    edit('bank,C.wx.y*.69','bank,select(C.wx.y,C.waveData.w,C.waveA.w>0.)*.69')
    # Local atmospheric glass, surface coat and road material decisions.
    p=w.index('@fragment fn shade(v:V)')
    end=w.index('struct Inst {',p)
    body=w[p:end].replace('C.wx','zone.wx')
    body=body.replace('let uv=v.a.xy;let g=C.up.w;', 'let uv=v.a.xy;let zone=frontAt(p,true);let g=zone.g;')
    body=body.replace('rainNormal(p.xz,wetFoot)','rainNormal(p.xz,wetFoot,zone.wx)')
    body=body.replace('return vec4f(fog(c,dist,ray),reflectionTag(n,kind));','''if(C.waveA.w>0.){
  let rim=select(.27,1.05,kind==1);
  c=crestTint(c,zone,rim);
 }
 return vec4f(fog(c,dist,ray),reflectionTag(n,kind));''')
    w=w[:p]+body+w[end:]
    p=w.index('fn rainNormal(');end=w.index('fn frostTint(',p)
    w=w[:p]+w[p:end].replace('px:f32)','px:f32,wetWX:vec4f)').replace('C.wx','wetWX')+w[w.index('struct Flurry',end):]
    edit('if(C.wx.x>.5&&leaf){color=frostTint(color,','if(leaf){color=treeSkin(color,surface+C.eye.xyz,')
    edit('if(C.wx.x>.5&&!trunk){color=frostTint(color,','if(!trunk){color=treeSkin(color,surf,')
    edit('if(C.wx.x>.5){c=frostTint(c,height*.54+.38,height,vis);}', 'c=treeSkin(c,v.pos,height*.54+.38,height,vis);')
    # Render the leading edge as a column of powder, droplets or mineral sparks.
    # A single extra instanced draw uses the precipitation pipeline and real depth.
    p=w.index('@vertex fn precipitationVS');end=w.index('@fragment fn precipitationFS',p)
    rain=w[p:end].replace('instance_index) id:u32','instance_index) rawID:u32').replace(' let r=f32(id);',''' let id=rawID%32768u;
 let sheet=rawID/32768u;
 let localWX=select(C.wx,select(C.beforeA,C.beforeB,sheet==2u),sheet!=0u);
 let r=f32(id);''').replace('C.wx.','localWX.')
    rain=rain.replace(' if(snow){',''' if(sheet==3u){
  let theta=seed.x*6.283185;
  let radius=C.waveA.w;
  let dust=select(.53,1.,C.wx.w>.45);
  let d=max(0.,radius-(.05+seed.y*seed.y)*min(radius,12.2));
  let up=(.18+seed.z*(2.1+seed.y*4.1))*min(1.,radius*.19)*dust;
  let radial=vec3f(cos(theta),0.,sin(theta));
  let rel=C.waveA.xyz-C.eye.xyz+radial*d+vec3f(0.,up+.23*sin(7.*theta+time*4.),0.);
  let size=(.021+.137*seed.y*seed.y)*dust*(.8+.45*seed.z);
  let axis=radial*(1.6-seed.z)+vec3f(0.,.44,0.);
  let offset=rel+size*(uv.x*C.right.xyz+uv.y*(axis+C.up.xyz));
  let alpha=(.81-.38*seed.y)*(1.-smoothstep(17.,65.,radius))*smoothstep(.9,3.,length(rel));
  let tint=crestInk(C.wx,C.up.w)*1.6+vec3f(.31+.44*seed.y);
  return Flurry(relativeClip(offset),uv,vec4f(tint,-alpha));
 }
 if(snow){''')
    rain=rain.replace('if(z>=hi||z<=lo||dot(rel,C.aim.xyz)<viewNear())','if(z>=hi||z<=lo||dot(rel,C.aim.xyz)<viewNear()||frontAt(rel+C.eye.xyz,false).band!=f32(sheet))')
    rain=rain.replace(' let distance=length(relative);',''' if(frontAt(relative+C.eye.xyz,false).band!=f32(sheet)){return Flurry(vec4f(2.,2.,1.,1.),uv,vec4f(0.));}
 let distance=length(relative);''')
    w=w[:p]+rain+w[end:]
    # Blend only elevation across the boundary. Keep categorical cover indices integral.
    edit('fn coveRand(q:vec2f)', '''fn coverDepth(wx:vec4f)->f32{
 if(wx.x<.5){return 0.;}
 if(wx.x==2.&&wx.y<.006){return .004;}
 if(wx.w>1.){return .15;}
 return vec4f(.0016,.024,.086,.016)[clamp(i32(wx.x)-1,0,3)];
}
fn incomingLift(p:vec3f,x:f32,s:f32)->f32{
 let current=skinLift(x,s);
 if(C.waveA.w<=0.){return current;}
 var h=coverDepth(C.beforeA);
 if(C.waveB.w>0.){h=mix(coverDepth(C.beforeB),h,smoothstep(-1.35,1.35,ringDistance(p,C.waveB)));}
 return mix(h*edgeWeight(x),current,smoothstep(-1.35,1.35,ringDistance(p,C.waveA)));
}
fn coveRand(q:vec2f)''')
    edit('+skinLift(x,s)+lift.x','+incomingLift(base,x,s)+lift.x')
    edit('v.p.y+=lift.x+skinLift(i.a.x,i.a.y);','v.p.y+=lift.x+incomingLift(i.p,i.a.x,i.a.y);')
    # Keep attribution, shader injection markers and all original sources in the kit.
    w=re.sub(r'(?m)^ *//(?! LOOKUP|.*(?:Copyright|MIT|License|SPDX|https?://)).*\n','',w)
    s=s[:i]+json.dumps(w,ensure_ascii=False)+s[i+n:]
    js('  const [m,b]=roadSet[n];r.surface=n;', '''  const driver=r.drivers.find(d=>d.id===r.author)?.c;
  const [m,b]=roadSet[n];
  coating.pulse=r.time>=0&&driver?{key:m*2+Number(b),s:driver.s,x:driver.x}:{reset:true};
  r.surface=n;''')
    js(' const frame=new Float32Array(280),',source('.js')+'\n const updateFronts=liveFronts();\n const frame=new Float32Array(280),')
    js('function sendPeer(a,base,isMirror){','function sendPeer(a,base,isMirror,pulse){')
    js('sendPeer(a,frame,false);if(a.mirror)sendPeer(a,rearFrame,true);','sendPeer(a,frame,false,pulse);if(a.mirror)sendPeer(a,rearFrame,true,pulse);')
    js('  uploadCorners(c,b,dest);',"""  if(pulse||a.hadWave){
   q.writeBuffer(dest,hubOffset+256,pulse??noFront);
  }
  if(!isMirror)a.hadWave=!!pulse?.[3];
  uploadCorners(c,b,dest);""")
    js(' const updateFronts=liveFronts();',' const updateFronts=liveFronts(),noFront=new Float32Array(20);')
    js('uniformBytes=hubOffset+256;', 'uniformBytes=hubOffset+336;')
    js('  if(coating.mode){\n   const weather=frame[177];','''  const pulse=updateFronts(frame,car,cam,gravel,time,dt,p,eye);
  if(pulse){
   q.writeBuffer(constants,hubOffset+256,pulse);
   q.writeBuffer(rearConstants,hubOffset+256,pulse);
  }
  if(coating.mode||pulse?.[3]){
   const weather=pulse?.[3]?pulse[19]:frame[177];''')
    js('   if(coating.mode&&coating.mode!==6&&(gravel||coating.mode!==4)&&!cam.inspect){rainPass.use(pass);pass.draw(6,coating.mode===4?5300:(coating.mode===3||coating.mode===5)?30300:24200);drawCount++}', '''   if(!cam.inspect){
    let linked=false;
    function emit(n,offset){
     if(!linked){rainPass.use(pass);linked=true}
     pass.draw(6,n,0,offset);drawCount++
    }
    if(frame[177]>0)emit(frame[176]===4?5300:frame[176]===3?30300:24200,0);
    if(pulse&&pulse[3]>0){
     for(let b=0;b<2;b++)if(pulse[3+4*b]&&pulse[9+4*b]>0)emit(pulse[8+4*b]===3?30300:24200,32768*(1+b));
     if(pulse[3]<65)emit(1630,98304)
    }
   }''')
    return s
