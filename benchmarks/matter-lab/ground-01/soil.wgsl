// Matter Lab · Dalmatian pine floor and karst. All units are metres.
@group(0) @binding(2) var sm:sampler;
@group(0) @binding(3) var shadow:texture_depth_2d;
@group(0) @binding(4) var comp:sampler_comparison;
fn soilHash(p:vec2f)->f32{
 let a=fract(vec3f(p.xyx)*vec3f(.1031,.1030,.0973));
 let b=a+dot(a,a.yzx+33.33);
 return fract((b.x+b.y)*b.z);
}
@group(0) @binding(27) var groundMatter:texture_2d_array<f32>;
// Four-millimetre packed earth and six-millimetre karst. Each triangular
// cell shares its three projections with its neighbours. Interpolate the
// MATERIAL samples, never their UVs. Use the undisturbed screen gradients
// to avoid derivative spikes and unrelated mip levels across cell borders.
struct Soil {attr:vec4f,shape:vec4f}
fn sampleSoil(cell:vec2f,p:vec2f,gx:vec2f,gy:vec2f,parallax:vec2f,rock:bool)->Soil{
 let id=soilHash(cell+vec2f(117.19,18.24));
 let shift=vec2f(soilHash(cell-31.67),soilHash(cell.yx+9.15));
 let angle=6.283185*id;
 let u=vec2f(cos(angle),sin(angle));
 let spin=mat2x2f(u,vec2f(-u.y,u.x));
 let m=spin*((.89+.24*shift.y)/select(2.048,3.072,rock));
 let k=select(select(0,2,shift.x<.47),4,rock);
 // A trilinear sampler uses the longest derivative in both dimensions.
 // At grazing angles recover up to half a mip of cross-slope chip detail.
 let un=m*gx; let vn=m*gy;
 let du=dot(un,un);let dv=dot(vn,vn);
 let dx=un*sqrt(clamp((dv+.000002)/max(.0000001,du),.5,1.));
 let dy=vn*sqrt(clamp((du+.000002)/max(.0000001,dv),.5,1.));
 var uv=m*p+shift;
 if(dot(parallax,parallax)>.0000002){
   let height=textureSampleGrad(groundMatter,sm,uv,k+1,dx,dy).b-.5;
   uv+=(m*parallax)*(height*select(1.,2.25,rock));
 }
 let a=textureSampleGrad(groundMatter,sm,uv,k,dx,dy);
 let h=textureSampleGrad(groundMatter,sm,uv,k+1,dx,dy);
 return Soil(a,vec4f(transpose(spin)*(h.rg*2.-1.),h.ba));
}
fn soilField(p:vec2f,dx:vec2f,dy:vec2f,ray:vec2f,rock:bool)->Soil{
 let uv=p*select(.728,.47,rock);
 let q=vec2f(uv.x-.57735027*uv.y,1.15470054*uv.y);
 let f=fract(q);
 let upper=f.x+f.y>1.;
 // In the upper triangle the x-neighbour is opposite y, and vice versa.
 let w=select(f,1.-f.yx,upper);
 let corners=floor(q);
 let a=sampleSoil(corners+select(vec2f(0),vec2f(1),upper),p,dx,dy,ray,rock);
 let b=sampleSoil(corners+vec2f(1,0),p,dx,dy,ray,rock);
 let c=sampleSoil(corners+vec2f(0,1),p,dx,dy,ray,rock);
 let bary=max(vec3f(1.-w.x-w.y,w),vec3f(0.));
 let bias=vec3f(a.shape.z,b.shape.z,c.shape.z);
 // Cubic weights preserve isolated stone edges without seams. A raised lip
 // wins over a neighbouring depression, even when both weigh equally.
 let r=bary*bary*bary*(.096+bias*bias*3.42);
 let t=r/dot(r,vec3f(1));
 return Soil(a.attr*t.x+b.attr*t.y+c.attr*t.z,a.shape*t.x+b.shape*t.y+c.shape*t.z);
}
// A bilinear comparison reaches a full shadow texel beyond each PCF tap.
// Correct the receiver depth for each tap's projected offset, then allow for
// the residual bilinear footprint. The geometric plane stays independent of
// bump maps, moving rain and sub-texel Matter Lab relief.
fn groundVisibility(s:vec3f,slope:vec2f,bias:f32)->f32{
 let px=1./f32(textureDimensions(shadow).x);
 let e=vec2f(.584,.178)*px;
 let f=vec2f(e.y,-e.x);
 let z=s.z-bias-1.035*px*(abs(slope.x)+abs(slope.y));
 let ex=dot(slope,e);let ey=dot(slope,f);
 let lit=.25*(textureSampleCompareLevel(shadow,comp,s.xy+e,z+ex)+textureSampleCompareLevel(shadow,comp,s.xy-e,z-ex)
     +textureSampleCompareLevel(shadow,comp,s.xy+f,z+ey)+textureSampleCompareLevel(shadow,comp,s.xy-f,z-ey));
 return mix(lit,1.,smoothstep(.44,.49,max(abs(s.x-.5),abs(s.y-.5))));
}


// carbonate and withinRange are 0..1. Pass undisturbed *world* gradients.
struct GroundSample {attr:vec4f,shape:vec4f,crust:f32}
fn matterGround(baseUV:vec2f,dx:vec2f,dy:vec2f,pom:vec2f,carbonate:f32,withinRange:f32)->GroundSample{
   let soilAverage=Soil(vec4f(.55,.435,.329,.83),vec4f(0.,0.,.5,.939));
   let rockAverage=Soil(vec4f(.609,.584,.526,.67),vec4f(0.,0.,.43,.916));
   var earth=soilAverage;var rock=rockAverage;
   if(withinRange>.001){
    if(carbonate<.999){earth=soilField(baseUV,dx,dy,pom,false);}
    if(carbonate>.001){rock=soilField(baseUV,dx,dy,pom,true);}
   }
   let crust=smoothstep(.08,.92,carbonate+(rock.shape.z-earth.shape.z)*carbonate*(1.-carbonate)*2.85);
   let attr=mix(mix(soilAverage.attr,rockAverage.attr,crust),mix(earth.attr,rock.attr,crust),withinRange);
   let shape=mix(mix(soilAverage.shape,rockAverage.shape,crust),mix(earth.shape,rock.shape,crust),withinRange);
   return GroundSample(attr,shape,crust);
}
