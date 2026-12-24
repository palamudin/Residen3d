// Original STING Counterflow 15.1 source/spectrum.js. Separate lobes carry both wave directions.
function mlaskaSpectrum(wind){
// World v4 Last, spectrum generator adapted to 128^2 and local TMA depth.
const TAU=2*Math.PI,N=128,CASC=[600,85,12,2.1,.37],NC=5,BANDN=128
const clamp=(a,b,c)=>Math.min(c,Math.max(a,b)),sstep=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const state={wind,windDir:68,fetch:18,peak:1,spread:10,gamma:3.3,blend:.9,swelly:.15,swellDir:275,swellT:9,dS:4,dM:8,dO:8}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const specData = new Float32Array(NC * N * N * 4), xi = new Float32Array(N * N * 2), amp = new Float32Array(N * N * 2), SEAINFO = { Hs: 0, Tp: 0, sigma: CASC.map(() => 0), varc: CASC.map(() => 0) };
const lgamma = (x) => (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(TAU) + 1 / (12 * x) - 1 / (360 * x ** 3);
function buildSpectrum() {
  const g = 9.81, U = Math.max(state.wind, 0.5), F = Math.min(state.fetch * 1000, 21500 * U * U / g) /* (no sea grows past fully developed: the fetch stops counting at g F / U^2 = 2.15e4, where JONSWAP's peak meets Pierson-Moskowitz's) */, jA = 0.076 * Math.pow(U * U / (F * g), 0.22), wp = 22 * Math.pow(g * g / (U * F), 1 / 3) / Math.sqrt(state.peak);
  const wa = state.windDir * Math.PI / 180, wdx = Math.cos(wa), wdz = Math.sin(wa), sa = state.swellDir * Math.PI / 180, sdx = Math.cos(sa), sdz = Math.sin(sa);
  const wS = TAU / state.swellT, swK = wS * wS / g, swVar = 0 /* the swell is the field's (below), not the FFT's */, swS = 20, swN = Math.exp(lgamma(swS + 1) - lgamma(swS + 0.5)) / (2 * Math.sqrt(Math.PI));
  const jG = state.gamma, blend = state.blend, swl2 = state.swelly * state.swelly, sprK = state.spread / 10, fade2 = 0.0058 * 0.0058, wMax = Math.PI * 60;
  const R = rng(1234), gauss = () => Math.sqrt(-Math.log(1 - R() * 0.999999)) * Math.cos(TAU * R()); // (a normal of variance 1/2: E|xi|^2 = 1)
  let variance = 0, lo = 0, vprev = 0; const tmaD = [state.dS, state.dM, state.dO], tma = tmaD.map(() => CASC.map(() => 0)), cBase = [];
  for (let c = 0; c < NC; c++) { const L = CASC[c], dk = TAU / L, hi = 0.9 * Math.PI * BANDN / L; let sv = 0;
    for (let y = 0; y < N; y++) { const kz = (y < N / 2 ? y : y - N) * dk; for (let x = 0; x < N; x++) { const kx = (x < N / 2 ? x : x - N) * dk, kl = Math.hypot(kx, kz), o = (y * N + x) * 2; let ap = 0, am = 0;
      if (kl >= lo && kl < hi && kl > 0) { const cphi = (kx * wdx + kz * wdz) / kl;
        const kd = Math.min(kl * 400, 20), th = Math.tanh(kd), w = Math.sqrt(kl * g * th), ch = Math.cosh(kd), dwdk = g * (kd / (ch * ch) + th) / (2 * w);
        const sg = w <= wp ? 0.07 : 0.09, rr = Math.exp(-((w - wp) ** 2) / (2 * sg * sg * wp * wp)), Sw = jA * g * g / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(jG, rr);
        const ra = w / wp, sJ = Math.max(0.01, ((w > wp ? 9.77 * ra ** -2.5 : 6.97 * ra ** 5) + 16 * Math.tanh(Math.min(ra, 20)) * swl2) * sprK), s2 = sJ * sJ, s3 = s2 * sJ, s4 = s3 * sJ;
        const nF = sJ < 5 ? -0.000564 * s4 + 0.00776 * s3 - 0.044 * s2 + 0.192 * sJ + 0.163 : -4.8e-8 * s4 + 1.07e-5 * s3 - 9.53e-4 * s2 + 0.059 * sJ + 0.393;
        const broad = cphi * cphi / Math.PI, Dj = (sgn) => broad * (1 - blend) + nF * Math.pow(Math.max((1 + cphi * sgn) * 0.5, 0), sJ) * blend, Dp = Dj(1), Dm = Dj(-1);
        const psi = Sw * Math.abs(dwdk) / kl * Math.exp(-kl * kl * fade2) * 0.5 * (Dp + Dm),
          /* (Dp and Dm each integrate to 1 round the compass: half each, so the sea's variance is the spectrum's. It was 4: eight times the energy) */ fw = Dp / Math.max(Dp + Dm, 1e-12);
        const cs = clamp((kx * sdx + kz * sdz) / kl, -1, 1), sgk = Math.max(swK * 0.08, dk), d2 = (kl - swK) / sgk, sw = swVar > 0 ? swVar * Math.exp(-0.5 * d2 * d2) / (sgk * 2.50662827) * swN * Math.pow(Math.max(cs * 0.5 + 0.5, 0), swS) / kl : 0;
        ap = dk * Math.sqrt(Math.max(psi * fw + sw, 0)); am = dk * Math.sqrt(Math.max(psi * (1 - fw), 0));
        const wc = Math.sqrt(g * kl + 7.28e-5 * kl ** 3), fd = 1 - sstep(0.7 * wMax, wMax, wc), e = (ap * ap + am * am) * fd * fd; variance += e; sv += kl * kl * e;
        for (let d = 0; d < 3; d++) { const wh = w * Math.sqrt(tmaD[d] / g); tma[d][c] += e * (wh <= 1 ? 0.5 * wh * wh : wh <= 2 ? 1 - 0.5 * (2 - wh) ** 2 : 1); } }
      xi[o] = gauss(); xi[o + 1] = gauss(); amp[o] = ap; amp[o + 1] = am; } }
    // per wave vector: xi(k) times the wave along it, conj(xi(-k)) times the wave against it
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 2, m = (((N - y) % N) * N + ((N - x) % N)) * 2, q = ((c * N + y) * N + x) * 4;
      specData[q] = xi[o] * amp[o]; specData[q + 1] = xi[o + 1] * amp[o]; specData[q + 2] = xi[m] * amp[o + 1]; specData[q + 3] = -xi[m + 1] * amp[o + 1]; }
    SEAINFO.sigma[c] = sv; SEAINFO.varc[c] = variance - vprev; for (let d = 0; d < 3; d++) tma[d][c] = Math.sqrt(tma[d][c] / Math.max(variance - vprev, 1e-30)) || 1; vprev = variance; lo = hi; }
  // The short waves closed on Cox & Munk (1954): the whole sea's mean square slope is 0.003 + 0.00512 U. What the three
  // longer bands do not hold of it is the two shortest bands' (ripples and capillaries, which grow with the wind far
  // faster than the JONSWAP tail says).
  { const long = SEAINFO.sigma[0] + SEAINFO.sigma[1] + SEAINFO.sigma[2], short = SEAINFO.sigma[3] + SEAINFO.sigma[4], want = Math.max(0.003 + 0.00512 * U - long, 0.0005), k = clamp(Math.sqrt(want / Math.max(short, 1e-9)), 0.3, 3);
    for (let c = 3; c < NC; c++) { for (let q = c * N * N * 4, e = q + N * N * 4; q < e; q++) specData[q] *= k; SEAINFO.sigma[c] *= k * k; variance += SEAINFO.varc[c] * (k * k - 1); SEAINFO.varc[c] *= k * k; } }
  // TMA (Bouws et al. 1985, with Thompson & Vincent's 1983 form of Kitaigorodskii's factor): in water of depth h each
  // frequency keeps Phi(w sqrt(h / g)) of its deep-water energy. Each band's share of it at the three seas' depths.
  SEAINFO.tma = tma; SEAINFO.mss = SEAINFO.sigma.reduce((a, b) => a + b, 0);
 for(let c=0;c<NC;c++)for(let i=c*N*N*4;i<(c+1)*N*N*4;i++)specData[i]*=tma[0][c]
 return specData
}
 return buildSpectrum()
}

