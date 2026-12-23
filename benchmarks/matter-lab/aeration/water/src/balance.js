// Parallel reduction only on sampled frames. The CPU receives 32 bytes of gas data.
const W_BALANCE=`
@group(0) @binding(0) var<storage,read> gas:array<vec4f>;
@group(0) @binding(1) var<storage,read> book:array<vec4f>;
struct Totals {stock:vec4f, movement:vec4f}
@group(0) @binding(2) var<storage,read_write> partial:array<Totals>;
@group(0) @binding(3) var<storage,read_write> result:Totals;
var<workgroup> group:array<Totals,64>;
fn reduce(t:Totals,l:u32)->Totals{
  group[l]=t;
  for(var stride=32u;stride>0u;stride/=2u){
    workgroupBarrier();
    if(l<stride){
      group[l].stock+=group[l+stride].stock;
      group[l].movement+=group[l+stride].movement;
    }
  }
  workgroupBarrier();
  return group[0];
}
@compute @workgroup_size(64)
fn localSum(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) l:u32){
  var t=Totals(vec4f(0.),vec4f(0.));
  let end=min(arrayLength(&gas),(g.x+1u)*1024u);
  for(var i=g.x*1024u+l;i<end;i+=64u){
    t.stock+=gas[i];t.movement+=book[i];
  }
  let r=reduce(t,l);
  if(l==0u){partial[g.x]=r;}
}
@compute @workgroup_size(64)
fn totalSum(@builtin(local_invocation_index) l:u32){
  var t=Totals(vec4f(0.),vec4f(0.));
  for(var j=l;j<arrayLength(&partial);j+=64u){
    t.stock+=partial[j].stock;t.movement+=partial[j].movement;
  }
  let r=reduce(t,l);
  if(l==0u){result=r;}
}
`;
function airSummary(arr,cellSize,waterUnits){
  const values=Array.from(arr,v=>v*cellSize**3*1e6);
  const [fine,coarse,wet,dry,born,lost,through,split]=values;
  const under=fine+coarse,above=wet+dry,stock=under+above;
  const residual=born-lost-stock;
  const concentration=under/Math.max(1e-14,waterUnits*cellSize**3*1e6/RHO0);
  return {fine,coarse,wet,dry,born,lost,through,split,under,above,stock,residual,concentration};
}
function airLabel(n){
  if(n<=1e-8)return '0 mL';
  if(n<.001)return (n*1000).toPrecision(2)+' µL';
  return (n<10?n.toFixed(3):n<1000?n.toFixed(1):(n/1000).toFixed(2))+(n<1000?' mL':' L');
}
function airDescription(a){
  return 'Generated '+airLabel(a.born)+' · Released '+airLabel(a.lost)+' · Balance error '+(a.born>0?(Math.abs(a.residual)*100/a.born).toPrecision(2):'0')+'%';
}
