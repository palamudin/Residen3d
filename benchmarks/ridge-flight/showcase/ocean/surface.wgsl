// Original Clearwater cascade fields (Lumaris, MIT). Same periodic sample
// convention, scales and variance as water() in the author CUDA source.
@group(0) @binding(7) var<uniform> oceanSettings:vec4f;
@group(0) @binding(8) var<storage,read> fftSurface:array<vec4f>;
@group(0) @binding(9) var<storage,read> fftFoamA:array<vec4f>;
@group(0) @binding(10) var<storage,read> fftFoamB:array<vec4f>;
@group(0) @binding(11) var<storage,read> fftCaustics:array<vec4f>;

fn waveIndex(p:vec2i,n:i32)->u32{
  let i=(p%vec2i(n)+vec2i(n))%vec2i(n);
  return u32(i.y*n+i.x);
}
fn waveTexel(p:vec2i,n:i32,offset:u32,field:u32)->vec4f{
  let q=waveIndex(p,n)+offset;
  if field==0u { return fftSurface[q]; }
  if field==1u {
    if oceanSettings.y<.5 { return fftFoamA[q]; }
    return fftFoamB[q];
  }
  return fftCaustics[q];
}
fn waveAt(p:vec2f,n:i32,offset:u32,field:u32)->vec4f{
  let i=vec2i(floor(p));let f=fract(p);
  let v0=waveTexel(i,n,offset,field);let v1=waveTexel(i+vec2i(1,0),n,offset,field);
  let v2=waveTexel(i+vec2i(0,1),n,offset,field);let v3=waveTexel(i+vec2i(1,1),n,offset,field);
  return mix(mix(v0,v1,f.x),mix(v2,v3,f.x),f.y);
}
fn oceanWave(p:vec2f,distance:f32)->vec4f{
  let a=waveAt(p*256./4.6,256,0u,0u);
  let b=waveAt(p*256./37.,256,65536u,0u);
  let c=waveAt(p*256./293.,256,131072u,0u);
  let fade=1./(1.+distance*.018);
  let df=distance*.003;
  let gust=1./(1.+df*df);
  let rough=max(0.,a.w-dot(a.yz,a.yz))+.006*(1.-fade)+.022*(1.-gust);
  return vec4f(a.x+b.x+c.x,a.yz*fade+b.yz*gust+c.yz,rough);
}
fn dielectric(cosine:f32)->f32{
  let ci=clamp(cosine,0.,1.);
  let nt=1.3335;
  let ct=sqrt(1.-(1.-ci*ci)/(nt*nt));
  let rs=(ci-nt*ct)/(ci+nt*ct);
  let rp=(nt*ci-ct)/(nt*ci+ct);
  return .5*(rs*rs+rp*rp);
}
fn heightSolve(eye:vec3f,ray:vec3f,flat:f32)->f32{
  var t=flat;
  for(var k=0;k<5;k++){
    let p=eye+ray*t;
    let ht=oceanWave(p.xz,max(t,0.)).x;
    t=mix(t,(ht-eye.y)/min(-.00015,ray.y),.7);
  }
  return t;
}
fn waveFoam(world:vec2f)->vec4f{
  let q=world*512./37.;
  let f=fract(q);
  let a=(1.-f)*(1.-f)*(1.-f)/6.;
  let d=f*f*f/6.;
  let b=(3.*f*f*f-6.*f*f+4.)/6.;
  let c=1.-a-b-d;
  let lo=floor(q)-1.+b/(a+b);
  let hi=floor(q)+1.+d/(c+d);
  return mix(mix(waveAt(lo,512,0u,1u),waveAt(vec2f(hi.x,lo.y),512,0u,1u),c.x+d.x),
    mix(waveAt(vec2f(lo.x,hi.y),512,0u,1u),waveAt(hi,512,0u,1u),c.x+d.x),c.y+d.y);
}