// Continuous-time gravity / capillary spectrum with finite-depth dispersion.
// A 4m representative offshore column is blended down to the solver's depth by
// the water shader. Four spectra use the same Gaussian phases. In particular 13 m/s has its
// own physical peak and directional width, not a crossfade over the full
// 6.8–20 m/s span. Only two banks are read for any one frequency.
function spectrumBank() {
 const bank=new Float32Array(4*81920*4)
 ;[1.1,6.8,13,20].forEach((u,i)=>bank.set(mlaskaSpectrum(u),i*81920*4))
 return bank
}
const oceanKernel=`
struct Params{clock:f32,wind:f32,unused:vec2f}
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage,read> initial:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> temporary:array<vec4f>;
@group(0) @binding(3) var outputGrid:texture_storage_2d_array<rgba16float,write>;
@group(0) @binding(4) var<storage,read> roots:array<vec2f>;
var<workgroup> line:array<vec4f,128>;
// Five geometry layers augment the five independent slope layers.
// Keep one phase bank: a displaced crest and the normal riding it agree.
fn fields(i:u32,j:u32,layer:u32)->vec4f{
 var c=layer%5u; if(layer>=8u){c=layer-6u;}
 let id=c*16384u+j*128u+i;
 let knots=array<f32,4>(1.1,6.8,13.,20.);
 let n=select(select(0u,1u,params.wind>=6.8),2u,params.wind>=13.);
 let blend=clamp((params.wind-knots[n])/(knots[n+1u]-knots[n]),0.,1.);
 let lo=n*81920u+id;
 let coeff=mix(initial[lo],initial[lo+81920u],blend);
 let dk=6.283185307/array<f32,5>(600.,85.,12.,2.1,.37)[c];
 let k=vec2f(vec2i((vec2u(i,j)+64u)&vec2u(127u))-64)*dk;
 let r=max(.000001,length(k));
 let w=sqrt((9.81+7.28e-5*r*r)*r*tanh(min(20.,4.*r)));
 let phase=w*params.clock;
 let h=((coeff.xy+coeff.zw)*cos(phase)+vec2f(1.,-1.)*(coeff.yx-coeff.wz)*sin(phase))*(1.-smoothstep(131.947,188.496,w));
 // Counterflow 15.1 horizontal orbit: inverse wavelength weighting,
 // signed to sharpen gravity crests and the opposite capillary troughs.
 // Fade displacement above the resolvable geometric band while retaining
 // the entire slope in the shading layer. The split corresponds to a
 // 0.30 m shoreline grid with a guard band before the folding frequency.
 if(layer>=5u){
  let capillary=7.28e-5*r*r;
  let lambda=1.15*(9.81-capillary)/((9.81+capillary)*r);
  var split=1.-smoothstep(4.333333,7.666667,r);
  // Extra detail bands are alternate reconstructions, never additive
  // copies of the low-pass 12 m band. Shortest wavelength is 14.6 cm.
  if(layer==8u){split=1.-smoothstep(17.,26.,r);}
  if(layer==9u){split=1.-smoothstep(32.,43.,r);}
  let orbital=vec2f(-h.y,h.x)*lambda;
  // real channels: height, horizontal X, horizontal Z, compression
  return vec4f(h*(1.-lambda*k.x),orbital*(k.y+r*r))*split;
 }
 // Four real transforms packed in two complex transforms.
 // A = height + i*dHeight/dx. B = dHeight/dz + i*convergence.
 return vec4f(h*(1.-k.x),vec2f(-h.y,h.x)*(k.y+r));
}
fn fft128(lane:u32){
 for(var halfspan=1u;halfspan<=64u;halfspan*=2u){
  workgroupBarrier();
  let j=lane&(halfspan-1u);let base=(lane<<1u)-j;
  let w=roots[j*(64u/halfspan)];
  let a=line[base];let b=line[base+halfspan];
  let tw=b*w.x+b.yxwz*(w.y*vec4f(-1.,1.,-1.,1.));
  line[base]=a+tw;line[base+halfspan]=a-tw;
 }
 workgroupBarrier();
}
@compute @workgroup_size(64) fn rows(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) lane:u32){
 let x=reverseBits(lane)>>25u;
 line[lane]=fields(x,g.x,g.y);line[lane+64u]=fields(x+1u,g.x,g.y);
 fft128(lane);
 let index=g.y*16384u+g.x*128u+lane;
 temporary[index]=line[lane];temporary[index+64u]=line[lane+64u];
}
@compute @workgroup_size(64) fn columns(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) lane:u32){
 let y=reverseBits(lane)>>25u;
 let index=g.y*16384u+g.x+y*128u;
 line[lane]=temporary[index];line[lane+64u]=temporary[index+128u];
 fft128(lane);
 textureStore(outputGrid,vec2u(g.x,lane),g.y,line[lane]);
 textureStore(outputGrid,vec2u(g.x,lane+64u),g.y,line[lane+64u]);
}
`
async function makeSpectrum(d,seeds){
 const T=GPUTextureUsage,B=GPUBufferUsage
 const tex=d.createTexture({label:'STING slopes + orbit',size:[128,128,10],format:'rgba16float',usage:T.STORAGE_BINDING|T.TEXTURE_BINDING|T.COPY_SRC})
 const view=tex.createView({dimension:'2d-array'})
 const buffer=(size,usage)=>d.createBuffer({size,usage})
 const upload=a=>{const b=buffer(a.byteLength,B.STORAGE|B.COPY_DST);d.queue.writeBuffer(b,0,a);return b}
 const module=d.createShaderModule({code:oceanKernel,label:'STING FFT · Counterflow 15.1'})
 const pipe=entryPoint=>d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint}})
 const pipelines=Promise.all([pipe('rows'),pipe('columns')])
 const input=upload(seeds?await seeds:spectrumBank())
 const roots=upload(Float32Array.from({length:128},(_,k)=>(k%2?Math.sin:Math.cos)(Math.PI*(k>>1)/64)))
 const params=buffer(16,B.UNIFORM|B.COPY_DST),tmp=buffer(163840*16,B.STORAGE)
 const pipes=await pipelines
 const bindings=[[0,1,2,4],[2,3,4]].map((ids,i)=>d.createBindGroup({
  layout:pipes[i].getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:binding===3?view:{buffer:[params,input,tmp,null,roots][binding]}}))
 }))
 let clock=-1,wind=-1
 const p=new Float32Array(4)
 return {view,update(encoder,t,u,qs){
  if(t===clock&&wind===u)return
  p[0]=clock=t;p[1]=wind=u;d.queue.writeBuffer(params,0,p)
  const pass=encoder.beginComputePass({...(qs?{timestampWrites:{querySet:qs,beginningOfPassWriteIndex:12,endOfPassWriteIndex:13}}:{}),label:'STING · 5 sea bands + 5 orbital fields'})
  for(let j=0;j<2;j++){
   pass.setPipeline(pipes[j]);pass.setBindGroup(0,bindings[j]);pass.dispatchWorkgroups(128,10)
  }
  pass.end();return true
 }}
}

