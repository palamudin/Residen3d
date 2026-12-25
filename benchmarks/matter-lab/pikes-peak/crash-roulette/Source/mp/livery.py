from pathlib import Path
import json

def apply(s):
    def edit(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    edit('frame[180]=car.netId||0;', 'frame[180]=(car.netId||0)+16*((car.rrKit??-1)+1);')
    edit('b[180]=a.id;', 'b[180]=a.id+16*((c.rrKit??-1)+1);')
    # Transfer rest coordinates without increasing the 40-byte vertex format.
    # Dented enamel is stored as an 8-bit colour + fractional position per
    # channel, unpacked before interpolation. A stock vertex needs no encoding.
    edit('   posed[o]=pos.x;posed[o+1u]=pos.y;', '''   if(k==11.){
    col=vec3f(2.)+round(col*255.)+.5+vec3f(rest[o],rest[o+1u],rest[o+2u])*.125;
   }
   posed[o]=pos.x;posed[o+1u]=pos.y;''')
    i=s.index('const shader=')+len('const shader=')
    w,n=json.JSONDecoder().raw_decode(s[i:])
    def sub(a,b):
        nonlocal w
        assert w.count(a)==1,(a,w.count(a))
        w=w.replace(a,b)
    sub('fn getWorld(i:WIn)->V{',Path(__file__).with_suffix('.wgsl').read_text()+'\nfn getWorld(i:WIn)->V{')
    sub('  if(i.a.w==10.75){a.w=23.;}', '''  if(i.a.w==10.75){a.w=23.;}
  if(i.a.w==11.){
   let bound=i.a.x>1.;
   let bodyPoint=select(i.p,8.*(fract(i.a.xyz)-.5),bound);
   let col=select(i.a.xyz,(floor(i.a.xyz)-2.)/255.,bound);
   a=select(vec4f(col,11.),vec4f(bodyPoint,11.31+.16*col.x),rrPack()>=0);
  }''')
    sub('select(i.a,v.a,i.a.w>=16.75)','select(i.a,v.a,i.a.w>=16.75||i.a.w==11.)')
    sub('fn carPaint(p:vec3f,n0:vec3f,L:vec3f,srgb:vec3f,k:i32,vis:f32)->vec3f{','''fn carPaint(p:vec3f,n0:vec3f,L:vec3f,ink:vec4f,k:i32,vis:f32)->vec3f{
 let kit=rrPack();
 let vinylBody=kit>=0&&k==11;
 let exposure=clamp((ink.w-11.31)*6.25,0.,1.);
 let srgb=select(ink.xyz,vec3f(exposure,.18*exposure,.083+.147*sat(.82-exposure)),vinylBody);''')
    sub('carPaint(p,n,L,v.a.xyz,kind,flatVis)','carPaint(p,n,L,v.a,kind,flatVis)')
    sub('carPaint(v.p,n,C.sun.xyz,v.a.rgb,k,vis)','carPaint(v.p,n,C.sun.xyz,v.a,k,vis)')
    sub(' if(sunRed&&C.grid.x>1.5){',''' if(vinylBody){
  let enamel=rrVinyl(ink.xyz,kit);
  paint=enamel*exposure*exposure;
  mica=.149*enamel+.0026;
 }else if(sunRed&&C.grid.x>1.5){''')
    sub('   let polish=srgb.r>.79;', '''   if(kit>=0){
    let snow=kit==4||kit==1;
    let metalShade=select(vec3f(.056,.064,.081),vec3f(.97,.982,.997),snow);
    let shell=mix(.07,1.,smoothstep(.19,.7,srgb.r));
    base=select(metalShade*shell,base*vec3f(1.06,1.1,1.22),kit==5);
   }
   let polish=srgb.r>.79;''')
    sub('let paint=vec3f(.012,.014,.018)+vec3f(.34,.007,.003)*top;', 'let paint=vec3f(.012,.014,.018)+select(vec3f(.34,.007,.003),rrVinyl(p,rrPack())*.83,rrPack()>=0)*top;')
    sub('let ink=1.-smoothstep(-span,span,min(min(two,one),min(upper,lower)));', """let slot=i32(C.grid.x)&15;
 let last=select(min(upper,lower),rrNumeral(b,slot-1),slot>1&&rrPack()>=0);
 let ink=1.-smoothstep(-span,span,min(min(two,one),last));""")
    sub('let enamel=rrVinyl(ink.xyz,kit);', """var enamel=rrVinyl(ink.xyz,kit);
  if(ink.y>1.38&&abs(ink.x)<.43){
   let uv=vec2f(ink.x,ink.z+.33)*.56;
   let badge=rrEdge(-decalBox(uv,vec2f(.206,.122),.014));
   enamel=mix(enamel,number218(uv),badge);
  }""")
    s=s[:i]+json.dumps(w,ensure_ascii=False)+s[i+n:]
    edit(' function drawBody(car,cam,sun,view,F,gravel){',Path(__file__).with_name('livery-lite.js').read_text()+'\n function drawBody(car,cam,sun,view,F,gravel){\n  const coat=rrLiteCoat(body.mesh,car.rrKit);')
    edit('   const pigment=cracked?mesh.base:v;',"""   const pigment=cracked?mesh.base:v;
   const col=coat&&v[offset+9]===11?coat:null,index=offset/10*3;
   const gain=col?pigment[offset+6]/230:0;
   const rp=col?col[index]*gain:pigment[offset+6],gp=col?col[index+1]*gain:pigment[offset+7],bp=col?col[index+2]*gain:pigment[offset+8];""")
    for h,t in enumerate('rgb'):
        edit('const '+t+'=pigment[offset+'+str(h+6)+']*light','const '+t+'='+t+'p*light')
    edit("ctx.filter=['none','none','hue-rotate(217deg)'","ctx.filter=rrFilter[other.rrKit]||['none','none','hue-rotate(217deg)'")
    edit('   ctx.drawImage(sprites,index%4*512,','   if(car.rrKit!=null)ctx.filter=rrFilter[car.rrKit];\n   ctx.drawImage(sprites,index%4*512,')
    return s
