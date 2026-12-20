// Intrinsic RG contains the authored material. BA is the exact same
// premultiplied depth and coverage as details.b / pigment.a at every mip.
// Resolve visibility before any normal or pigment lookups. Keep the
// original angular weights, parallax fallback, alpha test and depth math.
export function resolveCrownCoverage(source){
  const replace=(start,end,code)=>{
    const a=source.indexOf(start),b=source.indexOf(end,a+1)
    if(a<0||b<=a)throw Error('Crown coverage shader seam moved')
    source=source.slice(0,a)+code+source.slice(b)
  }
  replace('struct Tap {','  let k=id/(grid-1.);',`struct Probe { uv:vec2f, material:vec2f, alpha:f32, coverage:f32, depth:f32 }
const emptyProbe=Probe(vec2f(0.),vec2f(0.),0.,0.,0.);
fn tap(id:vec2f,weight:f32,point:vec3f,ray:vec3f,lod:f32)->Probe {
  if weight<.001 { return emptyProbe; }
`)
  replace('  var c=textureSampleLevel(pigment','struct CrownSample',`  var m=textureSampleLevel(intrinsic,linearRepeat,uv,lod);
  let denom=max(.35,v.z);
  var w=weight;
  let z=select(0.,1.-2.*m.b/max(.0001,m.a),m.a>.06);
  let probe=coord(id,q.xy+v.xy*((z-q.z)/denom),lod);
  let corrected=textureSampleLevel(intrinsic,linearRepeat,probe,lod);
  if corrected.a>.05 { m=corrected; uv=probe; } else { w*=.72; }
  if m.a<.004 { return emptyProbe; }
  w*=m.a;
  return Probe(uv,m.rg/max(.0001,m.a),m.a,w,clamp((1.-2.*(m.b/m.a)-q.z)/denom,-1.,1.)*w);
}
struct ResolvedLeaf { normal:vec3f, color:vec3f, rough:f32 }
fn resolveLeaf(t:Probe,lod:f32)->ResolvedLeaf {
  if t.coverage==0. { return ResolvedLeaf(vec3f(0.),vec3f(0.),0.); }
  let col=textureSampleLevel(pigment,linearRepeat,t.uv,lod).rgb/t.alpha;
  let s=textureSampleLevel(details,linearRepeat,t.uv,lod)/t.alpha;
  let w=t.coverage;
  return ResolvedLeaf(unfold(s.rg)*w,col*col*w,s.a*w);
}
`)
  const seam='  if coverage<threshold { discard; }'
  if(!source.includes(seam))throw Error('Missing crown coverage threshold')
  source=source.replace(seam,seam+`
  let l=resolveLeaf(L,lod);
  let m=resolveLeaf(M,lod);
  let h=resolveLeaf(H,lod);`)
  for(const part of ['normal','color','rough'])for(const id of ['L','M','H']){
    source=source.replace(id+'.'+part,id.toLowerCase()+'.'+part)
  }
  source=source.replace('L.uv,M.uv,H.uv','L.material,M.material,H.material')
  replace('  let ma=textureSampleLevel(intrinsic','  let value=crownLighting',
    '  let pbr=mat3x2f(h.a,h.b,h.c)*h.weights;\n')
  return source
}