// Independent scalar reference for offline image tests. Never called in the browser.
function spectrumPixels(t,wind){
 const F=spectrumBank(),out=new Float32Array(163840*4)
 const speeds=[1.1,6.8,13,20],n=wind<6.8?0:wind<13?1:2
 const alpha=Math.min(1,Math.max(0,(wind-speeds[n])/(speeds[n+1]-speeds[n])))
 const mix=k=>F[k+n*81920*4]*(1-alpha)+F[k+(n+1)*81920*4]*alpha
 const sign=i=>((i+64)&127)-64
 function inv(base,stride){
  for(let k=0,j=0;k<128;k++){
   if(k<j)for(let l=0;l<4;l++){
    const i=base+k*stride+l,h=base+j*stride+l
    const x=out[i];out[i]=out[h];out[h]=x
   }
   let m=64;while((m&j)!==0){j^=m;m>>=1}j^=m
  }
  for(let m=1;m<=64;m*=2)for(let j=0;j<m;j++){
   const c=Math.cos(Math.PI*j/m),s=Math.sin(Math.PI*j/m)
   for(let k=j;k<128;k+=2*m)for(let l=0;l<4;l+=2){
    const i=base+k*stride+l,h=i+m*stride
    const x=c*out[h]-s*out[h+1],y=c*out[h+1]+s*out[h]
    out[h]=out[i]-x;out[h+1]=out[i+1]-y;out[i]+=x;out[i+1]+=y
   }
  }
 }
 for(let l=0;l<10;l++){
  const band=l>=8?l-6:l%5,dk=Math.PI*2/[600,85,12,2.1,.37][band]
  for(let j=0;j<128;j++)for(let i=0;i<128;i++){
   const dst=(l*16384+j*128+i)*4,k=(band*16384+j*128+i)*4,kx=sign(i)*dk,ky=sign(j)*dk,r=Math.hypot(kx,ky)
   const w=Math.sqrt((9.81+7.28e-5*r*r)*r*Math.tanh(Math.min(20,4*r)))
   const u=Math.max(0,Math.min(1,(w-131.947)/(188.496-131.947))),gain=1-u*u*(3-2*u)
   const re=gain*((mix(k)+mix(k+2))*Math.cos(w*t)+(mix(k+1)-mix(k+3))*Math.sin(w*t))
   const im=gain*((mix(k+1)+mix(k+3))*Math.cos(w*t)-(mix(k)-mix(k+2))*Math.sin(w*t))
   let x=1-kx,y=ky+r
   if(l>=5){
    const cap=7.28e-5*r*r,lambda=1.15*(9.81-cap)/((9.81+cap)*Math.max(1e-6,r))
    const lo=l===9?32:l===8?17:4.333333,hi=l===9?43:l===8?26:7.666667
    const db=Math.max(0,Math.min(1,(r-lo)/(hi-lo))), split=1-db*db*(3-2*db)
    x=(1-lambda*kx)*split;y=lambda*(ky+r*r)*split
   }
   out[dst]=x*re;out[dst+1]=x*im;out[dst+2]=-y*im;out[dst+3]=y*re
  }
  for(let j=0;j<128;j++)inv(65536*l+512*j,4)
  for(let i=0;i<128;i++)inv(65536*l+4*i,512)
 }
 return new Uint8Array(new Float16Array(out).buffer)
}
