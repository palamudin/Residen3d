// Robson & D'Andrea, AIAA 2010-7512, eqs. (1)–(4). These fitted areas were
// from one good-position flight, not universal or instructions for flying.
// Paper: https://ethz.ch/content/dam/ethz/special-interest/mavt/dynamic-systems-n-control/idsc-dam/Research_DAndrea/Actauted%20Wingsuits/AIAA-237998-291.pdf
export const FIT=Object.freeze({mass:90,density:1.225,g:9.81,ci:1.67,cp:.056})
export function trimAtSpeed(V,{mass:m,density:rho,g,ci,cp}=FIT){
  const A=ci*rho*V*V/(2*m),B=cp*rho*V*V/m
  const sink=(V/g)*(Math.sqrt(A*(A+2*B)+g*g)-A)
  const s=sink/V
  const lift=m*g*Math.sqrt(1-s*s)
  return {V,sink,s,lift,liftArea:lift/(rho*V*V),horizontalSpeed:V*Math.sqrt(1-s*s)}
}
export function optimum(fit=FIT){
  const {mass:m,density:rho,g,ci,cp}=fit
  return trimAtSpeed(Math.sqrt(m*g/(rho*Math.sqrt(cp*(ci+4*cp)))),fit)
}
export function forces(speed,liftArea,{density:rho,ci,cp}=FIT){
  const q=rho*speed*speed
  const lift=q*liftArea
  return {lift,induced:q>0?lift*lift/(ci*q):0,parasite:cp*q}
}
