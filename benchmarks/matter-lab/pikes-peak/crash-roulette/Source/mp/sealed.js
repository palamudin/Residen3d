// Sealed road, signed film. 128 is undisturbed, values above it sweep
// silt off the pavement, lower values represent a bank thrown to the side.
// The same metre coordinates and value noise drive the road vertex shader.
function sealedDepth(s,x){
 const pool=smooth(.24,.81,.66*valnoise(.63*x,.33*s)+.34*valnoise(1.82*x,.93*s));
 return .002+.013*pool+.004*smooth(3.6,5.3,Math.abs(x))
}
function sealedLift(x,pressure,depth){
 return (1-smooth(5.45,5.95,Math.abs(x)))*(depth-Math.max(0,pressure)*(depth-.00045)+Math.max(0,-pressure)*.031)
}
function sealedContact(p,s,x,v,pressure){
 const depth=sealedDepth(s,x),h=sealedLift(x,pressure,depth);
 const bare=lim(pressure),edge=smooth(4.37,5.22,Math.abs(x)),fast=smooth(5,42,Math.abs(v));
 const wet=smooth(.00045,.014,h),pile=lim(-pressure/.70);
 // The sealed bed cannot take a rut. A thin smear survives a full
 // sweep. Braking and lateral grip recover in the exposed wheel paths.
 p.height+=h;p.liftWX=p.layer=h;p.sweep=bare;
 p.cut+=Math.max(0,sealedLift(x,0,depth)-h);
 p.grip*=lim((1.51-.57*wet+.29*bare-.13*fast*wet-.07*pile)*(1-.18*edge),.58,1.80);
 p.extraDrag=.055+.41*wet+.38*pile;
 p.rough=lim(p.rough*.78+.041*wet+.21*pile)
}
