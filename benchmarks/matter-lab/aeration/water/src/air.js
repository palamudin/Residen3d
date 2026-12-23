// Water 04. All four quantities are ambient-equivalent gas volumes divided
// by cell volume. The host supplies water velocities AFTER the grid update.
// Two representative size classes stand in for a continuous distribution.
// The liquid sees no displaced volume or bubble drag in this one-way model.
const W_AIR=W_SIM+`
@group(0) @binding(1) var<storage,read> velocityGrid:array<vec4i>;
@group(0) @binding(2) var<storage,read_write> gas:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> mixedGas:array<vec4f>;
@group(0) @binding(6) var<storage,read_write> ledger:array<vec4f>;

fn xyz(i:i32)->vec3i{
 let ny=i32(S.ny);let nz=i32(S.nz);
 return vec3i(i/(ny*nz),(i/nz)%ny,i%nz);
}
fn node(a:vec3i)->vec4f{
 if(a.y<0||a.y>=i32(S.ny)||a.x<0||a.x>=i32(S.nx)){return vec4f(0.);}
 let g=vec4f(velocityGrid[cidx(a.x,a.y,a.z)])/S.fpm;
 return vec4f(g.xyz,clamp(g.w/S.rho0,0.,1.));
}
fn totalGas(b:vec4f)->f32{return dot(b,vec4f(1.));}
@compute @workgroup_size(64)
fn react(@builtin(global_invocation_id) gid:vec3u) {
 let i=gid.x;if(i>=arrayLength(&gas)){return;}
 let old=gas[i];
 let m=velocityGrid[i].w;
 if(f32(m)<S.fpm*S.rho0*.006){
   // A retreating water front vents gas that loses its carrier.
   if(any(old>vec4f(0.))){ledger[i].y+=totalGas(old);}
   mixedGas[i]=vec4f(0.);return;
 }
 let p=xyz(i32(i));
 let u=node(p);
 let dx=S.ms*S.sec;
 let seconds=S.dt*S.sec;
 let a=vec3i(0,1,0);
 let above=node(p+a).w;
 let below=node(p-a).w;
 let possible=S.g>0.&&S.r0>=1.&&S.extra.x>0.&&f32(p.x)>S.pistonX+1.2&&
   f32(p.x)<S.nx-2.&&f32(p.y)+.5>bedC(p.x,p.z)+1.15;
 let fresh=above<.63 || (u.w<.63 && below<.63);
 if(!any(old>vec4f(0.))&&(!possible||!fresh)){
    mixedGas[i]=vec4f(0.);return;
 }
 // Differences between water samples in m/s. Missing neighbours represent
 // vacuum and must never introduce a fictitious velocity jump.
 var grad=mat3x3f();
 var closing=0.;var exposure=0.;var support=0.;
 for(var k=0;k<3;k++){
   var e=vec3i(0);e[k]=1;
   let minus=node(p-e);let plus=node(p+e);
   let w=smoothstep(vec2f(.014),vec2f(.17),vec2f(minus.w,plus.w));
   let du=(u.xyz-minus.xyz)*S.ms;let dv=(plus.xyz-u.xyz)*S.ms;
   grad[k]=(du*w.x+dv*w.y)/max(.0001,w.x+w.y);
   closing=max(closing,max(-du[k]*w.x,-dv[k]*w.y));
   exposure+=1.-.5*(minus.w+plus.w);
   support+=w.x+w.y;
 }
 // The symmetric gradient removes the angular velocity of rigid motion.
 let D=(grad+transpose(grad))*.5;
 let strain=sqrt(dot(D[0],D[0])+dot(D[1],D[1])+dot(D[2],D[2]));
 let rel=max(closing,.74*strain);
 let we=rel*rel*S.rho0/max(1e-8,S.sigma*S.ms*S.ms);
 let fr2=rel*rel/max(.000001,9.81*dx);
 let drive=smoothstep(.16,.70,rel)*smoothstep(1.4,15.,we)*smoothstep(.13,2.35,fr2);
 let skin=smoothstep(.07,.38,exposure/3.)*smoothstep(.02,.26,u.w)*
   smoothstep(.9,3.4,support)*smoothstep(.05,.38,max(below,above));
 // Air enters only at a disturbed free surface. Limit by unused local
 // capacity. The rate is proportional to relative velocity / grid pitch.
 let room=max(0.,.31*u.w-totalGas(old));
 let source=select(0.,skin*drive*S.extra.x*min(4.,rel)/dx,possible&&fresh);
 let born=room*(1.-exp(-1.7*seconds*source));
 let fineShare=.26+.36*smoothstep(.35,1.45,closing);
 var b=old+vec4f(born*fineShare,born*(1.-fineShare),0.,0.);
 // An inertial-range estimate of velocity difference at the coarse diameter
 // drives breakup. Coarse to fine conversion is conservative in gas volume.
 let d=.0018;
 let ratio=min(1.,d/dx);
 let weBubble=we*pow(ratio,1.66666667);
 let split=b.y*(1.-exp(-seconds*S.extra.w*54.*smoothstep(2.,7.,weBubble)));
 b=vec4f(b.x+split,b.y-split,b.z,b.w);
 // Captured bubbles that are buried by new water return to the bulk phase.
 let surface=(1.-smoothstep(.045,.58,above))*smoothstep(.01,.13,u.w);
 let buried=smoothstep(.42,.84,above);
 let folded=b.zw*(1.-exp(-seconds*45.*buried));
 b=vec4f(b.xy+folded.yx,b.zw-folded);
 let suspended=b.xy*exp(-S.fade*S.dt);
 // Fluid at an open interface is typically less than one pitch from the
 // surface. Local agitation hastens transfer through the final fraction.
 let rise=(vec2f(.045,.205)*S.extra.z+vec2f(.22*rel))/
     (dx*max(.23,.72*u.w));
 let top=suspended*(1.-exp(-seconds*surface*rise));
 let wet=b.z+top.x+top.y;
 let drained=wet*(1.-exp(-seconds*(7.4+3.8*drive)));
 let popRate=.69314718/max(.01,S.extra.y);
 let wetRemain=(wet-drained)*exp(-seconds*.30*popRate);
 let dryRemain=(b.w+drained)*exp(-seconds*popRate*(1.+1.8*drive));
 let outGas=vec4f(suspended-top,wetRemain,dryRemain);
 let lost=dot(b.xy-suspended,vec2f(1.))+(wet-drained-wetRemain)+(b.w+drained-dryRemain);
 ledger[i]+=vec4f(born,max(lost,0.),top.x+top.y,split);
 mixedGas[i]=outGas;
}
// Conservative donor-cell flux. Each interior face is gathered by its two
// cells using the same donor fractions. Closed tank ends, periodic Z.
// Limiting the L1 displacement keeps each outgoing sum below 1 even when
// a fast jet crosses more than one cell in a step.
fn flux(v:vec3f,axis:i32,side:f32)->vec4f{
 let slip=vec4f(.045,.205,0.,0.)*(S.extra.z/S.ms);
 let y=v.y+slip;
 let xz=abs(v.x)+abs(v.z);
 let a=select(vec4f(v[axis]),y,axis==1);
 return max(vec4f(0.),a*side*S.dt)/max(vec4f(1.),(xz+abs(y))*(S.dt/.985));
}
@compute @workgroup_size(64)
fn transport(@builtin(global_invocation_id) gid:vec3u){
 let i=gid.x;if(i>=arrayLength(&gas)){return;}
 if(f32(velocityGrid[i].w)<.006*S.rho0*S.fpm){gas[i]=vec4f(0.);return;}
 let p=xyz(i32(i));let center=node(p);let b=mixedGas[i];
 var leave=vec4f(0.);var enter=vec4f(0.);
 for(var k=0;k<6;k++){
    let axis=k>>1;let sign=k%2*2-1;
    var q=p;q[axis]+=sign;
    let nbr=node(q);
    if(nbr.w<.006){continue;}
    let j=cidx(q.x,q.y,q.z);
    // Do not drive the slip flux through nearly empty interpolation tails.
    let gate=smoothstep(.006,.095,min(nbr.w,center.w));
    leave+=gate*flux(center.xyz,axis,f32(sign));
    enter+=gate*flux(nbr.xyz,axis,f32(-sign))*mixedGas[j];
 }
 gas[i]=b*(1.-leave)+enter;
}
`;

